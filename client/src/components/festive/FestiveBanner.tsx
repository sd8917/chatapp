import { useMemo, useState } from 'react'
import { festiveMoment, festiveNow } from '../../festive/celebrations'
import { greetingFor, seasonFor } from '../../festive/season'
import { momentPlayed } from '../../store/uiSlice'
import { selectMe } from '../../store/selectors'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import './festive.css'

const todayKey = () => new Date().toISOString().slice(0, 10)
const DISMISS_KEY = 'chat_festive_banner_hidden'

/** Seasonal greeting at the top of the chat list, with a button to play the celebration. */
export default function FestiveBanner() {
  const dispatch = useAppDispatch()
  const me = useAppSelector(selectMe)
  const enabled = useAppSelector((s) => s.settings.festive)
  const now = useMemo(() => festiveNow(), [])
  const season = seasonFor(now)
  const greeting = greetingFor(now, me?.name)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === todayKey()
    } catch {
      return false
    }
  })

  if (!enabled || !season || !greeting || hidden) return null

  function hide() {
    setHidden(true)
    try {
      localStorage.setItem(DISMISS_KEY, todayKey()) // back tomorrow
    } catch {
      /* ignore */
    }
  }

  return (
    <div className={`festive-banner ${season}`}>
      <span className="festive-banner-icon" aria-hidden>
        {greeting.icon}
      </span>
      <div className="festive-banner-body">
        <strong>{greeting.title}</strong>
        <span>{greeting.text}</span>
      </div>
      <button type="button" className="festive-play" onClick={() => dispatch(momentPlayed(festiveMoment(season)))}>
        ▶ Play
      </button>
      <button type="button" className="festive-close" onClick={hide} aria-label="Hide greeting for today">
        ✕
      </button>
    </div>
  )
}
