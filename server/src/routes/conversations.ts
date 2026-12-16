import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import type { Server } from 'socket.io';
import { requireAuth } from '../middleware/auth.js';
import { User, type UserDoc } from '../models/User.js';
import { Conversation, makeParticipantKey, type ConversationDoc } from '../models/Conversation.js';
import { Message, MESSAGE_TYPES, MOMENT_KINDS, REACTION_EMOJIS, REPLY_PREVIEW_FIELDS, type IMessage } from '../models/Message.js';
import { parseIdentifier, userQueryFor } from '../services/identifier.js';
import { serializeConversation, serializeMessage, serializeReactions } from '../services/serialize.js';
import { exists, keyBelongsTo } from '../services/storage.js';
import { MAX_SCENE_BYTES, canUseAiMoments, sanitizeSceneHtml } from '../services/aiMoments.js';
import { postMessage, type NewMessage } from '../services/messaging.js';
import { isKlipyMediaUrl } from '../services/gifs.js';

const router = Router();
router.use(requireAuth);

const USER_FIELDS = 'name about email phone avatarKey lastSeenAt';

type IdParams = { id: string };

async function loadConversation(req: Request<IdParams>, res: Response): Promise<ConversationDoc | null> {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ error: 'Chat not found' });
    return null;
  }
  const conv = await Conversation.findOne({ _id: id, participants: req.user._id });
  if (!conv) res.status(404).json({ error: 'Chat not found' });
  return conv;
}

async function unreadCount(conv: ConversationDoc, userId: string): Promise<number> {
  const lastRead = conv.lastReadAt?.get(userId) ?? new Date(0);
  return Message.countDocuments({ conversation: conv._id, sender: { $ne: userId }, createdAt: { $gt: lastRead } });
}

// List my chats, newest activity first
router.get('/', async (req, res) => {
  const convs = await Conversation.find({ participants: req.user._id })
    .sort({ lastMessageAt: -1 })
    .limit(200)
    .populate('participants', USER_FIELDS);

  const result = await Promise.all(
    convs.map(async (c) => serializeConversation(c, req.userId, { unread: await unreadCount(c, req.userId) }))
  );
  res.json({ conversations: result });
});

// Start (or reopen) a chat with someone, by their email / phone or user id
router.post('/', async (req, res) => {
  const { identifier, userId } = (req.body ?? {}) as { identifier?: unknown; userId?: unknown };
  let other: UserDoc | null;
  if (typeof userId === 'string' && mongoose.isValidObjectId(userId)) other = await User.findById(userId);
  else {
    const id = parseIdentifier(identifier);
    if (!id) {
      res.status(400).json({ error: 'Enter a valid email address or phone number' });
      return;
    }
    other = await User.findOne(userQueryFor(id));
  }
  if (!other) {
    res.status(404).json({ error: 'No one has signed up with that yet. Ask them to join first!' });
    return;
  }
  if (String(other._id) === req.userId) {
    res.status(400).json({ error: "That's you 🙂" });
    return;
  }

  const participantKey = makeParticipantKey([req.user._id, other._id]);
  let conv = await Conversation.findOne({ participantKey });
  if (!conv) {
    try {
      conv = await Conversation.create({ participants: [req.user._id, other._id], participantKey });
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e; // created at the same moment by the other side
      conv = await Conversation.findOne({ participantKey });
    }
  }
  if (!conv) throw new Error('Could not create conversation');

  await conv.populate('participants', USER_FIELDS);
  res.status(201).json({
    conversation: await serializeConversation(conv, req.userId, { unread: await unreadCount(conv, req.userId) }),
  });
});

// Messages, newest page first. ?before=<ISO date> for older pages
router.get('/:id/messages', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;

  const limit = Math.min(Number(req.query.limit) || 40, 100);
  // only message types this version knows how to show (older test data may hold others)
  const filter: mongoose.FilterQuery<IMessage> = { conversation: conv._id, type: { $in: [...MESSAGE_TYPES] } };
  if (typeof req.query.before === 'string') {
    const before = new Date(req.query.before);
    if (!Number.isNaN(before.getTime())) filter.createdAt = { $lt: before };
  }

  const docs = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('replyTo', REPLY_PREVIEW_FIELDS)
    .lean();
  const hasMore = docs.length > limit;
  const page = docs.slice(0, limit).reverse();
  res.json({ messages: await Promise.all(page.map(serializeMessage)), hasMore });
});

interface SendBody {
  text?: unknown;
  imageKey?: unknown;
  moment?: { kind?: unknown; text?: unknown; imageKey?: unknown; html?: unknown };
  gif?: { id?: unknown; url?: unknown; previewUrl?: unknown; width?: unknown; height?: unknown; title?: unknown };
  width?: unknown;
  height?: unknown;
  clientId?: unknown;
  replyToId?: unknown;
}

