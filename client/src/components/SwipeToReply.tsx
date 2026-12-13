import { useRef, type PointerEvent, type ReactNode } from 'react'

/** How far (px) the bubble must be pulled before letting go starts a reply. */
const TRIGGER = 56
/** The bubble never moves further than this. */
const MAX_PULL = 84

type Gesture = {
  pointerId: number
  x: number
  y: number
  /** undecided until the finger has clearly moved sideways (swipe) or up/down (scroll) */
  mode: 'pending' | 'swipe' | 'scroll'
  armed: boolean
}

/**
 * Swipe a message to the right to reply, like WhatsApp and Telegram.
 * Only touch and pen pointers swipe; a mouse uses the hover reply button instead.
 * Vertical scrolling is left to the browser (`touch-action: pan-y`).
 */
export default function SwipeToReply({
  enabled,
  onReply,
  children,
}: {
  enabled: boolean
  onReply: () => void
  children: ReactNode
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const justSwiped = useRef(false)

  function paint(offset: number, animate: boolean) {
    const el = trackRef.current
    if (!el) return
    el.classList.toggle('settling', animate)
    el.style.setProperty('--pull', `${offset}px`)
    el.style.setProperty('--pull-progress', String(Math.min(offset / TRIGGER, 1)))
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!enabled || e.pointerType === 'mouse' || !e.isPrimary) return
    gesture.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, mode: 'pending', armed: false }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId || g.mode === 'scroll') return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (g.mode === 'pending') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        g.mode = 'scroll'
        return
      }
      if (dx > 10 && dx > Math.abs(dy) * 1.4) {
        g.mode = 'swipe'
        e.currentTarget.setPointerCapture(e.pointerId)
        trackRef.current?.classList.add('swiping')
      } else return
    }
    // past the trigger point the bubble resists, so it feels like a rubber band
    const raw = Math.max(0, dx - 10)
    const offset = raw <= TRIGGER ? raw : Math.min(MAX_PULL, TRIGGER + (raw - TRIGGER) * 0.35)
    const armed = raw >= TRIGGER
    if (armed && !g.armed) navigator.vibrate?.(12)
    g.armed = armed
    trackRef.current?.classList.toggle('armed', armed)
    paint(offset, false)
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (g.mode !== 'swipe') return
    trackRef.current?.classList.remove('swiping', 'armed')
    paint(0, true)
    // the tap that ends a swipe must not also open the message's actions
    justSwiped.current = true
    setTimeout(() => (justSwiped.current = false), 50)
    if (g.armed && e.type === 'pointerup') onReply()
  }

  return (
    <div
      ref={trackRef}
      className="swipe-track"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(e) => {
        if (justSwiped.current) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
    >
      <span className="swipe-hint" aria-hidden>
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path
            d="M10 6 4 12l6 6M4 12h10a6 6 0 0 1 6 6v1"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className="swipe-body">{children}</div>
    </div>
  )
}
