import { useEffect, useRef, useState } from 'react'
import { displayName } from '../../api'
import type { WatchState } from '../../types'
import { requestWatchState, sendWatchControl, stopWatching } from '../../store/chatThunks'
import { watchClosed } from '../../store/watchSlice'
import { selectConversationById, selectMe } from '../../store/selectors'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import { createFilePlayer, createYouTubePlayer, type PlayerAdapter, type PlayerEvent } from './players'

/** How far apart the two players may drift before we jump to the right spot. */
const DRIFT_TOLERANCE_S = 1
/** After applying the other person's change, ignore our own player's echo of it for this long. */
const ECHO_WINDOW_MS = 1200

/** Where the video should be right now, according to the last update. */
const expectedPosition = (s: WatchState) => (s.playing ? s.position + (Date.now() - s.receivedAt) / 1000 : s.position)

export default function WatchPanel({
  conversationId,
  onChangeVideo,
}: {
  conversationId: string
  onChangeVideo: () => void
}) {
  const dispatch = useAppDispatch()
  const me = useAppSelector(selectMe)!
  const session = useAppSelector((s) => s.watch.sessions[conversationId])
  const conversation = useAppSelector((s) => selectConversationById(s, conversationId))
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [needsTap, setNeedsTap] = useState(false)

  const mountRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const player = useRef<PlayerAdapter | null>(null)
  const ignoreUntil = useRef(0)
  const latest = useRef(session)
  useEffect(() => {
    latest.current = session
  })

  // a new object arrives with every update; only rebuild the player when the video itself changes
  const sourceKey = session ? JSON.stringify(session.source) : null

  // ----- create the player whenever the video changes -----
  useEffect(() => {
    if (!sourceKey) return
    const source = JSON.parse(sourceKey) as WatchState['source']
    let cancelled = false
    let created: PlayerAdapter | null = null

    // something happened on MY player: tell the other side (unless it's the echo of their change)
    const onLocal = (e: PlayerEvent) => {
      const p = player.current
      if (!p || Date.now() < ignoreUntil.current) return
      const playing = e === 'play' ? true : e === 'pause' ? false : p.playing()
      setNeedsTap(false)
      sendWatchControl(conversationId, playing, p.time())
    }

    const init = async () => {
      setReady(false)
      setError('')
      try {
        if (source.kind === 'youtube') {
          created = await createYouTubePlayer(mountRef.current!, source.videoId, onLocal, setError)
        } else {
          created = createFilePlayer(videoRef.current!, onLocal)
        }
        if (cancelled) return created.destroy()
        player.current = created
        setReady(true)
      } catch (err) {
        if (!cancelled) setError((err as Error).message)
      }
    }
    init()

    return () => {
      cancelled = true
      created?.destroy()
      player.current = null
    }
  }, [sourceKey, conversationId])

  // ----- apply the other person's changes -----
  useEffect(() => {
    const p = player.current
    if (!ready || !p || !session) return
    ignoreUntil.current = Date.now() + ECHO_WINDOW_MS

    const target = expectedPosition(session)
    if (Math.abs(p.time() - target) > DRIFT_TOLERANCE_S) p.seek(target)
    if (session.playing && !p.playing()) {
      p.play()
      // browsers may block playback that wasn't started by a tap on this device
      window.setTimeout(() => {
        if (latest.current?.playing && !player.current?.playing()) setNeedsTap(true)
      }, 1500)
    } else if (!session.playing && p.playing()) {
      p.pause()
    }
  }, [session, ready])

  if (!session) return null

  const vertical = session.source.kind === 'youtube' && session.source.vertical
  const otherName = displayName(conversation?.other)
  // "Asha paused" – shown briefly (CSS fades it out) whenever the other person changes something
  const otherAction =
    session.by && session.by !== me.id ? (session.playing ? `${otherName} pressed play` : `${otherName} paused`) : ''

  function tapToPlay() {
    const s = latest.current
    const p = player.current
    if (!s || !p) return
    p.seek(expectedPosition(s))
    p.play()
    setNeedsTap(false)
  }

  return (
    <section className={`watch-panel ${vertical ? 'vertical' : ''}`} aria-label="Watch together">
      <div className="watch-bar">
        <span className="watch-title">
          <span className="watch-live" aria-hidden /> Watching with {otherName}
        </span>
        <div className="watch-actions">
          <button
            type="button"
            className="watch-btn"
            onClick={() => requestWatchState(conversationId)}
            title="Jump to where the other person is"
          >
            Sync
          </button>
          <button type="button" className="watch-btn" onClick={onChangeVideo}>
            Change video
          </button>
          <button
            type="button"
            className="watch-btn"
            onClick={() => dispatch(watchClosed())}
            title="Hide the player (the other person keeps watching)"
          >
            Hide
          </button>
          <button
            type="button"
            className="watch-btn danger"
            onClick={() => dispatch(stopWatching(conversationId))}
            title="Stop the video for both of you"
          >
            Stop
          </button>
        </div>
      </div>

      <div className="watch-stage">
        {session.source.kind === 'youtube' ? (
          <div ref={mountRef} className="watch-frame" />
        ) : (
          <video ref={videoRef} className="watch-frame" src={session.source.url} controls playsInline preload="auto" />
        )}
        {!ready && !error && <div className="watch-overlay">Loading video…</div>}
        {error && <div className="watch-overlay error">{error}</div>}
        {needsTap && !error && (
          <button type="button" className="watch-overlay tap" onClick={tapToPlay}>
            ▶ Tap to play along with {otherName}
          </button>
        )}
        {otherAction && (
          <div key={session.receivedAt} className="watch-toast">
            {otherAction}
          </div>
        )}
      </div>
      <p className="watch-hint">Play, pause or skip and it happens for both of you. Keep chatting below.</p>
    </section>
  )
}
