import { useEffect, useState } from 'react'
import { festiveMoment, festiveNow, firstTimeThisYear } from '../../festive/celebrations'
import {
  festivePreviewFromUrl,
  isChristmasDay,
  isNewYearsDay,
  isNewYearsEve,
  newYearFor,
  nextMidnight,
} from '../../festive/season'
import { momentPlayed } from '../../store/uiSlice'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import './festive.css'

const COUNTDOWN_FROM_S = 10

function midnightTarget(): number {
  const preview = festivePreviewFromUrl()
  const real = new Date()
  if (preview === 'countdown') return Date.now() + (COUNTDOWN_FROM_S + 3) * 1000
  if (isNewYearsEve(real)) return nextMidnight(real).getTime()
  return 0
}

/**
 * Automatic celebrations for everyone who has the app open:
 *  - Christmas Eve / Day: the Christmas scene plays once
 *  - New Year's Eve: a full-screen countdown for the last 10 seconds before local midnight, then fireworks
 *  - New Year's Day: the New Year scene plays once (for people who weren't online at midnight)
 * ?festive=christmas | newyear | countdown previews these at any time of year.
 */
export default function FestiveCelebrations() {
  const dispatch = useAppDispatch()
  const enabled = useAppSelector((s) => s.settings.festive)
  const playing = useAppSelector((s) => !!s.ui.playingMoment)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  // New Year's Eve: when is midnight? (worked out once when the app opens)
  const [target, setTarget] = useState(midnightTarget)

  // One-off scenes on the day itself
  useEffect(() => {
    if (!enabled) return
    const preview = festivePreviewFromUrl()
    const now = festiveNow(preview)
    let kind: 'christmas' | 'newyear' | null = null
    if (isChristmasDay(now) && (preview === 'christmas' || firstTimeThisYear('christmas', now.getFullYear())))
      kind = 'christmas'
    if (isNewYearsDay(now) && (preview === 'newyear' || firstTimeThisYear('newyear', now.getFullYear())))
      kind = 'newyear'
    if (!kind) return
    const t = window.setTimeout(() => dispatch(momentPlayed(festiveMoment(kind))), 1200)
    return () => window.clearTimeout(t)
  }, [enabled, dispatch])

  // Tick towards midnight
  useEffect(() => {
    if (!target || !enabled) return
    const tick = () => {
      const ms = target - Date.now()
      if (ms <= 0) {
        setSecondsLeft(null)
        setTarget(0)
        const year = festivePreviewFromUrl() === 'countdown' ? newYearFor(new Date()) : new Date().getFullYear()
        firstTimeThisYear('newyear', year) // don't replay it again later today
        dispatch(momentPlayed(festiveMoment('newyear', { live: true })))
        return
      }
      setSecondsLeft(ms <= COUNTDOWN_FROM_S * 1000 ? Math.ceil(ms / 1000) : null)
    }
    tick()
    const id = window.setInterval(tick, 200)
    return () => window.clearInterval(id)
  }, [target, enabled, dispatch])

  if (secondsLeft == null || playing) return null
  const year = newYearFor(new Date())
  return (
    <div className="ny-live" role="timer" aria-live="assertive" aria-label={`${secondsLeft} seconds to ${year}`}>
      <p className="ny-live-label">Countdown to {year}</p>
      <div key={secondsLeft} className="ny-live-number">
        {secondsLeft}
      </div>
      <div className="ny-live-ring" style={{ ['--p' as string]: `${(secondsLeft / COUNTDOWN_FROM_S) * 100}%` }} />
      <p className="ny-live-hint">Happy New Year from everyone at Chat 💚</p>
    </div>
  )
}
