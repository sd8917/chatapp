// Actions that touch several slices or talk to the server.
import { api, displayName, prepareImage, uid, uploadImage } from '../api'
import type { Conversation, GifItem, Message, MomentKind, ReactionEmoji, ReplyPreview } from '../types'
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
  replyCancelled,
  reactionsUpdated,
} from './messagesSlice'
import { watchOpened, watchClosed } from './watchSlice'
import { callStarted, effectPlayed, momentPlayed } from './uiSlice'
import { effectForText } from '../components/effects/wordEffects'
import { emit } from './socketMiddleware'

type Page = { messages: Message[]; hasMore: boolean }

/**
 * Files of image messages that failed to send, kept outside Redux (state must stay serializable)
 * so "Retry" can upload them again.
 */
const failedUploads = new Map<string, { file: File; caption: string; replyTo: ReplyPreview | null }>()

/**
 * The message being replied to: an explicit one (retry) or the chat's current reply draft,
 * which is cleared because it's now used.
 */
function takeReply(
  conversationId: string,
  explicit: ReplyPreview | null | undefined,
  state: { messages: { replyDrafts: Record<string, ReplyPreview> } },
  dispatch: (a: ReturnType<typeof replyCancelled>) => unknown,
): ReplyPreview | null {
  if (explicit !== undefined) return explicit
  const draft = state.messages.replyDrafts[conversationId] ?? null
  if (draft) dispatch(replyCancelled(conversationId))
  return draft
}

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

/**
 * Makes sure a message is in the loaded history, loading older pages until it turns up.
 * Resolves to false if the chat's whole history was loaded and the message is not there.
 */
export const findMessage = createAppAsyncThunk(
  'chat/findMessage',
  async ({ conversationId, messageId }: { conversationId: string; messageId: string }, { dispatch, getState }) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const t = getState().messages.threads[conversationId]
      if (t?.items.some((m) => m.id === messageId)) return true
      if (!t?.hasMore) return false
      if (t.loadingOlder) await new Promise((r) => setTimeout(r, 120))
      else await dispatch(loadOlder(conversationId))
    }
    return false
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
  async (
    {
      conversationId,
      text,
      clientId = uid(),
      replyTo: explicitReply,
    }: { conversationId: string; text: string; clientId?: string; replyTo?: ReplyPreview | null },
    { dispatch, getState },
  ) => {
    const me = getState().auth.me!
    const replyTo = takeReply(conversationId, explicitReply, getState(), dispatch)
    const temp: Message = {
      id: clientId,
      clientId,
      conversation: conversationId,
      sender: me.id,
      type: 'text',
      text,
      image: null,
      replyTo,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }
    dispatch(messageUpserted(temp))
    try {
      const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { text, clientId, replyToId: replyTo?.id },
      })
      dispatch(messageUpserted({ ...message, status: undefined }))
    } catch (err) {
      dispatch(messageUpserted({ ...temp, status: 'failed', error: (err as Error).message }))
    }
  },
)

export const sendImage = createAppAsyncThunk(
  'chat/sendImage',
  async (
    {
      conversationId,
      file,
      caption = '',
      replyTo: explicitReply,
    }: { conversationId: string; file: File; caption?: string; replyTo?: ReplyPreview | null },
    { dispatch, getState },
  ) => {
    const me = getState().auth.me!
    const replyTo = takeReply(conversationId, explicitReply, getState(), dispatch)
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
      replyTo,
      localUrl,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }
    dispatch(messageUpserted(temp))
    try {
      const key = await uploadImage(prepared.blob, prepared.contentType, 'message')
      const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: {
          imageKey: key,
          width: prepared.width,
          height: prepared.height,
          text: caption,
          clientId,
          replyToId: replyTo?.id,
        },
      })
      dispatch(messageUpserted({ ...message, status: undefined }))
    } catch (err) {
      failedUploads.set(clientId, { file, caption, replyTo })
      dispatch(messageUpserted({ ...temp, status: 'failed', error: (err as Error).message }))
    }
  },
)

/** Sends a GIF or sticker picked from KLIPY (shown from KLIPY's CDN, nothing is uploaded). */
export const sendGif = createAppAsyncThunk(
  'chat/sendGif',
  async (
    {
      conversationId,
      gif,
      clientId = uid(),
      replyTo: explicitReply,
    }: { conversationId: string; gif: GifItem; clientId?: string; replyTo?: ReplyPreview | null },
    { dispatch, getState },
  ) => {
    const me = getState().auth.me!
    const replyTo = takeReply(conversationId, explicitReply, getState(), dispatch)
    const temp: Message = {
      id: clientId,
      clientId,
      conversation: conversationId,
      sender: me.id,
      type: 'gif',
      text: '',
      image: null,
      gif: { ...gif },
      replyTo,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }
    dispatch(messageUpserted(temp))
    try {
      const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { gif, clientId, replyToId: replyTo?.id },
      })
      dispatch(messageUpserted({ ...message, status: undefined }))
    } catch (err) {
      dispatch(messageUpserted({ ...temp, status: 'failed', error: (err as Error).message }))
    }
  },
)