// Send a text, photo, GIF or special-moment message
router.post('/:id/messages', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;

  const { text = '', imageKey, width, height, clientId, replyToId, moment, gif } = (req.body ?? {}) as SendBody;
  const body = String(text).trim();
  if (body.length > 4000) {
    res.status(400).json({ error: 'Message is too long' });
    return;
  }

  let doc: NewMessage;
  if (moment) {
    // A special moment: an animated surprise with a short message and an optional photo
    const kind = MOMENT_KINDS.find((k) => k === moment.kind);
    const momentText = String(moment.text ?? '').trim();
    if (!kind) {
      res.status(400).json({ error: 'Unknown moment' });
      return;
    }
    if (momentText.length > 200) {
      res.status(400).json({ error: 'Keep the moment message under 200 characters' });
      return;
    }
    if (moment.imageKey != null && (!keyBelongsTo(moment.imageKey, req.userId, 'message') || !(await exists(moment.imageKey)))) {
      res.status(400).json({ error: 'Photo upload not found. Please try again.' });
      return;
    }
    // AI-generated scenes: only allow-listed senders, and the HTML is cleaned again before saving
    let html: string | undefined;
    if (kind === 'custom') {
      if (!canUseAiMoments(req.user)) {
        res.status(403).json({ error: 'AI moments are not enabled for your account.' });
        return;
      }
      html = sanitizeSceneHtml(String(moment.html ?? ''));
      if (!html || Buffer.byteLength(html) > MAX_SCENE_BYTES) {
        res.status(400).json({ error: 'That animation is missing or too large.' });
        return;
      }
    }
    doc = {
      type: 'moment',
      text: '',
      moment: { kind, text: momentText, imageKey: (moment.imageKey as string | undefined) ?? undefined, html },
    };
  } else if (gif) {
    // A GIF or sticker picked from KLIPY: only KLIPY's own CDN links are accepted
    const url = String(gif.url ?? '');
    const previewUrl = gif.previewUrl == null ? undefined : String(gif.previewUrl);
    if (!isKlipyMediaUrl(url) || (previewUrl && !isKlipyMediaUrl(previewUrl))) {
      res.status(400).json({ error: 'That GIF link is not supported' });
      return;
    }
    const w = Number(gif.width);
    const h = Number(gif.height);
    doc = {
      type: 'gif',
      text: body,
      gif: {
        provider: 'klipy',
        providerId: String(gif.id ?? '').slice(0, 100),
        url,
        previewUrl,
        width: w > 0 ? Math.round(w) : undefined,
        height: h > 0 ? Math.round(h) : undefined,
        title: String(gif.title ?? '').slice(0, 200),
      },
    };
  } else if (imageKey) {
    if (!keyBelongsTo(imageKey, req.userId, 'message') || !(await exists(imageKey))) {
      res.status(400).json({ error: 'Image upload not found. Please try again.' });
      return;
    }
    const w = Number(width);
    const h = Number(height);
    doc = {
      type: 'image',
      text: body,
      image: {
        key: imageKey,
        width: w > 0 ? Math.round(w) : undefined,
        height: h > 0 ? Math.round(h) : undefined,
      },
    };
  } else {
    if (!body) {
      res.status(400).json({ error: 'Message is empty' });
      return;
    }
    doc = { type: 'text', text: body };
  }

  // A reply must point at a message in this same conversation
  let replyTo: mongoose.Types.ObjectId | undefined;
  if (replyToId != null && replyToId !== '') {
    const quoted =
      typeof replyToId === 'string' && mongoose.isValidObjectId(replyToId)
        ? await Message.exists({ _id: replyToId, conversation: conv._id })
        : null;
    if (!quoted) {
      res.status(400).json({ error: 'The message you are replying to was not found' });
      return;
    }
    replyTo = quoted._id;
  }

  const io = req.app.get('io') as Server;
  const payload = await postMessage(io, conv, req.userId, doc, {
    clientId: clientId ? String(clientId).slice(0, 64) : undefined,
    replyTo,
  });
  res.status(201).json({ message: payload });
});

// React to a message: { emoji: "❤️" } sets your reaction, { emoji: null } removes it.
router.put('/:id/messages/:messageId/reaction', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;
  const { messageId } = req.params as { messageId: string };
  const { emoji } = (req.body ?? {}) as { emoji?: unknown };
  const reaction = REACTION_EMOJIS.find((e) => e === emoji);
  if (emoji !== null && !reaction) {
    res.status(400).json({ error: 'Unknown reaction' });
    return;
  }
  if (!mongoose.isValidObjectId(messageId)) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }

  const filter = { _id: messageId, conversation: conv._id };
  // one reaction per person: remove the old one, then add the new one
  const updated = await Message.findOneAndUpdate(filter, { $pull: { reactions: { user: req.user._id } } }, { new: true });
  if (!updated) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const final = reaction
    ? await Message.findOneAndUpdate(filter, { $push: { reactions: { user: req.user._id, emoji: reaction } } }, { new: true })
    : updated;

  const payload = {
    conversationId: String(conv._id),
    messageId,
    reactions: serializeReactions(final?.reactions),
    by: req.userId,
    emoji: reaction ?? null,
  };
  res.json(payload);

  const io = req.app.get('io') as Server;
  for (const p of conv.participants) io.to(`user:${p}`).emit('message:reaction', payload);
});

// Mark chat as read (drives the unread badge and "Seen" ticks)
router.post('/:id/read', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;
  const readAt = new Date();
  conv.lastReadAt.set(req.userId, readAt);
  await conv.save();
  res.json({ ok: true, readAt });

  const io = req.app.get('io') as Server;
  for (const p of conv.participants) {
    if (String(p) !== req.userId) {
      io.to(`user:${p}`).emit('conversation:read', { conversationId: String(conv._id), userId: req.userId, readAt });
    }
  }
});

export default router;
