import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit'
import authReducer, { loggedOut } from './authSlice'
import conversationsReducer from './conversationsSlice'
import messagesReducer from './messagesSlice'
import uiReducer from './uiSlice'
import { socketMiddleware } from './socketMiddleware'

const appReducer = combineReducers({
  auth: authReducer,
  conversations: conversationsReducer,
  messages: messagesReducer,
  ui: uiReducer,
})

// Signing out wipes every slice, so the next account starts clean.
const rootReducer = (state: ReturnType<typeof appReducer> | undefined, action: UnknownAction) =>
  appReducer(loggedOut.match(action) ? undefined : state, action)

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
