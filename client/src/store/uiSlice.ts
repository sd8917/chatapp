import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CallInvite, Message } from '../types'
import type { WordEffect } from '../components/effects/wordEffects'

type Dialog = 'newChat' | 'profile' | null
/** What a signed-out visitor sees */
type AuthScreen = 'landing' | 'login'

interface UiState {
  authScreen: AuthScreen
  dialog: Dialog
  connected: boolean
  incomingCall: CallInvite | null
  /** conversation id of the call this tab is in */
  activeCall: string | null
  /** URL of the image open in the full-screen viewer */
  viewerImage: string | null
  /** the special moment playing full-screen */
  playingMoment: Message | null
  /** full-screen effect set off by a message's words; key restarts it */
  effect: { key: number; effect: WordEffect } | null
}

const initialState: UiState = {
  authScreen: 'landing',
  dialog: null,
  connected: false,
  incomingCall: null,
  activeCall: null,
  viewerImage: null,
  playingMoment: null,
  effect: null,
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    authScreenChanged(state, action: PayloadAction<AuthScreen>) {
      state.authScreen = action.payload
    },
    dialogOpened(state, action: PayloadAction<Dialog>) {
      state.dialog = action.payload
    },
    dialogClosed(state) {
      state.dialog = null
    },
    connectionChanged(state, action: PayloadAction<boolean>) {
      state.connected = action.payload
    },
    callInviteReceived(state, action: PayloadAction<CallInvite>) {
      state.incomingCall = action.payload
    },
    callInviteDismissed(state) {
      state.incomingCall = null
    },
    callStarted(state, action: PayloadAction<string>) {
      state.activeCall = action.payload
      state.incomingCall = null
    },
    callEnded(state) {
      state.activeCall = null
    },
    imageViewerOpened(state, action: PayloadAction<string>) {
      state.viewerImage = action.payload
    },
    imageViewerClosed(state) {
      state.viewerImage = null
    },
    momentPlayed(state, action: PayloadAction<Message>) {
      state.playingMoment = action.payload
    },
    momentClosed(state) {
      state.playingMoment = null
    },
    effectPlayed(state, action: PayloadAction<WordEffect>) {
      state.effect = { key: (state.effect?.key ?? 0) + 1, effect: action.payload }
    },
    effectEnded(state, action: PayloadAction<number>) {
      if (state.effect?.key === action.payload) state.effect = null
    },
  },
})

export const {
  authScreenChanged,
  dialogOpened,
  dialogClosed,
  connectionChanged,
  callInviteReceived,
  callInviteDismissed,
  callStarted,
  callEnded,
  imageViewerOpened,
  imageViewerClosed,
  momentPlayed,
  momentClosed,
  effectPlayed,
  effectEnded,
} = uiSlice.actions
export default uiSlice.reducer
