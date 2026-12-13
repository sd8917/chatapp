import { useEffect } from 'react'
import { displayName } from '../api'
import { markRead } from '../store/chatThunks'
import { fetchConversations } from '../store/conversationsSlice'
import { socketConnect, socketDisconnect } from '../store/socketMiddleware'
import { callEnded, callInviteDismissed, callStarted, dialogClosed, dialogOpened } from '../store/uiSlice'
import { selectActiveConversation, selectConversationById, selectMe } from '../store/selectors'
import { useAppDispatch, useAppSelector } from '../store/withTypes'
import Sidebar from './Sidebar'
import ChatWindow from './ChatWindow'
import NewChatDialog from './NewChatDialog'
import Modal from './Modal'
import ProfileForm from './ProfileForm'
import VideoRoom from './VideoRoom'
import ImageViewer from './ImageViewer'
import ThemePicker from './ThemePicker'

/** Page layout. All data comes from the Redux store; this component only wires things up. */
export default function ChatApp() {
  const dispatch = useAppDispatch()
  const me = useAppSelector(selectMe)!
  const active = useAppSelector(selectActiveConversation)
  const dialog = useAppSelector((s) => s.ui.dialog)
  const incomingCall = useAppSelector((s) => s.ui.incomingCall)
  const activeCall = useAppSelector((s) => s.ui.activeCall)
  const callConv = useAppSelector((s) => selectConversationById(s, activeCall))

  // Load the chat list right away (it doesn't wait for the live connection),
  // and keep the real-time connection open while the chat screen is mounted
  useEffect(() => {
    dispatch(fetchConversations())
    dispatch(socketConnect())
    return () => {
      dispatch(socketDisconnect())
    }
  }, [dispatch])

  // Ask once for desktop notifications
  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }
  }, [])

  // Mark the open chat as read when the tab becomes visible again
  const activeId = active?.id
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && activeId) dispatch(markRead(activeId))
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [activeId, dispatch])

  return (
    <div className={`chat-app ${active ? 'has-active' : ''}`}>
      <Sidebar />

      {active ? (
        <ChatWindow key={active.id} conversationId={active.id} />
      ) : (
        <main className="empty-state">
          <div>
            <div className="empty-icon">💬</div>
            <h2>Welcome, {me.name}</h2>
            <p className="muted">Pick a chat on the left, or start a new one with someone's email or phone number.</p>
            <button className="btn primary" onClick={() => dispatch(dialogOpened('newChat'))}>
              + New chat
            </button>
          </div>
        </main>
      )}

      {dialog === 'newChat' && <NewChatDialog />}

      {dialog === 'profile' && (
        <Modal title="Your profile" onClose={() => dispatch(dialogClosed())}>
          <ProfileForm onSaved={() => dispatch(dialogClosed())} />
          <ThemePicker />
        </Modal>
      )}

      {incomingCall && !activeCall && (
        <div className="call-toast">
          <span>📹 {incomingCall.from.name} is calling…</span>
          <button className="btn primary small" onClick={() => dispatch(callStarted(incomingCall.conversationId))}>
            Join
          </button>
          <button className="btn ghost small" onClick={() => dispatch(callInviteDismissed())}>
            Dismiss
          </button>
        </div>
      )}

      {activeCall && (
        <VideoRoom
          roomId={activeCall}
          title={callConv ? displayName(callConv.other) : 'Video call'}
          onClose={() => dispatch(callEnded())}
        />
      )}

      <ImageViewer />
    </div>
  )
}
