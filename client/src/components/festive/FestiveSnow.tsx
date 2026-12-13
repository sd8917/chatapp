import { useMemo } from 'react'
import Particles from '../moments/Particles'
import { festiveNow } from '../../festive/celebrations'
import { seasonFor } from '../../festive/season'
import { useAppSelector } from '../../store/withTypes'
import './festive.css'

// light blue-grey flakes stay visible on light backgrounds too
const FLAKES = ['#ffffff', '#dce8f7', '#c6d8ef']

/** Gentle snowfall over the whole app during the festive season (can be turned off in Appearance). */
export default function FestiveSnow() {
  const enabled = useAppSelector((s) => s.settings.festive)
  const season = useMemo(() => seasonFor(festiveNow()), [])
  if (!enabled || !season) return null
  return (
    <div className="festive-snow" aria-hidden>
      <Particles kind="snow" rate={5} duration={Number.MAX_SAFE_INTEGER} colors={FLAKES} />
    </div>
  )
}
