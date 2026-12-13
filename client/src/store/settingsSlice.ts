import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { api } from '../api'
import { loadStoredTheme, normalizeTheme, type ThemeSettings } from '../theme'
import { createAppAsyncThunk } from './withTypes'
import type { User } from '../types'

interface SettingsState {
  theme: ThemeSettings
  themeSaving: 'idle' | 'saving' | 'saved' | 'error'
}

const initialState: SettingsState = { theme: loadStoredTheme(), themeSaving: 'idle' }

/** Applies a new theme immediately, then saves it to the account so other devices get it too. */
export const changeTheme = createAppAsyncThunk(
  'settings/changeTheme',
  async (patch: Partial<ThemeSettings>, { dispatch, getState }) => {
    const theme = { ...getState().settings.theme, ...patch }
    dispatch(themeChanged(theme))
    if (!getState().auth.me) return theme // signed out: device only
    await api<{ user: User }>('/users/me', { method: 'PATCH', body: { theme } })
    return theme
  },
)

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    themeChanged(state, action: PayloadAction<ThemeSettings>) {
      state.theme = normalizeTheme(action.payload)
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(changeTheme.pending, (state) => {
        state.themeSaving = 'saving'
      })
      .addCase(changeTheme.fulfilled, (state) => {
        state.themeSaving = 'saved'
      })
      .addCase(changeTheme.rejected, (state) => {
        state.themeSaving = 'error'
      })
      // the account's saved theme wins when you sign in or reload
      .addMatcher(
        (a): a is PayloadAction<User> | PayloadAction<{ user: User }> =>
          a.type === 'auth/restoreSession/fulfilled' || a.type === 'auth/loggedIn',
        (state, action) => {
          const user = 'user' in action.payload ? action.payload.user : action.payload
          if (user.theme) state.theme = normalizeTheme(user.theme)
        },
      )
  },
})

export const { themeChanged } = settingsSlice.actions
export default settingsSlice.reducer
