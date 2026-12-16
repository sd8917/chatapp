import { useEffect, useMemo } from 'react'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import { effectEnded } from '../../store/uiSlice'
import Particles from '../moments/Particles'
import Fireworks from '../moments/Fireworks'
import type { WordEffect } from './wordEffects'
import './effects.css'

const DURATION_MS = 3800

/** Repeatable pseudo-random number in [0, 1): the same seed always gives the same layout. */
const rand = (seed: number, n: number) => {
  const x = Math.sin(seed * 78.233 + n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/** Emoji drifting down the screen (or up, for balloons). Plain DOM, so it's light. */
function EmojiRain({ emoji, rise, seed }: { emoji: string[]; rise?: boolean; seed: number }) {
  const drops = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        char: emoji[i % emoji.length],
        left: rand(seed, i * 5) * 96,
        delay: rand(seed, i * 5 + 1) * 1.4,
        duration: 2.2 + rand(seed, i * 5 + 2) * 1.4,
        size: 26 + rand(seed, i * 5 + 3) * 22,
        sway: (rand(seed, i * 5 + 4) - 0.5) * 80,
      })),
    [emoji, seed],
  )
  return (
    <div className={`emoji-rain ${rise ? 'rise' : ''}`} aria-hidden>
      {drops.map((d, i) => (
        <span
          key={i}
          style={
            {
              left: `${d.left}%`,
              fontSize: d.size,
              animationDelay: `${d.delay}s`,
              animationDuration: `${d.duration}s`,
              '--sway': `${d.sway}px`,
            } as React.CSSProperties
          }
        >
          {d.char}
        </span>
      ))}
    </div>
  )
}

function Effect({ effect, seed }: { effect: WordEffect; seed: number }) {
  switch (effect.kind) {
    case 'confetti':
      return (
        <>
          <Particles kind="confetti" burst={140} duration={1200} rate={40} />
          {effect.emoji && <EmojiRain emoji={effect.emoji} rise={effect.rise} seed={seed} />}
        </>
      )
    case 'hearts':
      return <Particles kind="hearts" duration={2200} rate={22} />
    case 'fireworks':
      return <Fireworks duration={2800} rate={2.4} />
    case 'snow':
      return <Particles kind="snow" duration={2600} rate={60} />
    case 'emoji':
      return <EmojiRain emoji={effect.emoji ?? ['✨']} rise={effect.rise} seed={seed} />
  }
}

/** Plays the effect a message's words set off, over the whole app, without blocking taps. */
export default function EffectsLayer() {
  const dispatch = useAppDispatch()
  const playing = useAppSelector((s) => s.ui.effect)

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => dispatch(effectEnded(playing.key)), DURATION_MS)
    return () => clearTimeout(t)
  }, [playing, dispatch])

  if (!playing) return null
  return (
    <div className="effects-layer" key={playing.key}>
      <Effect effect={playing.effect} seed={playing.key} />
    </div>
  )
}
