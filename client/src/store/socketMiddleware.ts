// The Socket.IO connection lives here, outside React and outside the state tree
// (a socket is not serializable). Server events are turned into Redux actions.
import { createAction, type Middleware } from '@reduxjs/toolkit'
import { io, type Socket } from 'socket.io-client'
import { getToken } from '../api'
import type { CallInvite, Conversation, Message, Reaction, User, WatchState } from '../types'
import { loggedOut } from './authSlice'
import { fetchConversations, presenceChanged, readReceipt, typingChanged, userUpdated } from './conversationsSlice'
import { callInviteReceived, connectionChanged } from './uiSlice'
import { loadLatest, messageReceived } from './chatThunks'
import { reactionsUpdated } from './messagesSlice'
import { sessionEnded, sessionUpdated, watchError } from './watchSlice'
import type { AppDispatch, RootState } from './index'

export const socketConnect = createAction('socket/connect')
export const socketDisconnect = createAction('socket/disconnect')

let socket: Socket | null = null

/** The live socket, for code that needs raw events (WebRTC signaling in VideoRoom). */
export const getSocket = (): Socket | null => socket

export function emit(event: string, payload?: unknown): void {
  socket?.emit(event, payload)
}

const TYPING_TIMEOUT_MS = 5000
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>()

export const socketMiddleware: Middleware<object, RootState> = (api) => (next) => (action) => {
  const dispatch = api.dispatch as AppDispatch

  if (socketConnect.match(action) && !socket) {
    const s = io({ auth: { token: getToken() } })
    socket = s

    s.on('connect', () => {
      dispatch(connectionChanged(true))
      // catch up on anything missed while disconnected
      dispatch(fetchConversations())
      const activeId = api.getState().conversations.activeId
      if (activeId) dispatch(loadLatest(activeId))
    })
    s.on('disconnect', () => dispatch(connectionChanged(false)))
    s.on('connect_error', (err: Error) => {
      if (err.message === 'unauthorized') dispatch(loggedOut())
    })

    s.on('message:new', (payload: { message: Message; conversation: Conversation }) =>
      dispatch(messageReceived(payload)),
    )

    s.on('typing', (p: { conversationId: string; isTyping: boolean }) => {
      dispatch(typingChanged(p))
      clearTimeout(typingTimers.get(p.conversationId))
      if (p.isTyping) {
        typingTimers.set(
          p.conversationId,
          setTimeout(
            () => dispatch(typingChanged({ conversationId: p.conversationId, isTyping: false })),
            TYPING_TIMEOUT_MS,
          ),
        )
      }
    })

    s.on('presence', (p: { userId: string; online: boolean; lastSeenAt?: string }) => dispatch(presenceChanged(p)))
    s.on('user:updated', (user: User) => dispatch(userUpdated(user)))
    s.on('conversation:read', (p: { conversationId: string; readAt: string }) => dispatch(readReceipt(p)))
    s.on('call:invite', (invite: CallInvite) => dispatch(callInviteReceived(invite)))

    s.on('message:reaction', (p: { conversationId: string; messageId: string; reactions: Reaction[] }) =>
      dispatch(reactionsUpdated(p)),
    )

    // ----- watch together -----
    s.on('watch:state', (p: { state: Omit<WatchState, 'receivedAt' | 'by'>; by: string | null; started?: boolean }) =>
      dispatch(
        sessionUpdated({
          state: { ...p.state, by: p.by, receivedAt: Date.now() },
          started: p.started,
          myId: api.getState().auth.me?.id ?? '',
        }),
      ),
    )
    s.on('watch:ended', (p: { conversationId: string }) => dispatch(sessionEnded(p.conversationId)))
    s.on('watch:error', (p: { conversationId: string; message: string }) => dispatch(watchError(p)))
  }

  if ((socketDisconnect.match(action) || loggedOut.match(action)) && socket) {
    socket.close()
    socket = null
    typingTimers.forEach(clearTimeout)
    typingTimers.clear()
  }

  return next(action)
}
