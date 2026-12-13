import { useEffect, useRef } from 'react'
import { applyTheme, storeTheme, watchSystemMode } from './theme'
import { restoreSession } from './store/authSlice'
import { selectAuthStatus, selectMe } from './store/selectors'
import { useAppDispatch, useAppSelector } from './store/withTypes'
import { authScreenChanged } from './store/uiSlice'
import Login from './components/Login'
import Landing from './components/landing/Landing'
import ProfileForm from './components/ProfileForm'
import ChatApp from './components/ChatApp'
import FestiveSnow from './components/festive/FestiveSnow'
import './styles.css'

export default function App() {
  const dispatch = useAppDispatch()
  const status = useAppSelector(selectAuthStatus)
  const me = useAppSelector(selectMe)
  const authScreen = useAppSelector((s) => s.ui.authScreen)
  const theme = useAppSelector((s) => s.settings.theme)
  const firstPaint = useRef(true)

  // Apply the theme to the page, remember it on this device, and follow the OS in "System" mode
  useEffect(() => {
    applyTheme(theme, { animate: !firstPaint.current })
    firstPaint.current = false
    storeTheme(theme)
    if (theme.mode !== 'system') return
    return watchSystemMode(() => applyTheme(theme, { animate: true }))
  }, [theme])

  useEffect(() => {
    if (status === 'checking') dispatch(restoreSession())
  }, [status, dispatch])

  if (status === 'checking') return <div className="splash">Loading…</div>

  return (
    <>
      <FestiveSnow />
      {screen()}
    </>
  )

  function screen() {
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
}
