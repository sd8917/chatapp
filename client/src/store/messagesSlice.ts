import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Message, Thread } from '../types'

/** conversationId -> loaded messages of that chat (oldest first). */
interface MessagesState {
  threads: Record<string, Thread>
}

const initialState: MessagesState = { threads: {} }

const emptyThread = (): Thread => ({ items: [], hasMore: false, loaded: false, loadingOlder: false })

const sameMessage = (a: Message, b: Message) => a.id === b.id || (!!b.clientId && a.clientId === b.clientId)

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {
    /** Latest page from the server. Keeps optimistic messages that are still sending or failed. */
    latestLoaded(state, action: PayloadAction<{ conversationId: string; messages: Message[]; hasMore: boolean }>) {
      const { conversationId, messages, hasMore } = action.payload
      const existing = state.threads[conversationId]?.items ?? []
      const pending = existing.filter((m) => m.status && !messages.some((x) => x.clientId === m.clientId))
      state.threads[conversationId] = { items: [...messages, ...pending], hasMore, loaded: true, loadingOlder: false }
    },
    olderRequested(state, action: PayloadAction<string>) {
      const t = (state.threads[action.payload] ??= emptyThread())
      t.loadingOlder = true
    },
    olderLoaded(state, action: PayloadAction<{ conversationId: string; messages: Message[]; hasMore: boolean }>) {
      const t = (state.threads[action.payload.conversationId] ??= emptyThread())
      t.items = [...action.payload.messages, ...t.items]
      t.hasMore = action.payload.hasMore
      t.loadingOlder = false
    },
    olderFailed(state, action: PayloadAction<string>) {
      const t = state.threads[action.payload]
      if (t) t.loadingOlder = false
    },
    /**
     * Adds a message or replaces the matching one (same id, or same clientId for an optimistic
     * message). Ignored for chats that were never opened – they are fetched when opened.
     */
    messageUpserted(state, action: PayloadAction<Message>) {
      const msg = action.payload
      const t = state.threads[msg.conversation]
      if (!t) return
      const idx = t.items.findIndex((m) => sameMessage(m, msg))
      // replace (not merge) so a server copy clears 'sending'/'failed'; keep the local preview to avoid a flash
      if (idx >= 0) t.items[idx] = { ...msg, localUrl: msg.localUrl ?? t.items[idx].localUrl }
      else t.items.push(msg)
    },
    messageRemoved(state, action: PayloadAction<{ conversationId: string; clientId: string }>) {
      const t = state.threads[action.payload.conversationId]
      if (t) t.items = t.items.filter((m) => m.clientId !== action.payload.clientId)
    },
  },
})

export const { latestLoaded, olderRequested, olderLoaded, olderFailed, messageUpserted, messageRemoved } =
  messagesSlice.actions
export default messagesSlice.reducer
