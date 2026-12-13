import { useEffect } from 'react'
import { restoreSession } from './store/authSlice'
import { selectAuthStatus, selectMe } from './store/selectors'
import { useAppDispatch, useAppSelector } from './store/withTypes'
import { authScreenChanged } from './store/uiSlice'
import Login from './components/Login'
import Landing from './components/landing/Landing'
import ProfileForm from './components/ProfileForm'
import ChatApp from './components/ChatApp'
import './styles.css'

export default function App() {
  const dispatch = useAppDispatch()
  const status = useAppSelector(selectAuthStatus)
  const me = useAppSelector(selectMe)
  const authScreen = useAppSelector((s) => s.ui.authScreen)

  useEffect(() => {
    if (status === 'checking') dispatch(restoreSession())
  }, [status, dispatch])

  if (status === 'checking') return <div className="splash">Loading…</div>
  if (status === 'signedOut' || !me) {
    return authScreen === 'landing' ? (
      <Landing
        onGetStarted={() => {
          dispatch(authScreenChanged('login'))
          window.scrollTo(0, 0)
        }}
      />
    ) : (
      <Login />
    )
  }

  // First login: ask for a display name before entering the chat
  if (!me.name)
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <h1>Set up your profile</h1>
          <p className="muted">This is how other people will see you.</p>
          <ProfileForm submitLabel="Continue" />
        </div>
      </div>
    )

  return <ChatApp />
}
