import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit'
import authReducer, { loggedOut } from './authSlice'
import conversationsReducer from './conversationsSlice'
import messagesReducer from './messagesSlice'
import uiReducer from './uiSlice'
import settingsReducer from './settingsSlice'
import watchReducer from './watchSlice'
import { socketMiddleware } from './socketMiddleware'

const appReducer = combineReducers({
  auth: authReducer,
  conversations: conversationsReducer,
  messages: messagesReducer,
  ui: uiReducer,
  settings: settingsReducer,
  watch: watchReducer,
})

type AppState = ReturnType<typeof appReducer>

// Signing out wipes every slice, so the next account starts clean –
// except device settings like the theme, which stay on this device.
const rootReducer = (state: AppState | undefined, action: UnknownAction) =>
  appReducer(loggedOut.match(action) ? ({ settings: state?.settings } as Partial<AppState> as AppState) : state, action)

export function makeStore() {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().concat(socketMiddleware),
  })
}

export const store = makeStore()

export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<typeof rootReducer>
export type AppDispatch = AppStore['dispatch']
