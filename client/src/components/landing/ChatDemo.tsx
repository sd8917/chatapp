import { useEffect, useState } from 'react'

/**
 * A scripted conversation that plays in the landing-page hero: typing, a photo upload,
 * read receipts, then an incoming video call. Loops after a pause.
 * With "reduce motion" turned on it shows the finished conversation without animating.
 */

type Step =
  | { kind: 'typing' }
  | { kind: 'theirs'; text: string }
  | { kind: 'mine'; text: string }
  | { kind: 'photo' }
  | { kind: 'seen' }
  | { kind: 'call' }

/** `wait` = pause before the step appears */
const SCRIPT: Array<{ step: Step; wait: number }> = [
  { step: { kind: 'typing' }, wait: 900 },
  { step: { kind: 'theirs', text: 'Landed in Goa! 🌴' }, wait: 1300 },
  { step: { kind: 'mine', text: 'No way. Show me!' }, wait: 1200 },
  { step: { kind: 'typing' }, wait: 900 },
  { step: { kind: 'photo' }, wait: 2300 },
  { step: { kind: 'theirs', text: 'The water is unreal' }, wait: 1100 },
  { step: { kind: 'seen' }, wait: 900 },
  { step: { kind: 'mine', text: 'Call me in 5?' }, wait: 1700 },
  { step: { kind: 'call' }, wait: 1600 },
]

const END_PAUSE_MS = 4800

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function BeachPhoto() {
  return (
    <svg viewBox="0 0 240 160" role="img" aria-label="Photo of a beach at sunset">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb37a" />
          <stop offset="1" stopColor="#ffd9a8" />
        </linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2aa7a1" />
          <stop offset="1" stopColor="#1f6f8b" />
        </linearGradient>
      </defs>
      <rect width="240" height="160" fill="url(#sky)" />
      <circle cx="165" cy="78" r="22" fill="#fff4d6" />
      <rect y="86" width="240" height="74" fill="url(#sea)" />
      <path d="M0 102 Q30 96 60 102 T120 102 T180 102 T240 102" stroke="#bfeee9" strokeWidth="2" fill="none" opacity=".7" />
      <path d="M0 120 Q30 114 60 120 T120 120 T180 120 T240 120" stroke="#bfeee9" strokeWidth="2" fill="none" opacity=".45" />
      <path d="M0 160 L0 138 Q60 126 130 140 T240 136 L240 160 Z" fill="#f2d3a0" />
      <path d="M38 140 Q44 100 36 70" stroke="#5a3d2b" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M36 70 q-22 -2 -30 10 M36 70 q-14 -16 -30 -12 M36 70 q10 -18 28 -14 M36 70 q22 2 26 16" stroke="#2f7a4a" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export default function ChatDemo() {
  const reduce = prefersReducedMotion()
  const [count, setCount] = useState(reduce ? SCRIPT.length : 0)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (reduce) return
    const isLast = count >= SCRIPT.length
    const wait = isLast ? END_PAUSE_MS : SCRIPT[count].wait
    const t = setTimeout(() => setCount((c) => (isLast ? 0 : c + 1)), wait)
    return () => clearTimeout(t)
  }, [count, reduce])

  // the photo shows an upload overlay for the first part of its step
  const photoJustArrived = !reduce && count > 0 && SCRIPT[count - 1]?.step.kind === 'photo'
  useEffect(() => {
    if (!photoJustArrived) return
    const start = setTimeout(() => setUploading(true), 0)
    const done = setTimeout(() => setUploading(false), 1300)
    return () => {
      clearTimeout(start)
      clearTimeout(done)
    }
  }, [photoJustArrived])

  const shown = SCRIPT.slice(0, count).map((s) => s.step)
  const last = shown.at(-1)
  const isTyping = last?.kind === 'typing'
  // messages sent before the 'seen' step get blue ticks; later ones stay grey
  const seenAt = shown.findIndex((s) => s.kind === 'seen')
  const calling = last?.kind === 'call'

  // Messages to render (typing/seen/call are states, not bubbles)
  const bubbles = shown
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.kind === 'theirs' || s.kind === 'mine' || s.kind === 'photo')

  return (
    <div className="demo" aria-label="Example conversation in the app" role="img">
      <div className="demo-head">
        <span className="demo-avatar">A</span>
        <div>
          <div className="demo-name">Asha</div>
          <div className="demo-status">{isTyping ? 'typing…' : 'online'}</div>
        </div>
        <span className="demo-call-icon" aria-hidden>
          <svg viewBox="0 0 24 24" width="20" height="20">
            <rect x="2" y="6" width="13" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M15 10.5 21 7v10l-6-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </span>
      </div>

      <div className="demo-body" aria-hidden>
        <div className="demo-day">Today</div>
        {bubbles.map(({ s, i }) => {
          if (s.kind === 'photo')
            return (
              <div key={i} className="demo-row theirs">
                <div className="demo-bubble photo">
                  <BeachPhoto />
                  {uploading && i === count - 1 && <span className="demo-uploading">Uploading…</span>}
                </div>
              </div>
            )
          const mine = s.kind === 'mine'
          return (
            <div key={i} className={`demo-row ${mine ? 'mine' : 'theirs'}`}>
              <div className="demo-bubble">
                {'text' in s && s.text}
                {mine && (
                  <span className={`demo-ticks ${seenAt > i ? 'seen' : ''}`}>{seenAt > i ? '✓✓' : '✓'}</span>
                )}
              </div>
            </div>
          )
        })}
        {isTyping && (
          <div className="demo-row theirs">
            <div className="demo-bubble demo-typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      <div className="demo-composer" aria-hidden>
        <span className="demo-input">Type a message</span>
        <span className="demo-send">➤</span>
      </div>

      {calling && (
        <div className="demo-ringing" aria-hidden>
          <span className="demo-ring-avatar">A</span>
          <div className="demo-ring-text">
            <strong>Asha</strong> is calling…
          </div>
          <span className="demo-ring-btn decline">✕</span>
          <span className="demo-ring-btn accept">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="2" y="6" width="13" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2.2" />
              <path d="M15 10.5 21 7v10l-6-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      )}
    </div>
  )
}
