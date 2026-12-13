import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Modal from '../Modal'
import { api, displayName, prepareImage } from '../../api'
import { sendMoment } from '../../store/chatThunks'
import { selectConversationById } from '../../store/selectors'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import type { MomentKind } from '../../types'
import { AI_MOMENT, MOMENTS, momentInfo } from './catalog'
import CustomScene from './CustomScene'
import './moments.css'

const ACCEPT = 'image/jpeg,image/png,image/webp'

const AI_IDEAS = [
  'Hot-air balloons over Udaipur at sunset, our photo in the biggest balloon, fireworks spelling "Marry me"',
  'A paper boat sailing across a moonlit lake, lanterns rising one by one into the stars',
  'Cherry blossoms falling in Tokyo, a train passing, our photo appearing in the train window',
  'A rocket launching to the moon, planting a flag with a heart on it',
]

/** Choose a special moment, write a message, optionally add a photo, and send. */
export default function MomentPicker({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const dispatch = useAppDispatch()
  const conversation = useAppSelector((s) => selectConversationById(s, conversationId))
  const [kind, setKind] = useState<MomentKind>('rose')
  const [text, setText] = useState(momentInfo('rose').defaultText)
  const [edited, setEdited] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)

  // AI custom moments (only for allow-listed accounts)
  const [aiEnabled, setAiEnabled] = useState(false)
  const [idea, setIdea] = useState('')
  const [generating, setGenerating] = useState(false)
  const [sceneHtml, setSceneHtml] = useState<string | null>(null)
  const [previewRun, setPreviewRun] = useState(0)

  useEffect(() => {
    api<{ aiMoments: boolean }>('/ai/status')
      .then((r) => setAiEnabled(r.aiMoments))
      .catch(() => setAiEnabled(false))
  }, [])

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  // The AI preview runs in a locked-down frame that can't read blob: links, so give it an embedded copy
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!photo) return
    let cancelled = false
    prepareImage(photo, 1200)
      .then(
        ({ blob }) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(blob)
          }),
      )
      .then((url) => !cancelled && setPhotoDataUrl(url))
      .catch(() => !cancelled && setPhotoDataUrl(null))
    return () => {
      cancelled = true
    }
  }, [photo])

  const options = useMemo(() => (aiEnabled ? [AI_MOMENT, ...MOMENTS] : MOMENTS), [aiEnabled])
  const isAi = kind === 'custom'

  function choose(k: MomentKind) {
    setKind(k)
    setError('')
    if (!edited) setText(momentInfo(k).defaultText) // keep the user's own words if they typed some
  }

  function pickPhoto(file: File | undefined) {
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP photo')
      return
    }
    setError('')
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
  }

  async function generate() {
    setGenerating(true)
    setError('')
    try {
      const { html } = await api<{ html: string }>('/ai/moment-scene', {
        method: 'POST',
        body: {
          idea: idea.trim(),
          message: text.trim(),
          toName: displayName(conversation?.other),
          withPhoto: !!photo,
        },
      })
      setSceneHtml(html)
      setPreviewRun((r) => r + 1)
      // bring the preview into view (it sits below the form)
      window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGenerating(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (isAi && !sceneHtml) return
    setBusy(true)
    setError('')
    try {
      await dispatch(
        sendMoment({
          conversationId,
          kind,
          text: text.trim(),
          photo,
          html: isAi ? (sceneHtml ?? undefined) : undefined,
        }),
      ).unwrap()
      onClose()
    } catch (err) {
      setError((err as Error).message || "Couldn't send the moment. Please try again.")
      setBusy(false)
    }
  }

  const info = momentInfo(kind)

  return (
    <Modal title="Send a special moment" onClose={onClose} wide>
      <form onSubmit={submit} className="moment-picker">
        <div className="moment-options" role="radiogroup" aria-label="Moment">
          {options.map((m) => (
            <label
              key={m.kind}
              className={`moment-option ${kind === m.kind ? 'active' : ''}`}
              style={{ background: m.gradient }}
            >
              <input type="radio" name="moment" checked={kind === m.kind} onChange={() => choose(m.kind)} />
              <span className="moment-option-icon">{m.icon}</span>
              <span className="moment-option-title">
                {m.title}
                {m.kind === 'custom' && <span className="ai-badge">Gemini</span>}
              </span>
              <span className="moment-option-desc">{m.description}</span>
            </label>
          ))}
        </div>

        {isAi && (
          <div className="ai-box">
            <label className="field" style={{ margin: 0 }}>
              <span>Describe the scene you imagine</span>
              <textarea
                value={idea}
                maxLength={600}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="e.g. Lanterns rising over the Ganga at night, our photo inside a glowing lantern…"
              />
            </label>
            <div className="ai-ideas" aria-label="Ideas">
              {AI_IDEAS.map((i) => (
                <button key={i} type="button" onClick={() => setIdea(i)}>
                  {i.split(',')[0]}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="field">
          <span>Your message</span>
          <input
            value={text}
            maxLength={200}
            onChange={(e) => {
              setText(e.target.value)
              setEdited(true)
            }}
          />
        </label>

        <div className="moment-photo-row">
          {preview ? (
            <>
              <img src={preview} alt="" className="moment-photo-thumb" />
              <div className="muted small">
                {isAi
                  ? 'Gemini will build the scene around this photo.'
                  : 'This photo will be animated into the moment.'}
              </div>
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPhoto(null)
                  setPreview(null)
                  setPhotoDataUrl(null)
                }}
              >
                Remove
              </button>
            </>
          ) : (
            <button type="button" className="btn ghost small" onClick={() => fileRef.current?.click()}>
              📷 Add a photo (optional)
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={(e) => {
              pickPhoto(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>

        {isAi && (generating || sceneHtml) && (
          <div className="ai-preview" ref={previewRef} aria-live="polite">
            {generating ? (
              <div className="ai-generating">
                <div>
                  <div className="wand">🪄</div>
                  <strong>Gemini is creating your animation…</strong>
                  <div className="small">This usually takes 20–60 seconds.</div>
                </div>
              </div>
            ) : (
              <CustomScene
                key={previewRun}
                moment={{ kind: 'custom', text, imageUrl: photo ? photoDataUrl : null, html: sceneHtml ?? '' }}
              />
            )}
          </div>
        )}
        {isAi && sceneHtml && !generating && (
          <div className="ai-actions">
            <button type="button" className="btn ghost small" onClick={() => setPreviewRun((r) => r + 1)}>
              ↻ Replay preview
            </button>
            <button type="button" className="btn ghost small" onClick={generate}>
              🪄 Try another version
            </button>
          </div>
        )}

        {error && <p className="error">{error}</p>}

        {isAi && !sceneHtml ? (
          <button
            type="button"
            className="btn primary block"
            disabled={generating || idea.trim().length < 5}
            onClick={generate}
          >
            {generating ? 'Creating…' : '🪄 Create with Gemini'}
          </button>
        ) : (
          <button className="btn primary block" disabled={busy || generating}>
            {busy ? 'Sending…' : `Send ${info.icon} ${info.title}`}
          </button>
        )}
        <p className="muted small moment-note">
          It plays full-screen for both of you, and either of you can replay it from the chat.
        </p>
      </form>
    </Modal>
  )
}
