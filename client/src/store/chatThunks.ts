// Actions that touch several slices or talk to the server.
import { api, displayName, prepareImage, uid, uploadImage } from '../api'
import type { Conversation, Message } from '../types'
import { createAppAsyncThunk } from './withTypes'
import {
  activeChanged,
  conversationUpserted,
  typingChanged,
  unreadIncremented,
  unreadReset,
} from './conversationsSlice'
import {
  latestLoaded,
  messageRemoved,
  messageUpserted,
  olderFailed,
  olderLoaded,
  olderRequested,
} from './messagesSlice'
import { callStarted } from './uiSlice'
import { emit } from './socketMiddleware'

type Page = { messages: Message[]; hasMore: boolean }

/**
 * Files of image messages that failed to send, kept outside Redux (state must stay serializable)
 * so "Retry" can upload them again.
 */
const failedUploads = new Map<string, { file: File; caption: string }>()

export const markRead = createAppAsyncThunk('chat/markRead', async (conversationId: string, { dispatch }) => {
  dispatch(unreadReset(conversationId))
  await api(`/conversations/${conversationId}/read`, { method: 'POST' }).catch(() => {})
})

export const loadLatest = createAppAsyncThunk('chat/loadLatest', async (conversationId: string, { dispatch }) => {
  const page = await api<Page>(`/conversations/${conversationId}/messages`)
  dispatch(latestLoaded({ conversationId, ...page }))
})

export const loadOlder = createAppAsyncThunk(
  'chat/loadOlder',
  async (conversationId: string, { dispatch, getState }) => {
    const oldest = getState().messages.threads[conversationId]?.items.find((m) => !m.status)
    if (!oldest) return
    dispatch(olderRequested(conversationId))
    try {
      const page = await api<Page>(
        `/conversations/${conversationId}/messages?before=${encodeURIComponent(oldest.createdAt)}`,
      )
      dispatch(olderLoaded({ conversationId, ...page }))
    } catch {
      dispatch(olderFailed(conversationId))
    }
  },
  {
    // skip if there is nothing more, or a page is already loading
    condition: (conversationId, { getState }) => {
      const t = getState().messages.threads[conversationId]
      return !!t?.hasMore && !t.loadingOlder
    },
  },
)

export const openConversation = createAppAsyncThunk(
  'chat/open',
  async (conversationId: string, { dispatch, getState }) => {
    dispatch(activeChanged(conversationId))
    dispatch(markRead(conversationId))
    if (!getState().messages.threads[conversationId]?.loaded) await dispatch(loadLatest(conversationId))
  },
)

export const sendText = createAppAsyncThunk(
  'chat/sendText',
  async ({ conversationId, text, clientId = uid() }: { conversationId: string; text: string; clientId?: string }, { dispatch, getState }) => {
    const me = getState().auth.me!
    const temp: Message = {
      id: clientId,
      clientId,
      conversation: conversationId,
      sender: me.id,
      type: 'text',
      text,
      image: null,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }
    dispatch(messageUpserted(temp))
    try {
      const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { text, clientId },
      })
      dispatch(messageUpserted({ ...message, status: undefined }))
    } catch (err) {
      dispatch(messageUpserted({ ...temp, status: 'failed', error: (err as Error).message }))
    }
  },
)

export const sendImage = createAppAsyncThunk(
  'chat/sendImage',
  async ({ conversationId, file, caption = '' }: { conversationId: string; file: File; caption?: string }, { dispatch, getState }) => {
    const me = getState().auth.me!
    const clientId = uid()
    let prepared
    try {
      prepared = await prepareImage(file)
    } catch (err) {
      alert((err as Error).message)
      return
    }
    const localUrl = URL.createObjectURL(prepared.blob)
    const temp: Message = {
      id: clientId,
      clientId,
      conversation: conversationId,
      sender: me.id,
      type: 'image',
      text: caption,
      image: { url: localUrl, width: prepared.width, height: prepared.height },
      localUrl,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }
    dispatch(messageUpserted(temp))
    try {
      const key = await uploadImage(prepared.blob, prepared.contentType, 'message')
      const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { imageKey: key, width: prepared.width, height: prepared.height, text: caption, clientId },
      })
      dispatch(messageUpserted({ ...message, status: undefined }))
    } catch (err) {
      failedUploads.set(clientId, { file, caption })
      dispatch(messageUpserted({ ...temp, status: 'failed', error: (err as Error).message }))
    }
  },
)

export const retryMessage = createAppAsyncThunk('chat/retry', async (msg: Message, { dispatch }) => {
  const clientId = msg.clientId ?? msg.id
  dispatch(messageRemoved({ conversationId: msg.conversation, clientId }))
  const upload = failedUploads.get(clientId)
  if (msg.type === 'image' && upload) {
    failedUploads.delete(clientId)
    await dispatch(sendImage({ conversationId: msg.conversation, ...upload }))
  } else {
    await dispatch(sendText({ conversationId: msg.conversation, text: msg.text, clientId }))
  }
})

/** Handles a `message:new` event from the server. */
export const messageReceived = createAppAsyncThunk(
  'chat/messageReceived',
  async ({ message, conversation }: { message: Message; conversation: Conversation }, { dispatch, getState }) => {
    const state = getState()
    const convId = conversation.id
    const mine = message.sender === state.auth.me?.id
    const visible = document.visibilityState === 'visible'
    const isActive = state.conversations.activeId === convId && visible

    dispatch(messageUpserted(message))
    // keep the local unread count; the server's summary is per-recipient but has no unread number
    dispatch(conversationUpserted({ ...conversation, unread: state.conversations.entities[convId]?.unread ?? 0 }))
    if (mine) return

    dispatch(typingChanged({ conversationId: convId, isTyping: false }))
    if (isActive) {
      dispatch(markRead(convId))
      return
    }
    dispatch(unreadIncremented(convId))

    if (!visible && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(displayName(conversation.other), {
        body: message.type === 'image' ? '📷 Photo' : message.text,
      })
    }
  },
)

export const startCall = createAppAsyncThunk('chat/startCall', async (conversationId: string, { dispatch }) => {
  emit('call:invite', { conversationId })
  dispatch(callStarted(conversationId))
})

export const sendTyping = (conversationId: string, isTyping: boolean) =>
  emit('typing', { conversationId, isTyping })
