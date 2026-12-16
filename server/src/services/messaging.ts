import type { Server } from 'socket.io';
import type { Types } from 'mongoose';
import { Message, REPLY_PREVIEW_FIELDS, type IMessage } from '../models/Message.js';
import type { ConversationDoc } from '../models/Conversation.js';
import { serializeConversation, serializeMessage, type MessageDTO } from './serialize.js';

const USER_FIELDS = 'name about email phone avatarKey lastSeenAt';

export type NewMessage = Pick<IMessage, 'type' | 'text'> & Partial<Pick<IMessage, 'image' | 'moment' | 'gif'>>;

/** Short text for the chat list ("GIF", a moment's message…). */
export function lastMessageText(m: NewMessage): string {
  switch (m.type) {
    case 'moment':
      return m.moment?.text || '';
    case 'gif':
      return m.text || 'GIF';
    default:
      return m.text;
  }
}

/**
 * Saves a message, updates the chat's "last message" and delivers it live to every participant.
 * Shared by every kind of message the chat route can send.
 */
export async function postMessage(
  io: Server,
  conv: ConversationDoc,
  senderId: string,
  doc: NewMessage,
  { clientId, replyTo }: { clientId?: string; replyTo?: Types.ObjectId } = {}
): Promise<MessageDTO> {
  const message = await Message.create({
    ...doc,
    conversation: conv._id,
    sender: senderId,
    clientId,
    replyTo,
  });
  if (replyTo) await message.populate('replyTo', REPLY_PREVIEW_FIELDS);

  conv.lastMessage = {
    type: message.type,
    text: lastMessageText(message),
    sender: message.sender,
    createdAt: message.createdAt,
  };
  conv.lastMessageAt = message.createdAt;
  conv.lastReadAt.set(senderId, message.createdAt); // sending implies I've read the chat
  await conv.save();
  await conv.populate('participants', USER_FIELDS);

  const payload = await serializeMessage(message);
  // Real-time delivery to every participant (including the sender's other tabs/devices)
  for (const p of conv.participants) {
    const pid = String(p._id);
    io.to(`user:${pid}`).emit('message:new', {
      message: payload,
      conversation: await serializeConversation(conv, pid),
    });
  }
  return payload;
}
