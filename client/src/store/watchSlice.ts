import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { WatchState } from '../types'

interface WatchSliceState {
  /** conversationId -> active session (if any) */
  sessions: Record<string, WatchState>
  /** the chat whose player is open in this tab */
  openFor: string | null
  /** "Asha started watching" banner */
  invite: { conversationId: string; name: string } | null
  /** last error from the server, per chat */
  errors: Record<string, string>
}

const initialState: WatchSliceState = { sessions: {}, openFor: null, invite: null, errors: {} }

const watchSlice = createSlice({
  name: 'watch',
  initialState,
  reducers: {
    sessionUpdated(state, action: PayloadAction<{ state: WatchState; started?: boolean; myId: string }>) {
      const { state: session, started, myId } = action.payload
      state.sessions[session.conversationId] = session
      delete state.errors[session.conversationId]
      if (started && session.by !== myId && state.openFor !== session.conversationId) {
        state.invite = { conversationId: session.conversationId, name: session.startedBy.name }
      }
    },
    sessionEnded(state, action: PayloadAction<string>) {
      delete state.sessions[action.payload]
      if (state.openFor === action.payload) state.openFor = null
      if (state.invite?.conversationId === action.payload) state.invite = null
    },
    watchOpened(state, action: PayloadAction<string>) {
      state.openFor = action.payload
      if (state.invite?.conversationId === action.payload) state.invite = null
    },
    watchClosed(state) {
      state.openFor = null
    },
    inviteDismissed(state) {
      state.invite = null
    },
    watchError(state, action: PayloadAction<{ conversationId: string; message: string }>) {
      state.errors[action.payload.conversationId] = action.payload.message
    },
  },
})

export const { sessionUpdated, sessionEnded, watchOpened, watchClosed, inviteDismissed, watchError } =
  watchSlice.actions
export default watchSlice.reducer
