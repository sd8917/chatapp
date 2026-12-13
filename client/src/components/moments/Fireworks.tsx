import { useEffect, useRef } from 'react'

/**
 * Canvas fireworks: rockets climb with a spark trail and burst into glowing, falling stars.
 * Draws nothing when the user prefers reduced motion.
 */
interface Props {
  /** ms before the first rocket */
  delay?: number
  /** ms during which new rockets keep launching */
  duration?: number
  /** rockets launched per second */
  rate?: number
}

interface Rocket {
  x: number
  y: number
  vx: number
  vy: number
  targetY: number
  hue: number
}
interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  hue: number
  size: number
  glitter: boolean
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Fireworks({ delay = 0, duration = 8000, rate = 1.6 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || reducedMotion()) return
    const ctx = canvas.getContext('2d')!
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
    const rockets: Rocket[] = []
    const sparks: Spark[] = []
    const HUES = [0, 30, 45, 120, 190, 210, 280, 320]

    const launch = () => {
      const x = rand(w * 0.12, w * 0.88)
      rockets.push({
        x,
        y: h + 10,
        vx: rand(-1, 1),
        vy: -rand(h * 0.016, h * 0.021) - 6,
        targetY: rand(h * 0.12, h * 0.45),
        hue: HUES[Math.floor(Math.random() * HUES.length)],
      })
    }

    const burst = (r: Rocket) => {
      const count = Math.round(rand(70, 110))
      const speed = rand(3.2, 5.4)
      const ring = Math.random() < 0.3
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rand(-0.05, 0.05)
        const s = ring ? speed : speed * Math.sqrt(Math.random())
        sparks.push({
          x: r.x,
          y: r.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 0,
          maxLife: rand(55, 85),
          hue: r.hue + rand(-15, 15),
          size: rand(1.4, 2.6),
          glitter: Math.random() < 0.35,
        })
      }
    }

    let raf = 0
    let start = 0
    let last = 0
    let carry = 0
    const frame = (now: number) => {
      if (!start) start = now
      const elapsed = now - start - delay
      const dt = last ? Math.min((now - last) / 16.7, 3) : 1
      last = now

      if (elapsed >= 0 && elapsed < duration) {
        if (elapsed < 50 && rockets.length === 0 && sparks.length === 0) launch()
        carry += (rate * dt) / 60
        while (carry >= 1) {
          launch()
          carry -= 1
        }
      }

      // fade the previous frame (keeps glowing trails, lets the CSS sky show through)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,0.22)'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]
        r.x += r.vx * dt
        r.y += r.vy * dt
        r.vy += 0.12 * dt
        ctx.fillStyle = `hsl(${r.hue} 100% 75%)`
        ctx.beginPath()
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2)
        ctx.fill()
        if (r.y <= r.targetY || r.vy >= -1) {
          burst(r)
          rockets.splice(i, 1)
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        s.life += dt
        s.vx *= 0.975
        s.vy = s.vy * 0.975 + 0.06 * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        const t = s.life / s.maxLife
        if (t >= 1) {
          sparks.splice(i, 1)
          continue
        }
        const alpha = (1 - t) * (s.glitter ? 0.5 + 0.5 * Math.sin(s.life * 1.3) : 1)
        ctx.fillStyle = `hsl(${s.hue} 100% ${60 + 25 * (1 - t)}% / ${alpha})`
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size * (1 - t * 0.5), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'source-over'

      if (elapsed < duration || rockets.length || sparks.length) raf = requestAnimationFrame(frame)
      else ctx.clearRect(0, 0, w, h)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [delay, duration, rate])

  return <canvas ref={ref} className="m-particles" aria-hidden />
}
