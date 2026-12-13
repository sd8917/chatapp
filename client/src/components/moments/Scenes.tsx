import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Moment } from '../../types'
import Particles from './Particles'

export interface SceneProps {
  moment: Moment
  /** who the moment is for / from (display names) */
  toName: string
  fromName: string
  /** true when the person watching is the one who received it */
  isRecipient: boolean
  /** proposal only: the recipient said yes */
  onYes?: () => void
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Photo woven into a scene, in one of a few frames. */
function ScenePhoto({
  url,
  frame,
  className = '',
}: {
  url: string | null
  frame: 'heart' | 'polaroid' | 'round'
  className?: string
}) {
  if (!url) return null
  return (
    <div className={`m-photo m-photo-${frame} ${className}`}>
      <img src={url} alt="" />
    </div>
  )
}

// ───────────────────────────── 🌹 A rose for you ─────────────────────────────

function RoseSvg() {
  return (
    <svg className="rose-svg" viewBox="0 0 200 420" aria-hidden>
      <defs>
        <radialGradient id="rose-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ff5d7e" stopOpacity=".55" />
          <stop offset="1" stopColor="#ff5d7e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rose-stem" x1="0" x2="1">
          <stop offset="0" stopColor="#24692f" />
          <stop offset="1" stopColor="#3f9b4c" />
        </linearGradient>
      </defs>
      <circle className="rose-glow" cx="100" cy="112" r="95" fill="url(#rose-glow)" />
      <path
        d="M100 412 C 95 340, 108 270, 100 150"
        stroke="url(#rose-stem)"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <path className="rose-leaf" d="M101 305 C 70 292, 52 266, 48 240 C 80 244, 98 270, 101 305Z" fill="#3f9b4c" />
      <path
        className="rose-leaf r2"
        d="M100 248 C 130 236, 148 212, 154 190 C 124 194, 104 218, 100 248Z"
        fill="#358a42"
      />
      <path d="M98 330 l-9 -8 M103 280 l9 -7" stroke="#24692f" strokeWidth="3" strokeLinecap="round" />
      <path d="M86 156 C 92 146, 108 146, 114 156 C 108 152, 92 152, 86 156Z" fill="#2f7d3a" />
      <g className="rose-bloom">
        <path className="petal p1" d="M70 84 C 70 46, 130 46, 130 84 C 116 70, 84 70, 70 84Z" fill="#8c0b24" />
        <path className="petal p2" d="M100 156 C 44 156, 36 96, 66 74 C 78 102, 90 126, 100 156Z" fill="#a10f2b" />
        <path className="petal p3" d="M100 156 C 156 156, 164 96, 134 74 C 122 102, 110 126, 100 156Z" fill="#a10f2b" />
        <path className="petal p4" d="M62 98 C 60 146, 140 146, 138 98 C 122 114, 78 114, 62 98Z" fill="#cf1d43" />
        <path className="petal p5" d="M80 96 C 78 64, 122 64, 120 96 C 110 86, 90 86, 80 96Z" fill="#e0304f" />
        <path className="petal p6" d="M90 96 C 90 78, 110 78, 110 96 C 104 90, 96 90, 90 96Z" fill="#ff6f8c" />
        <path className="petal p7" d="M70 106 C 80 142, 120 142, 130 106 C 112 126, 88 126, 70 106Z" fill="#e02b52" />
        <path
          className="petal p8"
          d="M86 100 C 92 112, 108 112, 114 100"
          stroke="#a10f2b"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

export function RoseScene({ moment, toName, fromName }: SceneProps) {
  return (
    <div className="m-scene m-rose">
      <Particles kind="sparkles" rate={6} duration={9000} />
      <div className="rose-wrap">
        <RoseSvg />
      </div>
      <Particles kind="petals" delay={2300} duration={6000} rate={14} />
      <div className="m-caption rose-caption">
        <p className="m-to">For {toName}</p>
        {moment.imageUrl && <ScenePhoto url={moment.imageUrl} frame="heart" className="rose-photo" />}
        <h2 className="m-title script">{moment.text || 'A rose for you 🌹'}</h2>
        <p className="m-from">with love, {fromName}</p>
      </div>
    </div>
  )
}

// ───────────────────────────── 💌 Love letter ─────────────────────────────

export function LetterScene({ moment, toName, fromName }: SceneProps) {
  return (
    <div className="m-scene m-letter">
      <Particles kind="hearts" rate={7} duration={9000} />
      <div className="env-flight">
        <div className="envelope">
          <div className="env-back" />
          <div className="env-card">
            {moment.imageUrl && <ScenePhoto url={moment.imageUrl} frame="polaroid" />}
            <p className="env-dear">Dear {toName},</p>
            <p className="env-text script">{moment.text || 'I love you more than words can say 💌'}</p>
            <p className="env-sign">— {fromName}</p>
          </div>
          <div className="env-front" />
          <div className="env-flap" />
          <div className="env-seal">❤</div>
        </div>
      </div>
    </div>
  )
}

// ───────────────────────────── 🚗 Love ride ─────────────────────────────

function CarSvg() {
  return (
    <svg className="car-svg" viewBox="0 0 240 130" aria-hidden>
      <ellipse cx="120" cy="118" rx="100" ry="7" fill="rgba(0,0,0,.25)" />
      <g className="car-body">
        <path
          d="M18 88 Q16 66 38 62 L72 58 Q94 26 128 24 L156 25 Q180 28 194 58 L214 63 Q228 68 228 86 L228 96 Q228 100 222 100 L22 100 Q16 100 18 94Z"
          fill="#e8395c"
        />
        <path d="M80 60 Q98 34 126 33 L126 60Z" fill="#ffe9ef" />
        <path d="M134 33 L154 34 Q172 37 184 60 L134 60Z" fill="#ffe9ef" />
        <rect x="128" y="32" width="5" height="29" fill="#e8395c" />
        {/* the couple, leaning together */}
        <g className="car-couple">
          <circle cx="112" cy="50" r="9" fill="#4a2f25" />
          <path d="M101 60 Q112 50 123 60Z" fill="#6b4ba3" />
          <circle cx="146" cy="49" r="9" fill="#2d211b" />
          <path d="M104 44 Q112 34 121 44" fill="#2d211b" />
          <path d="M135 60 Q146 49 157 60Z" fill="#2f6fdb" />
          <path
            className="car-heart"
            d="M129 30 c -4 -6 -12 -2 -8 4 l 8 7 l 8 -7 c 4 -6 -4 -10 -8 -4z"
            fill="#ff4d6d"
          />
        </g>
        <rect x="24" y="74" width="204" height="4" fill="#c2264a" />
        <circle cx="222" cy="78" r="5" fill="#ffe08a" />
        <rect x="18" y="80" width="8" height="6" rx="2" fill="#ff9f1c" />
      </g>
      <g className="wheel w1">
        <circle cx="62" cy="100" r="17" fill="#232323" />
        <circle cx="62" cy="100" r="8" fill="#cfd4da" />
        <path d="M62 86 V114 M48 100 H76" stroke="#8a9199" strokeWidth="3" />
      </g>
      <g className="wheel w2">
        <circle cx="182" cy="100" r="17" fill="#232323" />
        <circle cx="182" cy="100" r="8" fill="#cfd4da" />
        <path d="M182 86 V114 M168 100 H196" stroke="#8a9199" strokeWidth="3" />
      </g>
    </svg>
  )
}

export function RideScene({ moment, toName, fromName }: SceneProps) {
  return (
    <div className="m-scene m-ride">
      <div className="ride-sun" />
      <svg className="ride-hills" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden>
        <path d="M0 220 Q200 120 420 200 T820 170 T1200 190 V300 H0Z" fill="#c75b7a" opacity=".55" />
        <path d="M0 250 Q260 170 520 240 T1000 220 T1200 235 V300 H0Z" fill="#8e3b62" opacity=".8" />
      </svg>
      <div className="ride-road">
        <div className="ride-dashes" />
      </div>
      <div className="ride-car">
        <span className="puff" />
        <span className="puff" />
        <span className="puff" />
        <CarSvg />
      </div>
      <div className="ride-balloon">
        <div className="balloon-heart">{moment.imageUrl ? <img src={moment.imageUrl} alt="" /> : <span>💕</span>}</div>
        <div className="balloon-string" />
      </div>
      <div className="m-caption ride-caption">
        <h2 className="m-title script">{moment.text || "Life's a beautiful ride with you 🚗💕"}</h2>
        <p className="m-from">
          {fromName} &amp; {toName}
        </p>
      </div>
      <Particles kind="hearts" delay={3400} rate={6} duration={6000} />
    </div>
  )
}

// ───────────────────────────── 💍 Proposal ─────────────────────────────

const NO_LINES = [
  'No',
  'Are you sure? 🥺',
  'Think again 💭',
  'Pretty please? 🌹',
  "I'll wait forever…",
  'Okay, just say yes 😄',
]

function useTypewriter(text: string, startMs: number, speedMs = 70) {
  const instant = reduced()
  const [count, setCount] = useState(instant ? text.length : 0)
  useEffect(() => {
    if (instant) return
    let i = 0
    let timer: number
    const tick = () => {
      i += 1
      setCount(i)
      if (i < text.length) timer = window.setTimeout(tick, speedMs)
    }
    timer = window.setTimeout(tick, startMs)
    return () => window.clearTimeout(timer)
  }, [text, startMs, speedMs, instant])
  return text.slice(0, count)
}

export function ProposalScene({ moment, toName, fromName, isRecipient, onYes }: SceneProps) {
  const question = moment.text || 'Will you be mine forever? 💍'
  const typed = useTypewriter(question, 3200)
  const done = typed.length === question.length
  const [noTries, setNoTries] = useState(0)
  const [noPos, setNoPos] = useState<CSSProperties | undefined>(undefined)
  const [answered, setAnswered] = useState(false)
  const sceneRef = useRef<HTMLDivElement>(null)

  const stars = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: `${(i * 37.3) % 100}%`,
        top: `${(i * 53.7) % 70}%`,
        size: 1 + ((i * 7) % 3),
        delay: `${((i * 0.37) % 3).toFixed(2)}s`,
      })),
    [],
  )

  // the "No" button runs away
  function dodge() {
    const box = sceneRef.current?.getBoundingClientRect()
    if (!box) return
    setNoTries((n) => n + 1)
    // jump to the left or right side, never on top of the Yes button
    const side = Math.random() < 0.5 ? 6 + Math.random() * 22 : 64 + Math.random() * 22
    setNoPos({ position: 'fixed', left: `${side}%`, top: `${20 + Math.random() * 55}%` })
  }

  function yes() {
    setAnswered(true)
    onYes?.()
  }

  return (
    <div className="m-scene m-proposal" ref={sceneRef}>
      {stars.map((s, i) => (
        <span
          key={i}
          className="star"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
        />
      ))}
      <span className="shooting-star" />
      <Particles kind="sparkles" rate={5} duration={12000} />

      <ScenePhoto url={moment.imageUrl} frame="heart" className="proposal-photo" />

      <div className="ringbox">
        <div className="ringbox-lid" />
        <div className="ringbox-ring">
          <svg viewBox="0 0 80 80" aria-hidden>
            <defs>
              <linearGradient id="gold" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor="#fff1b8" />
                <stop offset=".5" stopColor="#f5c542" />
                <stop offset="1" stopColor="#b8860b" />
              </linearGradient>
            </defs>
            <ellipse cx="40" cy="52" rx="20" ry="16" fill="none" stroke="url(#gold)" strokeWidth="6" />
            <path d="M30 30 L40 18 L50 30 L40 40Z" fill="#dff6ff" stroke="#9ad8f0" strokeWidth="1.5" />
            <path d="M30 30 H50 M40 18 V40" stroke="#b9e8f8" strokeWidth="1" />
          </svg>
          <span className="glint" />
        </div>
        <div className="ringbox-base" />
      </div>

      <div className="m-caption proposal-caption">
        {!answered && (
          <>
            <p className="m-to">{toName},</p>
            <h2 className="m-title script typed" aria-label={question}>
              {typed}
              {!done && <span className="caret">|</span>}
            </h2>
          </>
        )}
        {done && !answered && isRecipient && (
          <div className="proposal-answers">
            <button type="button" className="yes-btn" onClick={yes}>
              Yes! 💍
            </button>
            <button
              type="button"
              className="no-btn"
              style={{ ...noPos, transform: `scale(${Math.max(0.45, 1 - noTries * 0.1)})` }}
              onMouseEnter={dodge}
              onTouchStart={(e) => {
                e.preventDefault()
                dodge()
              }}
              onClick={dodge}
            >
              {NO_LINES[Math.min(noTries, NO_LINES.length - 1)]}
            </button>
          </div>
        )}
        {done && !isRecipient && <p className="m-from">Waiting for {toName}'s answer… 🤞</p>}
        {answered && (
          <div className="yes-burst">
            <p className="m-title script">{isRecipient ? 'You said YES! 💍❤️' : 'They said YES! 💍❤️'}</p>
            <p className="m-from">
              {toName} &amp; {fromName}
            </p>
          </div>
        )}
      </div>
      {answered && (
        <Particles
          kind="confetti"
          burst={160}
          rate={30}
          duration={3500}
          colors={['#ff4d6d', '#ffd166', '#ffffff', '#ff8fa3', '#f5c542']}
        />
      )}
      {answered && <Particles kind="hearts" rate={22} duration={5000} />}
    </div>
  )
}

