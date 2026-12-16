import { useEffect, useRef, useState } from 'react'
import {
  FRAME_MS,
  GIF_SIZE,
  boomerang,
  coverSquare,
  drawCaption,
  encodeGif,
  slideshowFrames,
  squareCanvas,
  type CaptionStyle,
} from './makeGif'

const RECORD_MS = 2000
const MAX_PHOTOS = 8
const STYLES: { id: CaptionStyle; label: string; swatch: string }[] = [
  { id: 'classic', label: 'White', swatch: '#ffffff' },
  { id: 'sunny', label: 'Yellow', swatch: '#ffe14d' },
  { id: 'pink', label: 'Pink', swatch: '#ff7eb6' },
]

type Source = 'camera' | 'photos'

/** Make a GIF from a 2-second camera clip or from a few photos, add a caption, then send it. */
export default function GifMaker({ onSend }: { onSend: (file: File) => void }) {
  const [source, setSource] = useState<Source>('camera')
  const [frames, setFrames] = useState<HTMLCanvasElement[] | null>(null)
  const [loop, setLoop] = useState(true) // boomerang for camera clips
  const [caption, setCaption] = useState('')
  const [style, setStyle] = useState<CaptionStyle>('classic')
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  // camera
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [recording, setRecording] = useState<number | null>(null) // 0–1 while recording

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])
  useEffect(() => () => void (result && URL.revokeObjectURL(result.url)), [result])

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }

  async function startCamera() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOn(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      })
    } catch {
      setError("Couldn't open the camera. Check that this site is allowed to use it.")
    }
  }

  async function record() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const captured: HTMLCanvasElement[] = []
    const count = Math.round(RECORD_MS / FRAME_MS)
    setRecording(0)
    for (let i = 0; i < count; i++) {
      const c = squareCanvas()
      coverSquare(c.getContext('2d')!, video, video.videoWidth, video.videoHeight, { mirror: true })
      captured.push(c)
      setRecording((i + 1) / count)
      await new Promise((r) => setTimeout(r, FRAME_MS))
    }
    setRecording(null)
    stopCamera()
    setFrames(captured)
  }

  async function pickPhotos(files: FileList | null) {
    const list = Array.from(files ?? [])
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, MAX_PHOTOS)
    if (list.length === 0) return
    setError(null)
    try {
      const images = await Promise.all(
        list.map(
          (f) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image()
              const url = URL.createObjectURL(f)
              img.onload = () => {
                URL.revokeObjectURL(url)
                resolve(img)
              }
              img.onerror = () => reject(new Error('bad image'))
              img.src = url
            }),
        ),
      )
      // one photo: still make it move with a slow zoom
      setFrames(slideshowFrames(images, images.length === 1 ? { holdFrames: 18, fadeFrames: 0 } : {}))
    } catch {
      setError("One of those photos couldn't be opened.")
    }
  }

  async function create() {
    if (!frames) return
    setError(null)
    setProgress(0)
    try {
      const sequence = source === 'camera' && loop ? boomerang(frames) : frames
      const blob = await encodeGif(sequence, { caption, style, onProgress: setProgress })
      setResult({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setError("Couldn't make the GIF. Try again.")
    } finally {
      setProgress(null)
    }
  }

  function startOver() {
    setResult(null)
    setFrames(null)
  }

  // live preview: the clip loops with the caption drawn on, exactly as the GIF will look
  const previewRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = previewRef.current
    if (!c || !frames) return
    const ctx = c.getContext('2d')!
    let i = 0
    const sequence = source === 'camera' && loop ? boomerang(frames) : frames
    const id = setInterval(() => {
      ctx.drawImage(sequence[i % sequence.length], 0, 0)
      drawCaption(ctx, caption, style)
      i++
    }, FRAME_MS)
    return () => clearInterval(id)
  }, [frames, loop, source, caption, style])

  if (result) {
    return (
      <div className="gif-maker">
        <img className="gif-result" src={result.url} alt="Your GIF" />
        <p className="gif-maker-hint">{(result.blob.size / 1024 / 1024).toFixed(1)} MB</p>
        <div className="gif-maker-actions">
          <button type="button" className="btn" onClick={() => setResult(null)}>
            Edit
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => onSend(new File([result.blob], 'made-with-chat.gif', { type: 'image/gif' }))}
          >
            Send GIF
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="gif-maker">
      {!frames && (
        <div className="segmented" role="tablist" aria-label="Make a GIF from">
          {(['camera', 'photos'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={source === s}
              className={source === s ? 'active' : ''}
              onClick={() => {
                if (s !== 'camera') stopCamera()
                setSource(s)
              }}
            >
              {s === 'camera' ? '📷 Camera' : '🖼️ Photos'}
            </button>
          ))}
        </div>
      )}

      {!frames && source === 'camera' && (
        <div className="gif-stage">
          {cameraOn ? (
            <>
              <video ref={videoRef} className="gif-camera" muted playsInline />
              {recording != null && (
                <span className="gif-rec" style={{ '--p': recording } as React.CSSProperties}>
                  ● Recording
                </span>
              )}
            </>
          ) : (
            <button type="button" className="gif-stage-empty" onClick={startCamera}>
              <span className="gif-stage-icon">📷</span>
              Turn on the camera
              <small>Records 2 seconds</small>
            </button>
          )}
        </div>
      )}
      {!frames && source === 'camera' && cameraOn && (
        <div className="gif-maker-actions">
          <button type="button" className="btn" onClick={stopCamera}>
            Turn off
          </button>
          <button type="button" className="btn primary" onClick={record} disabled={recording != null}>
            {recording != null ? 'Recording…' : '● Record'}
          </button>
        </div>
      )}

      {!frames && source === 'photos' && (
        <label className="gif-stage gif-stage-empty">
          <span className="gif-stage-icon">🖼️</span>
          Choose up to {MAX_PHOTOS} photos
          <small>They play one after another</small>
          <input type="file" accept="image/*" multiple hidden onChange={(e) => pickPhotos(e.target.files)} />
        </label>
      )}

      {frames && (
        <>
          <div className="gif-stage">
            <canvas ref={previewRef} width={GIF_SIZE} height={GIF_SIZE} className="gif-preview" />
          </div>
          <input
            className="gif-caption-input"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={60}
            placeholder="Add a caption (optional)"
            aria-label="Caption"
          />
          <div className="gif-options">
            <span className="gif-swatches" role="radiogroup" aria-label="Caption colour">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={style === s.id}
                  aria-label={s.label}
                  className={`swatch ${style === s.id ? 'active' : ''}`}
                  style={{ background: s.swatch }}
                  onClick={() => setStyle(s.id)}
                />
              ))}
            </span>
            {source === 'camera' && (
              <label className="gif-loop">
                <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
                Boomerang
              </label>
            )}
          </div>
          <div className="gif-maker-actions">
            <button type="button" className="btn" onClick={startOver} disabled={progress != null}>
              Start over
            </button>
            <button type="button" className="btn primary" onClick={create} disabled={progress != null}>
              {progress != null ? `Making… ${Math.round(progress * 100)}%` : 'Make GIF'}
            </button>
          </div>
        </>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  )
}
