import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { api, getToken, setToken } from '../api'
import type { AuthResult, User } from '../types'

type AuthStatus = 'checking' | 'signedOut' | 'signedIn'

interface AuthState {
  me: User | null
  status: AuthStatus
}

const initialState: AuthState = {
  me: null,
  status: getToken() ? 'checking' : 'signedOut',
}

/** Restores the session from the saved token on page load. */
export const restoreSession = createAsyncThunk('auth/restoreSession', async () => {
  const { user } = await api<{ user: User }>('/auth/me')
  return user
})

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loggedIn(state, action: PayloadAction<AuthResult>) {
      setToken(action.payload.token)
      state.me = action.payload.user
      state.status = 'signedIn'
    },
    profileUpdated(state, action: PayloadAction<User>) {
      state.me = action.payload
    },
    /** Also resets every other slice (see store/index.ts). */
    loggedOut(state) {
      setToken(null)
      state.me = null
      state.status = 'signedOut'
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.me = action.payload
        state.status = 'signedIn'
      })
      .addCase(restoreSession.rejected, (state) => {
        setToken(null)
        state.status = 'signedOut'
      })
  },
})

export const { loggedIn, profileUpdated, loggedOut } = authSlice.actions
export default authSlice.reducer
