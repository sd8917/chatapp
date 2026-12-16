// Shapes returned by the server (mirrors server/src/services/serialize.ts)

import type { ThemeSettings } from './theme'

export interface User {
  id: string
  name: string
  about: string
  email: string | null
  phone: string | null
  avatarUrl: string | null
  online?: boolean
  lastSeenAt?: string
  /** only present on your own profile */
  theme?: ThemeSettings
}

export type MessageType = 'text' | 'image' | 'moment' | 'gif'

export type MomentKind = 'rose' | 'letter' | 'ride' | 'proposal' | 'celebrate' | 'christmas' | 'newyear' | 'custom'

export interface Moment {
  kind: MomentKind
  text: string
  imageUrl: string | null
  /** 'custom' only: AI-generated scene, played in a sandboxed frame */
  html?: string
  /** 'newyear' only: played right after the live midnight countdown, so skip the built-in 3-2-1 */
  live?: boolean
}

export interface MessageImage {
  url: string | null
  width: number | null
  height: number | null
}

/** Short preview of the message a reply points to. */
export interface ReplyPreview {
  id: string
  sender: string
  type: MessageType
  text: string
  /** Thumbnail of a quoted photo. */
  imageUrl?: string | null
  /** Kind of a quoted special moment, for its icon. */
  momentKind?: MomentKind
}

/** A GIF or sticker from KLIPY, shown straight from KLIPY's CDN. */
export interface MessageGif {
  id: string
  url: string
  previewUrl: string | null
  width: number | null
  height: number | null
  title: string
}

/** One result in the GIF picker. */
export interface GifItem {
  id: string
  title: string
  url: string
  previewUrl: string
  width: number
  height: number
}

export const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '🙏', '👍'] as const
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number]

export interface Reaction {
  userId: string
  emoji: ReactionEmoji
}

export interface Message {
  id: string
  conversation: string
  sender: string
  type: MessageType
  text: string
  image: MessageImage | null
  clientId: string | null
  replyTo?: ReplyPreview | null
  reactions?: Reaction[]
  moment?: Moment | null
  gif?: MessageGif | null
  createdAt: string
  // client-only fields for optimistic sending
  status?: 'sending' | 'failed'
  error?: string
  localUrl?: string
}

export interface LastMessage {
  type?: MessageType
  text: string
  sender: string
  createdAt: string
}

export interface Conversation {
  id: string
  other: User
  lastMessage: LastMessage | null
  lastMessageAt: string
  otherLastReadAt: string | null
  unread: number
}

export interface Thread {
  items: Message[]
  hasMore: boolean
  loaded: boolean
  loadingOlder: boolean
}

export interface AuthResult {
  token: string
  user: User
  isNew: boolean
}

export interface OtpRequestResult {
  ok: true
  type: 'email' | 'phone'
  identifier: string
  sentTo: string
  channel: 'email' | 'sms' | 'console'
  devCode?: string
}

export interface CallInvite {
  conversationId: string
  from: { id: string; name: string }
}

export type ImagePurpose = 'message' | 'avatar'

export type VideoSource = { kind: 'youtube'; videoId: string; vertical: boolean } | { kind: 'file'; url: string }

/** A watch-together session, as sent by the server. `position` is "now" when received. */
export interface WatchState {
  conversationId: string
  url: string
  source: VideoSource
  playing: boolean
  position: number
  startedBy: { id: string; name: string }
  /** local time (ms) when this state arrived – used to work out the current position */
  receivedAt: number
  /** who caused this update (null = a refresh) */
  by: string | null
}
