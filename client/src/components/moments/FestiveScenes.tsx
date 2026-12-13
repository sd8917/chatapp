import { useMemo, useState } from 'react'
import { newYearFor } from '../../festive/season'
import Fireworks from './Fireworks'
import Particles from './Particles'
import type { SceneProps } from './Scenes'

// ───────────────────────────── 🎄 Merry Christmas ─────────────────────────────

const LIGHT_COLORS = ['#ff4d4d', '#ffd166', '#4cc9f0', '#ff8fd1', '#7CFC9A', '#ffb347']

/** Lights spread along the garlands, in order from the top of the tree down. */
const LIGHTS: Array<[number, number]> = [
  [100, 92],
  [88, 108],
  [112, 110],
  [80, 132],
  [100, 138],
  [122, 136],
  [70, 162],
  [90, 170],
  [112, 172],
  [132, 166],
  [60, 196],
  [82, 206],
  [104, 210],
  [126, 206],
  [146, 198],
  [52, 232],
  [74, 244],
  [98, 250],
  [122, 248],
  [146, 240],
  [160, 230],
]

function TreeSvg() {
  return (
    <svg className="xmas-tree" viewBox="0 0 200 300" aria-hidden>
      <defs>
        <radialGradient id="star-glow">
          <stop offset="0" stopColor="#fff6b0" stopOpacity=".9" />
          <stop offset="1" stopColor="#ffd166" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="88" y="252" width="24" height="34" rx="3" fill="#6b3f22" />
      <g className="tree-layers">
        <path className="tl tl3" d="M100 150 L172 262 Q100 276 28 262Z" fill="#1d6b36" />
        <path className="tl tl2" d="M100 106 L156 208 Q100 222 44 208Z" fill="#23823f" />
        <path className="tl tl1" d="M100 62 L140 152 Q100 164 60 152Z" fill="#2c9a4b" />
      </g>
      <g className="garland" fill="none" stroke="#ffd166" strokeWidth="2.2" strokeLinecap="round" opacity=".85">
        <path d="M76 124 Q100 142 128 126" />
        <path d="M60 170 Q100 196 144 170" />
        <path d="M46 222 Q100 254 158 222" />
      </g>
      {LIGHTS.map(([x, y], i) => (
        <circle
          key={i}
          className="xmas-light"
          cx={x}
          cy={y}
          r="4.2"
          fill={LIGHT_COLORS[i % LIGHT_COLORS.length]}
          style={{ animationDelay: `${1.3 + i * 0.07}s, ${2.8 + (i % 5) * 0.31}s` }}
        />
      ))}
      <g className="xmas-star">
        <circle cx="100" cy="56" r="26" fill="url(#star-glow)" />
        <path
          d="M100 38 L105.5 51 L119 52 L108.5 61 L112 74 L100 67 L88 74 L91.5 61 L81 52 L94.5 51Z"
          fill="#ffd700"
          stroke="#fff3a6"
          strokeWidth="1.5"
        />
      </g>
    </svg>
  )
}

function SleighSvg() {
  // Santa's sleigh and two reindeer as a silhouette
  return (
    <svg className="sleigh" viewBox="0 0 260 70" aria-hidden>
      <g fill="#13254a">
        <path d="M8 40 q10-14 22-6 l6 -14 l4 3 l-5 12 q10 4 6 14 l18 0 l-2 4 l-46 0 q-6 0-9-5z" />
        <path d="M24 20 l-4 -12 M30 18 l2 -12 M22 12 l-6 -2 M31 9 l6 -3" stroke="#13254a" strokeWidth="2.5" />
        <path d="M70 42 q10-14 22-6 l6 -14 l4 3 l-5 12 q10 4 6 14 l18 0 l-2 4 l-46 0 q-6 0-9-5z" />
        <path d="M86 22 l-4 -12 M92 20 l2 -12" stroke="#13254a" strokeWidth="2.5" />
        <path d="M120 44 L150 40" stroke="#13254a" strokeWidth="1.5" />
        <path d="M150 30 h70 q14 0 18 -14 l6 2 q-4 26 -26 30 h-62 q-10 0-6-18z" />
        <circle cx="198" cy="18" r="9" />
        <path d="M190 14 l16 -12 l4 8z" />
        <path d="M146 54 q40 8 92 -2" stroke="#13254a" strokeWidth="3" fill="none" />
      </g>
    </svg>
  )
}

