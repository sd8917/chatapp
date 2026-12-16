import type { Types } from 'mongoose';
import { getMediaUrl } from './storage.js';
import { isOnline } from '../presence.js';
import type { IUser, ThemeSettings } from '../models/User.js';
import type { IMessage, IReaction, MessageType } from '../models/Message.js';
import type { IConversation } from '../models/Conversation.js';

// ----- Shapes sent to the browser (mirrored in client/src/types.ts) -----

export interface UserDTO {
  id: string;
  name: string;
  about: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  online?: boolean;
  lastSeenAt?: Date;
  /** only included for your own profile */
  theme?: ThemeSettings;
}

/** Short preview of the message being replied to. */
export interface ReplyPreviewDTO {
  id: string;
  sender: string;
  type: MessageType;
  text: string;
  /** Thumbnail of a quoted photo. */
  imageUrl?: string | null;
  /** Kind of a quoted special moment, for its icon. */
  momentKind?: string;
}

export interface ReactionDTO {
  userId: string;
  emoji: string;
}

export const serializeReactions = (reactions: IReaction[] | undefined): ReactionDTO[] =>
  (reactions ?? []).map((r) => ({ userId: String(r.user), emoji: r.emoji }));

export interface MessageDTO {
  id: string;
  conversation: string;
  sender: string;
  type: MessageType;
  text: string;
  image: { url: string | null; width: number | null; height: number | null } | null;
  clientId: string | null;
  replyTo: ReplyPreviewDTO | null;
  reactions: ReactionDTO[];
  moment: { kind: string; text: string; imageUrl: string | null; html?: string } | null;
  gif: { id: string; url: string; previewUrl: string | null; width: number | null; height: number | null; title: string } | null;
  createdAt: Date;
}

export interface ConversationDTO {
  id: string;
  other: UserDTO | { id: string };
  lastMessage: { type?: MessageType; text: string; sender: string; createdAt: Date } | null;
  lastMessageAt: Date;
  otherLastReadAt: Date | null;
  unread: number;
}

type UserLike = Pick<IUser, '_id' | 'name' | 'about' | 'email' | 'phone' | 'avatarKey' | 'lastSeenAt'> &
  Partial<Pick<IUser, 'theme'>>;

export async function serializeUser(u: UserLike, { self = false } = {}): Promise<UserDTO> {
  const id = String(u._id);
  return {
    id,
    name: u.name || '',
    about: u.about || '',
    email: u.email || null,
    phone: u.phone || null,
    avatarUrl: await getMediaUrl(u.avatarKey),
    ...(self
      ? u.theme?.mode && u.theme.accent
        ? { theme: { mode: u.theme.mode, accent: u.theme.accent } }
        : {}
      : { online: isOnline(id), lastSeenAt: u.lastSeenAt }),
  };
}

/** A message whose replyTo is either just an id or the populated quoted message. */
type MessageLike = Omit<IMessage, 'replyTo'> & {
  replyTo?: Types.ObjectId | Pick<IMessage, '_id' | 'sender' | 'type' | 'text' | 'image' | 'moment' | 'gif'> | null;
};

async function replyPreview(r: MessageLike['replyTo']): Promise<ReplyPreviewDTO | null> {
  if (!r || !('type' in r)) return null; // not populated, or the quoted message no longer exists
  const preview: ReplyPreviewDTO = {
    id: String(r._id),
    sender: String(r.sender),
    type: r.type,
    text: ((r.type === 'moment' ? r.moment?.text : r.text) || '').slice(0, 200),
  };
  if (r.type === 'image' && r.image?.key) preview.imageUrl = await getMediaUrl(r.image.key);
  if (r.type === 'moment' && r.moment?.kind) preview.momentKind = r.moment.kind;
  if (r.type === 'gif') preview.imageUrl = r.gif?.previewUrl || r.gif?.url || null;
  return preview;
}

export async function serializeMessage(m: MessageLike): Promise<MessageDTO> {
  return {
    id: String(m._id),
    conversation: String(m.conversation),
    sender: String(m.sender),
    type: m.type,
    text: m.text || '',
    image:
      m.type === 'image' && m.image?.key
        ? {
            url: await getMediaUrl(m.image.key),
            width: m.image.width || null,
            height: m.image.height || null,
          }
        : null,
    clientId: m.clientId || null,
    replyTo: await replyPreview(m.replyTo),
    reactions: serializeReactions(m.reactions),
    moment:
      m.type === 'moment' && m.moment?.kind
        ? {
            kind: m.moment.kind,
            text: m.moment.text || '',
            imageUrl: await getMediaUrl(m.moment.imageKey),
            ...(m.moment.kind === 'custom' && m.moment.html ? { html: m.moment.html } : {}),
          }
        : null,
    gif:
      m.type === 'gif' && m.gif?.url
        ? {
            id: m.gif.providerId || '',
            url: m.gif.url,
            previewUrl: m.gif.previewUrl || null,
            width: m.gif.width || null,
            height: m.gif.height || null,
            title: m.gif.title || '',
          }
        : null,
    createdAt: m.createdAt,
  };
}

/** A conversation whose participants may or may not be populated. */
type ConversationLike = Omit<IConversation, 'participants' | 'lastReadAt'> & {
  participants: Array<Types.ObjectId | UserLike>;
  lastReadAt?: Map<string, Date> | Record<string, Date>;
};

const isPopulated = (p: Types.ObjectId | UserLike): p is UserLike => 'name' in p && '_id' in p;

/** Conversation as seen by `forUserId` (the "other" participant is the chat partner). */
export async function serializeConversation(
  c: ConversationLike,
  forUserId: string,
  extra: Partial<ConversationDTO> = {}
): Promise<ConversationDTO> {
  const participants = c.participants;
  const idOf = (p: Types.ObjectId | UserLike) => String(isPopulated(p) ? p._id : p);
  const other = participants.find((p) => idOf(p) !== String(forUserId)) ?? participants[0];
  const otherId = idOf(other);
  const lastRead: Record<string, Date> =
    c.lastReadAt instanceof Map ? Object.fromEntries(c.lastReadAt) : (c.lastReadAt ?? {});

  return {
    id: String(c._id),
    other: isPopulated(other) ? await serializeUser(other) : { id: otherId },
    lastMessage: c.lastMessage?.createdAt
      ? {
          type: c.lastMessage.type,
          text: c.lastMessage.text || '',
          sender: String(c.lastMessage.sender),
          createdAt: c.lastMessage.createdAt,
        }
      : null,
    lastMessageAt: c.lastMessageAt,
    otherLastReadAt: lastRead[otherId] ?? null,
    unread: 0,
    ...extra,
  };
}
