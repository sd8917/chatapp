import { useState, type FormEvent } from 'react'
import Modal from '../Modal'
import { startWatching } from '../../store/chatThunks'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'

const looksPlayable = (url: string) =>
  /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(url) ||
  /^https?:\/\/.+\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*)?$/i.test(url)

export default function StartWatchDialog({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const dispatch = useAppDispatch()
  const serverError = useAppSelector((s) => s.watch.errors[conversationId])
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    let link = url.trim()
    if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`
    if (/instagram\.com/i.test(link)) {
      setError(
        "Instagram reels can't be watched in sync: Instagram doesn't let other apps control its player. Try a YouTube Short instead.",
      )
      return
    }
    if (!looksPlayable(link)) {
      setError('Paste a YouTube video or Shorts link, or a direct .mp4 / .webm video link.')
      return
    }
    dispatch(startWatching({ conversationId, url: link }))
    onClose()
  }

  return (
    <Modal title="Watch together" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">
          Paste a link and you'll both watch it in sync. Play, pause and skip happen for both of you, with no screen
          sharing needed.
        </p>
        <label className="field">
          <span>Video link</span>
          <input
            autoFocus
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setError('')
            }}
            placeholder="https://youtube.com/shorts/…"
            inputMode="url"
          />
        </label>
        <ul className="watch-sources">
          <li>✅ YouTube videos and YouTube Shorts</li>
          <li>✅ Direct video links ending in .mp4 or .webm</li>
          <li>❌ Instagram reels (Instagram blocks this)</li>
        </ul>
        {(error || serverError) && <p className="error">{error || serverError}</p>}
        <button className="btn primary block" disabled={!url.trim()}>
          Start watching
        </button>
      </form>
    </Modal>
  )
}
