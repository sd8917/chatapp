import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CallInvite } from '../types'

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
}

const initialState: UiState = {
  authScreen: 'landing',
  dialog: null,
  connected: false,
  incomingCall: null,
  activeCall: null,
  viewerImage: null,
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
} = uiSlice.actions
export default uiSlice.reducer
