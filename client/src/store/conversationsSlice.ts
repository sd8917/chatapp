import { createAsyncThunk, createEntityAdapter, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { api } from '../api'
import type { Conversation, User } from '../types'

/** Normalized { ids, entities } storage, kept sorted by latest activity. */
const adapter = createEntityAdapter<Conversation>({
  sortComparer: (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
})

interface ExtraState {
  activeId: string | null
  /** conversationId -> the other person is typing */
  typing: Record<string, boolean>
  loaded: boolean
}

const initialState = adapter.getInitialState<ExtraState>({ activeId: null, typing: {}, loaded: false })

export const fetchConversations = createAsyncThunk('conversations/fetchAll', async () => {
  const { conversations } = await api<{ conversations: Conversation[] }>('/conversations')
  return conversations
})

/** Opens an existing chat or creates one with the person who owns this email/phone. */
export const startConversation = createAsyncThunk('conversations/start', async (identifier: string) => {
  const { conversation } = await api<{ conversation: Conversation }>('/conversations', {
    method: 'POST',
    body: { identifier },
  })
  return conversation
})

const conversationsSlice = createSlice({
  name: 'conversations',
  initialState,
  reducers: {
    activeChanged(state, action: PayloadAction<string | null>) {
      state.activeId = action.payload
    },
    conversationUpserted(state, action: PayloadAction<Conversation>) {
      adapter.upsertOne(state, action.payload)
    },
    unreadReset(state, action: PayloadAction<string>) {
      adapter.updateOne(state, { id: action.payload, changes: { unread: 0 } })
    },
    unreadIncremented(state, action: PayloadAction<string>) {
      const c = state.entities[action.payload]
      if (c) c.unread += 1
    },
    typingChanged(state, action: PayloadAction<{ conversationId: string; isTyping: boolean }>) {
      state.typing[action.payload.conversationId] = action.payload.isTyping
    },
    presenceChanged(state, action: PayloadAction<{ userId: string; online: boolean; lastSeenAt?: string }>) {
      const { userId, online, lastSeenAt } = action.payload
      for (const c of Object.values(state.entities)) {
        if (c?.other.id === userId) {
          c.other.online = online
          if (lastSeenAt) c.other.lastSeenAt = lastSeenAt
        }
      }
    },
    userUpdated(state, action: PayloadAction<User>) {
      for (const c of Object.values(state.entities)) {
        if (c?.other.id === action.payload.id) c.other = action.payload
      }
    },
    readReceipt(state, action: PayloadAction<{ conversationId: string; readAt: string }>) {
      adapter.updateOne(state, {
        id: action.payload.conversationId,
        changes: { otherLastReadAt: action.payload.readAt },
      })
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.fulfilled, (state, action) => {
        adapter.setAll(state, action.payload)
        state.loaded = true
      })
      .addCase(startConversation.fulfilled, (state, action) => {
        adapter.upsertOne(state, action.payload)
      })
  },
})

export const {
  activeChanged,
  conversationUpserted,
  unreadReset,
  unreadIncremented,
  typingChanged,
  presenceChanged,
  userUpdated,
  readReceipt,
} = conversationsSlice.actions

export const conversationSelectors = adapter.getSelectors()
export default conversationsSlice.reducer