export function ChristmasScene({ moment, toName, fromName }: SceneProps) {
  return (
    <div className="m-scene m-christmas">
      <div className="xmas-moon" />
      <div className="sleigh-track">
        <SleighSvg />
      </div>
      <Particles kind="snow" rate={30} duration={60000} />
      <svg className="xmas-ground" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden>
        <path d="M0 90 Q300 40 600 80 T1200 70 V200 H0Z" fill="#dfe9f7" />
        <path d="M0 130 Q260 90 560 125 T1200 115 V200 H0Z" fill="#f4f8ff" />
      </svg>
      <div className="xmas-stage">
        <TreeSvg />
        <div className="gifts" aria-hidden>
          <span className="gift g1" />
          <span className="gift g2" />
          <span className="gift g3" />
        </div>
      </div>
      <div className="m-caption xmas-caption">
        <h2 className="m-title xmas-title">Merry Christmas{toName ? `, ${toName}` : ''}!</h2>
        {moment.text && <p className="xmas-text script">{moment.text}</p>}
        <p className="m-from">with love, {fromName}</p>
      </div>
    </div>
  )
}

// ───────────────────────────── 🎆 Happy New Year ─────────────────────────────

const BUILDINGS: Array<[number, number, number]> = [
  // [x, width, height] in a 1200×260 skyline
  [0, 70, 120],
  [70, 50, 170],
  [120, 90, 110],
  [210, 60, 200],
  [270, 80, 140],
  [350, 45, 230],
  [395, 100, 150],
  [495, 70, 190],
  [565, 55, 120],
  [620, 90, 215],
  [710, 60, 160],
  [770, 80, 120],
  [850, 50, 245],
  [900, 95, 150],
  [995, 60, 185],
  [1055, 80, 130],
  [1135, 65, 170],
]

function Skyline() {
  const windows = useMemo(() => {
    const out: Array<{ x: number; y: number; d: number }> = []
    BUILDINGS.forEach(([x, bw, bh], b) => {
      for (let yy = 260 - bh + 14; yy < 250; yy += 18) {
        for (let xx = x + 10; xx < x + bw - 10; xx += 16) {
          if ((xx * 7 + yy * 13 + b) % 5 < 2) out.push({ x: xx, y: yy, d: ((xx + yy) % 23) / 10 })
        }
      }
    })
    return out
  }, [])
  return (
    <svg className="ny-skyline" viewBox="0 0 1200 260" preserveAspectRatio="none" aria-hidden>
      {BUILDINGS.map(([x, bw, bh], i) => (
        <rect key={i} x={x} y={260 - bh} width={bw} height={bh} fill={i % 2 ? '#0b1024' : '#0e142c'} />
      ))}
      {windows.map((w, i) => (
        <rect
          key={i}
          className="ny-window"
          x={w.x}
          y={w.y}
          width="7"
          height="9"
          fill="#ffd98a"
          style={{ animationDelay: `${w.d}s` }}
        />
      ))}
    </svg>
  )
}

export function NewYearScene({ moment, toName, fromName }: SceneProps) {
  // Read the clock once when the scene appears. Just after the live midnight countdown the year has
  // already turned, so look a few minutes back to name the year that just began.
  const [year] = useState(() => newYearFor(moment.live ? new Date(Date.now() - 5 * 60 * 1000) : new Date()))
  const live = !!moment.live // straight after the live countdown: skip the built-in 3-2-1
  return (
    <div className={`m-scene m-newyear ${live ? 'live' : ''}`}>
      <Particles kind="sparkles" rate={4} duration={60000} />
      <Fireworks delay={live ? 0 : 2700} duration={16000} rate={live ? 2.4 : 1.7} />
      <Skyline />
      {!live && (
        <div className="ny-countdown" aria-hidden>
          <span className="ny-count c3">3</span>
          <span className="ny-count c2">2</span>
          <span className="ny-count c1">1</span>
        </div>
      )}
      <div className="m-caption ny-caption">
        <p className="ny-happy">Happy New Year</p>
        <h2 className="ny-year">{year}</h2>
        {moment.text && <p className="ny-text script">{moment.text}</p>}
        <p className="m-from ny-from">
          {toName ? `for ${toName}, ` : ''}from {fromName}
        </p>
      </div>
      <Particles
        kind="confetti"
        burst={160}
        rate={12}
        duration={4000}
        delay={live ? 0 : 2700}
        colors={['#ffd700', '#fff1b8', '#ffffff', '#f5c542', '#ff8fa3']}
      />
    </div>
  )
}