// ───────────────────────────── 🎉 Celebrate ─────────────────────────────

const BALLOON_COLORS = ['#ff4d6d', '#ffd166', '#4cc9f0', '#b388eb', '#06d6a0', '#ff9f1c', '#ff8fa3']

export function CelebrateScene({ moment, toName, fromName }: SceneProps) {
  const balloons = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        left: `${4 + ((i * 11.3) % 92)}%`,
        color: BALLOON_COLORS[i % BALLOON_COLORS.length],
        delay: `${(i * 0.35) % 2.4}s`,
        duration: `${7 + (i % 4)}s`,
        scale: 0.8 + ((i * 3) % 5) / 10,
      })),
    [],
  )
  return (
    <div className="m-scene m-celebrate">
      {balloons.map((b, i) => (
        <span
          key={i}
          className="balloon"
          style={{
            left: b.left,
            background: b.color,
            animationDelay: b.delay,
            animationDuration: b.duration,
            scale: String(b.scale),
          }}
        />
      ))}
      <Particles kind="confetti" burst={220} rate={26} duration={6000} delay={300} />
      <div className="m-caption celebrate-caption">
        {moment.imageUrl && <ScenePhoto url={moment.imageUrl} frame="polaroid" className="celebrate-photo" />}
        <h2 className="m-title celebrate-title">{moment.text || 'Happy Anniversary, my love! 🎉'}</h2>
        <p className="m-from">
          for {toName}, from {fromName}
        </p>
      </div>
    </div>
  )
}
