import { useEffect, useRef } from 'react'

/**
 * Lightweight canvas particle effects used by the special moments:
 *  - petals:   rose petals drifting down and swaying
 *  - confetti: colourful paper bursting out and fluttering down
 *  - hearts:   little hearts floating up
 *  - sparkles: twinkling stars
 *  - snow:     soft snowflakes drifting down
 * Draws nothing when the user prefers reduced motion.
 */
export type ParticleKind = 'petals' | 'confetti' | 'hearts' | 'sparkles' | 'snow'

interface Props {
  kind: ParticleKind
  /** ms before the effect starts */
  delay?: number
  /** ms during which new particles keep appearing */
  duration?: number
  /** particles created per second while running */
  rate?: number
  /** particles created all at once at the start (confetti burst) */
  burst?: number
  colors?: string[]
}

interface P {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vr: number
  life: number
  maxLife: number
  color: string
  phase: number
}

const DEFAULT_COLORS: Record<ParticleKind, string[]> = {
  petals: ['#c8102e', '#e0284f', '#b00d2a', '#f0456a', '#d61c42'],
  confetti: ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388eb', '#ff9f1c'],
  hearts: ['#ff4d6d', '#ff8fa3', '#ffb3c1', '#e63950'],
  sparkles: ['#fff6d5', '#ffffff', '#ffe08a'],
  snow: ['#ffffff', '#f3f8ff', '#e6f0ff'],
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function heartPath(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath()
  ctx.moveTo(0, s * 0.3)
  ctx.bezierCurveTo(-s * 0.05, s * 0.25, -s * 0.5, s * 0.05, -s * 0.5, -s * 0.2)
  ctx.bezierCurveTo(-s * 0.5, -s * 0.5, -s * 0.1, -s * 0.55, 0, -s * 0.25)
  ctx.bezierCurveTo(s * 0.1, -s * 0.55, s * 0.5, -s * 0.5, s * 0.5, -s * 0.2)
  ctx.bezierCurveTo(s * 0.5, s * 0.05, s * 0.05, s * 0.25, 0, s * 0.3)
  ctx.closePath()
}

export default function Particles({ kind, delay = 0, duration = 4000, rate = 18, burst = 0, colors }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || reducedMotion()) return
    const ctx = canvas.getContext('2d')!
    const palette = colors ?? DEFAULT_COLORS[kind]
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const rand = (a: number, b: number) => a + Math.random() * (b - a)
    const pick = () => palette[Math.floor(Math.random() * palette.length)]
    const particles: P[] = []

    const spawn = (fromBurst = false): P => {
      switch (kind) {
        case 'petals':
          return {
            x: rand(0, w),
            y: -20,
            vx: rand(-0.3, 0.3),
            vy: rand(0.6, 1.4),
            size: rand(9, 16),
            rot: rand(0, 6.3),
            vr: rand(-0.04, 0.04),
            life: 0,
            maxLife: 900,
            color: pick(),
            phase: rand(0, 6.3),
          }
        case 'confetti':
          return fromBurst
            ? {
                x: w / 2 + rand(-40, 40),
                y: h * 0.45,
                vx: rand(-9, 9),
                vy: rand(-13, -4),
                size: rand(6, 11),
                rot: rand(0, 6.3),
                vr: rand(-0.25, 0.25),
                life: 0,
                maxLife: 420,
                color: pick(),
                phase: rand(0, 6.3),
              }
            : {
                x: rand(0, w),
                y: -12,
                vx: rand(-1, 1),
                vy: rand(1.5, 3),
                size: rand(6, 10),
                rot: rand(0, 6.3),
                vr: rand(-0.2, 0.2),
                life: 0,
                maxLife: 600,
                color: pick(),
                phase: rand(0, 6.3),
              }
        case 'hearts':
          return {
            x: rand(0, w),
            y: h + 20,
            vx: rand(-0.3, 0.3),
            vy: rand(-1.8, -0.8),
            size: rand(10, 22),
            rot: rand(-0.3, 0.3),
            vr: 0,
            life: 0,
            maxLife: 700,
            color: pick(),
            phase: rand(0, 6.3),
          }
        case 'snow':
          return {
            x: rand(-20, w + 20),
            y: -10,
            vx: rand(-0.2, 0.2),
            vy: rand(0.4, 1.3),
            size: rand(1.2, 3.6),
            rot: 0,
            vr: 0,
            life: 0,
            maxLife: 2400,
            color: pick(),
            phase: rand(0, 6.3),
          }
        case 'sparkles':
          return {
            x: rand(0, w),
            y: rand(0, h),
            vx: 0,
            vy: 0,
            size: rand(2, 5),
            rot: 0,
            vr: 0,
            life: 0,
            maxLife: rand(60, 140),
            color: pick(),
            phase: 0,
          }
      }
    }

    let raf = 0
    let start = 0
    let carry = 0
    let last = 0
    let burstDone = false

    const frame = (now: number) => {
      if (!start) start = now
      const elapsed = now - start - delay
      const dt = last ? Math.min((now - last) / 16.7, 3) : 1
      last = now

      if (elapsed >= 0) {
        if (!burstDone && burst) {
          for (let i = 0; i < burst; i++) particles.push(spawn(true))
          burstDone = true
        }
        if (elapsed < duration) {
          carry += (rate * dt) / 60
          while (carry >= 1) {
            particles.push(spawn())
            carry -= 1
          }
        }
      }

      ctx.clearRect(0, 0, w, h)
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.life += dt
        p.phase += 0.03 * dt
        if (kind === 'confetti') {
          p.vy += 0.25 * dt
          p.vx *= 0.985
          p.vy = Math.min(p.vy, 4.5)
          p.x += (p.vx + Math.sin(p.phase) * 0.8) * dt
        } else {
          const sway = kind === 'petals' ? 0.9 : kind === 'snow' ? 0.35 + p.size * 0.08 : 0.4
          p.x += (p.vx + Math.sin(p.phase) * sway) * dt
        }
        p.y += p.vy * dt
        p.rot += p.vr * dt
        const out = p.y > h + 40 || p.y < -60 || p.life > p.maxLife
        if (out) {
          particles.splice(i, 1)
          continue
        }

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (kind === 'petals') {
          ctx.globalAlpha = 0.92
          ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.phase)))
          ctx.beginPath()
          ctx.moveTo(0, -p.size)
          ctx.bezierCurveTo(p.size * 0.9, -p.size * 0.6, p.size * 0.7, p.size * 0.8, 0, p.size)
          ctx.bezierCurveTo(-p.size * 0.7, p.size * 0.8, -p.size * 0.9, -p.size * 0.6, 0, -p.size)
          ctx.fill()
        } else if (kind === 'snow') {
          ctx.globalAlpha = 0.55 + p.size * 0.12
          ctx.beginPath()
          ctx.arc(0, 0, p.size, 0, Math.PI * 2)
          ctx.fill()
        } else if (kind === 'confetti') {
          ctx.scale(1, Math.cos(p.phase * 3))
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        } else if (kind === 'hearts') {
          ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife) * 0.9
          heartPath(ctx, p.size)
          ctx.fill()
        } else {
          const t = p.life / p.maxLife
          ctx.globalAlpha = Math.sin(t * Math.PI)
          ctx.beginPath()
          for (let k = 0; k < 4; k++) {
            ctx.rotate(Math.PI / 2)
            ctx.moveTo(0, 0)
            ctx.quadraticCurveTo(p.size * 0.25, p.size * 0.25, 0, p.size * 2.2)
            ctx.quadraticCurveTo(-p.size * 0.25, p.size * 0.25, 0, 0)
          }
          ctx.fill()
        }
        ctx.restore()
      }

      if (elapsed < duration || particles.length) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [kind, delay, duration, rate, burst, colors])

  return <canvas ref={ref} className="m-particles" aria-hidden />
}
