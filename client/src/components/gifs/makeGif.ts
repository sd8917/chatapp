/**
 * Builds animated GIFs in the browser: a camera clip (optionally as a back-and-forth "boomerang")
 * or a slideshow of photos, with an optional caption. Nothing leaves the device until it's sent.
 */
import { GIFEncoder, applyPalette, quantize } from 'gifenc'

export const GIF_SIZE = 320 // square, in pixels
export const FRAME_MS = 80 // 12.5 frames a second

export type CaptionStyle = 'classic' | 'sunny' | 'pink'

const CAPTION_COLORS: Record<CaptionStyle, { fill: string; stroke: string }> = {
  classic: { fill: '#ffffff', stroke: '#000000' },
  sunny: { fill: '#ffe14d', stroke: '#3a2a00' },
  pink: { fill: '#ff7eb6', stroke: '#4a0d2a' },
}

/** Draws `source` into a square canvas, cropping the middle (like object-fit: cover). */
export function coverSquare(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  { mirror = false, zoom = 1 } = {},
): void {
  const size = ctx.canvas.width
  const side = Math.min(sw, sh) / zoom
  const sx = (sw - side) / 2
  const sy = (sh - side) / 2
  ctx.save()
  if (mirror) {
    ctx.translate(size, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size)
  ctx.restore()
}

/** Splits a caption into at most two lines that fit the width. */
export function wrapCaption(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth || !line) line = next
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines
}

/** Meme-style caption along the bottom: bold letters with a dark outline. */
export function drawCaption(ctx: CanvasRenderingContext2D, text: string, style: CaptionStyle): void {
  if (!text.trim()) return
  const size = ctx.canvas.width
  const { fill, stroke } = CAPTION_COLORS[style]
  let fontSize = Math.round(size * 0.12)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.lineJoin = 'round'
  let lines: string[]
  // shrink long captions until they fit on two lines
  do {
    ctx.font = `900 ${fontSize}px Impact, 'Arial Black', system-ui, sans-serif`
    lines = wrapCaption(ctx, text.toUpperCase(), size * 0.92)
    fontSize -= 2
  } while (fontSize > 14 && lines.some((l) => ctx.measureText(l).width > size * 0.92))
  const lineHeight = fontSize * 1.08
  lines.forEach((l, i) => {
    const y = size - size * 0.05 - (lines.length - 1 - i) * lineHeight
    ctx.lineWidth = Math.max(3, fontSize * 0.16)
    ctx.strokeStyle = stroke
    ctx.strokeText(l, size / 2, y)
    ctx.fillStyle = fill
    ctx.fillText(l, size / 2, y)
  })
}

/** Plays the clip forwards and then backwards, without repeating the end frames. */
export const boomerang = <T>(frames: T[]): T[] =>
  frames.length < 3 ? frames : [...frames, ...frames.slice(1, -1).reverse()]

const nextTick = () => new Promise((r) => setTimeout(r, 0))

/**
 * Encodes frames (each a square canvas of GIF_SIZE) into an animated GIF.
 * The caption is drawn on top of every frame. Yields between frames so the page stays responsive.
 */
export async function encodeGif(
  frames: HTMLCanvasElement[],
  {
    caption = '',
    style = 'classic',
    delay = FRAME_MS,
    onProgress,
  }: { caption?: string; style?: CaptionStyle; delay?: number; onProgress?: (done: number) => void } = {},
): Promise<Blob> {
  const gif = GIFEncoder()
  const work = document.createElement('canvas')
  work.width = work.height = GIF_SIZE
  const ctx = work.getContext('2d', { willReadFrequently: true })!
  for (let i = 0; i < frames.length; i++) {
    ctx.clearRect(0, 0, GIF_SIZE, GIF_SIZE)
    ctx.drawImage(frames[i], 0, 0)
    drawCaption(ctx, caption, style)
    const { data } = ctx.getImageData(0, 0, GIF_SIZE, GIF_SIZE)
    const palette = quantize(data, 256)
    gif.writeFrame(applyPalette(data, palette), GIF_SIZE, GIF_SIZE, { palette, delay })
    onProgress?.((i + 1) / frames.length)
    await nextTick()
  }
  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}

/** Square canvas helper. */
export function squareCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = GIF_SIZE
  return c
}

/**
 * Slideshow frames from photos: each photo holds with a gentle zoom, then cross-fades into the next.
 */
export function slideshowFrames(
  images: HTMLImageElement[],
  { holdFrames = 8, fadeFrames = 4 } = {},
): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = []
  const drawPhoto = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, t: number) =>
    coverSquare(ctx, img, img.naturalWidth, img.naturalHeight, { zoom: 1 + 0.06 * t })
  images.forEach((img, i) => {
    for (let f = 0; f < holdFrames; f++) {
      const c = squareCanvas()
      drawPhoto(c.getContext('2d')!, img, f / (holdFrames + fadeFrames))
      frames.push(c)
    }
    const next = images[(i + 1) % images.length]
    if (images.length < 2) return
    for (let f = 1; f <= fadeFrames; f++) {
      const c = squareCanvas()
      const ctx = c.getContext('2d')!
      drawPhoto(ctx, img, (holdFrames + f) / (holdFrames + fadeFrames))
      ctx.globalAlpha = f / (fadeFrames + 1)
      drawPhoto(ctx, next, 0)
      ctx.globalAlpha = 1
      frames.push(c)
    }
  })
  return frames
}