export const retryMessage = createAppAsyncThunk('chat/retry', async (msg: Message, { dispatch }) => {
  const clientId = msg.clientId ?? msg.id
  dispatch(messageRemoved({ conversationId: msg.conversation, clientId }))
  const upload = failedUploads.get(clientId)
  if (msg.type === 'gif' && msg.gif) {
    const { id, title, url, previewUrl, width, height } = msg.gif
    await dispatch(
      sendGif({
        conversationId: msg.conversation,
        clientId,
        replyTo: msg.replyTo ?? null,
        gif: { id, title, url, previewUrl: previewUrl ?? url, width: width ?? 200, height: height ?? 200 },
      }),
    )
  } else if (msg.type === 'image' && upload) {
    failedUploads.delete(clientId)
    await dispatch(sendImage({ conversationId: msg.conversation, ...upload }))
  } else {
    await dispatch(
      sendText({ conversationId: msg.conversation, text: msg.text, clientId, replyTo: msg.replyTo ?? null }),
    )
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

    // a special moment from the other person plays over the whole app right away
    if (message.type === 'moment' && message.moment) dispatch(momentPlayed(message))

    dispatch(typingChanged({ conversationId: convId, isTyping: false }))
    if (isActive) {
      dispatch(markRead(convId))
      // "happy birthday", "love you"… set off an effect when you're looking at the chat
      const effect = message.type === 'text' && state.settings.wordEffects ? effectForText(message.text) : null
      if (effect) dispatch(effectPlayed(effect))
      return
    }
    dispatch(unreadIncremented(convId))

    if (!visible && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(displayName(conversation.other), {
        body:
          message.type === 'image'
            ? '📷 Photo'
            : message.type === 'moment'
              ? '✨ Sent you a special moment'
              : message.type === 'gif'
                ? '🎞️ GIF'
                : message.text,
      })
    }
  },
)

export const startCall = createAppAsyncThunk('chat/startCall', async (conversationId: string, { dispatch }) => {
  emit('call:invite', { conversationId })
  dispatch(callStarted(conversationId))
})

/**
 * Sets my reaction on a message (or removes it when it's the one I already have).
 * Shown immediately; reverted if the server refuses.
 */
export const toggleReaction = createAppAsyncThunk(
  'chat/toggleReaction',
  async ({ message, emoji }: { message: Message; emoji: ReactionEmoji }, { dispatch, getState }) => {
    const me = getState().auth.me!.id
    const current = getState().messages.threads[message.conversation]?.items.find((m) => m.id === message.id)
    const before = current?.reactions ?? []
    const removing = before.some((r) => r.userId === me && r.emoji === emoji)
    const optimistic = [...before.filter((r) => r.userId !== me), ...(removing ? [] : [{ userId: me, emoji }])]
    const key = { conversationId: message.conversation, messageId: message.id }
    dispatch(reactionsUpdated({ ...key, reactions: optimistic }))
    try {
      await api(`/conversations/${message.conversation}/messages/${message.id}/reaction`, {
        method: 'PUT',
        body: { emoji: removing ? null : emoji },
      })
    } catch {
      dispatch(reactionsUpdated({ ...key, reactions: before }))
    }
    return !removing
  },
)

/**
 * Sends a special moment (full-screen animation) with an optional photo,
 * and plays it here straight away so the sender sees what they sent.
 */
export const sendMoment = createAppAsyncThunk(
  'chat/sendMoment',
  async (
    {
      conversationId,
      kind,
      text,
      photo,
      html,
    }: { conversationId: string; kind: MomentKind; text: string; photo?: File | null; html?: string },
    { dispatch },
  ) => {
    let imageKey: string | undefined
    let localUrl: string | null = null
    if (photo) {
      const prepared = await prepareImage(photo, 1600)
      localUrl = URL.createObjectURL(prepared.blob)
      imageKey = await uploadImage(prepared.blob, prepared.contentType, 'message')
    }
    const clientId = uid()
    const { message } = await api<{ message: Message }>(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { moment: { kind, text, imageKey, html }, clientId },
    })
    dispatch(messageUpserted(message))
    // play with the local copy of the photo so it shows instantly – except AI scenes: they run in a
    // locked-down frame that can't read in-browser blob: links, so they use the uploaded photo's URL
    const playLocal = localUrl && message.moment && kind !== 'custom'
    dispatch(momentPlayed(playLocal ? { ...message, moment: { ...message.moment!, imageUrl: localUrl } } : message))
    return message
  },
)

/** Starts a synced video in this chat and opens the player. */
export const startWatching = createAppAsyncThunk(
  'watch/start',
  async ({ conversationId, url }: { conversationId: string; url: string }, { dispatch }) => {
    emit('watch:start', { conversationId, url })
    dispatch(watchOpened(conversationId))
  },
)

export const stopWatching = createAppAsyncThunk('watch/stop', async (conversationId: string, { dispatch }) => {
  emit('watch:end', { conversationId })
  dispatch(watchClosed())
})

export const requestWatchState = (conversationId: string) => emit('watch:get', { conversationId })

export const sendWatchControl = (conversationId: string, playing: boolean, position: number) =>
  emit('watch:control', { conversationId, playing, position })

export const sendTyping = (conversationId: string, isTyping: boolean) => emit('typing', { conversationId, isTyping })
