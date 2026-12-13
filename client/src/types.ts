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

export type MessageType = 'text' | 'image'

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
