import { useEffect } from 'react'
import { imageViewerClosed } from '../store/uiSlice'
import { useAppDispatch, useAppSelector } from '../store/withTypes'

export default function ImageViewer() {
  const dispatch = useAppDispatch()
  const src = useAppSelector((s) => s.ui.viewerImage)
  const onClose = () => dispatch(imageViewerClosed())
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dispatch(imageViewerClosed())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  if (!src) return null
  return (
    <div className="viewer" onClick={onClose}>
      <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
        <a className="btn ghost small" href={src} target="_blank" rel="noreferrer">
          Open original
        </a>
        <button className="icon-btn light" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <img src={src} alt="" onClick={(e) => e.stopPropagation()} />
    </div>
  )
}
