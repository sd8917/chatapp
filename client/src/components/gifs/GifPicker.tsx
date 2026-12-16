import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import type { GifItem } from '../../types'
import GifMaker from './GifMaker'
import './gifs.css'

type Tab = 'gifs' | 'stickers' | 'make'

let statusCache: boolean | null = null

/** GIF and sticker search (KLIPY) plus "Make a GIF". Sits above the message box. */
export default function GifPicker({
  onPick,
  onMade,
  onClose,
}: {
  onPick: (gif: GifItem) => void
  onMade: (file: File) => void
  onClose: () => void
}) {
  const [enabled, setEnabled] = useState<boolean | null>(statusCache)
  const [tab, setTab] = useState<Tab>('gifs')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<GifItem[]>([])
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const request = useRef(0)

  useEffect(() => {
    if (statusCache != null) return
    api<{ enabled: boolean }>('/gifs/status')
      .then((r) => setEnabled((statusCache = r.enabled)))
      .catch(() => setEnabled(false))
  }, [])

  // without a KLIPY key there is nothing to search: open on the maker
  const shownTab: Tab = enabled === false && tab !== 'make' ? 'make' : tab

  // search as you type (debounced), trending when the box is empty
  useEffect(() => {
    if (shownTab === 'make' || !enabled) return
    const id = ++request.current
    const t = setTimeout(
      async () => {
        setLoading(true)
        setError(null)
        try {
          const params = new URLSearchParams({ kind: shownTab, q: query, page: '1', locale: navigator.language || '' })
          const res = await api<{ items: GifItem[]; hasNext: boolean }>(`/gifs?${params}`)
          if (id !== request.current) return
          setItems(res.items)
          setPage(1)
          setHasNext(res.hasNext)
        } catch (err) {
          if (id === request.current) setError((err as Error).message)
        } finally {
          if (id === request.current) setLoading(false)
        }
      },
      query ? 350 : 0,
    )
    return () => clearTimeout(t)
  }, [query, shownTab, enabled])

  async function loadMore() {
    if (loading || !hasNext) return
    const id = ++request.current
    setLoading(true)
    try {
      const params = new URLSearchParams({
        kind: shownTab,
        q: query,
        page: String(page + 1),
        locale: navigator.language,
      })
      const res = await api<{ items: GifItem[]; hasNext: boolean }>(`/gifs?${params}`)
      if (id !== request.current) return
      setItems((prev) => [...prev, ...res.items.filter((i) => !prev.some((p) => p.id === i.id))])
      setPage((p) => p + 1)
      setHasNext(res.hasNext)
    } catch (err) {
      if (id === request.current) setError((err as Error).message)
    } finally {
      if (id === request.current) setLoading(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="gif-picker" role="dialog" aria-label="GIFs and stickers">
      <div className="gif-tabs" role="tablist">
        {(
          [
            ['gifs', 'GIFs'],
            ['stickers', 'Stickers'],
            ['make', 'Make a GIF'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={shownTab === id}
            className={shownTab === id ? 'active' : ''}
            disabled={id !== 'make' && enabled === false}
            onClick={() => {
              setTab(id)
              setItems([])
              if (id !== 'make') requestAnimationFrame(() => searchRef.current?.focus())
            }}
          >
            {label}
          </button>
        ))}
        <button type="button" className="icon-btn gif-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      {shownTab === 'make' ? (
        <div className="gif-body">
          {enabled === false && (
            <p className="gif-note">
              GIF search isn't set up yet: add a free <b>KLIPY_API_KEY</b> to <code>server/.env</code>. You can still
              make your own GIFs here.
            </p>
          )}
          <GifMaker onSend={onMade} />
        </div>
      ) : (
        <>
          <input
            ref={searchRef}
            className="gif-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search KLIPY"
            aria-label="Search KLIPY"
            autoFocus
          />
          <div
            className={`gif-body gif-grid ${shownTab}`}
            onScroll={(e) => {
              const el = e.currentTarget
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) void loadMore()
            }}
          >
            {items.map((g) => (
              <button
                key={g.id}
                type="button"
                className="gif-tile"
                style={{ aspectRatio: `${g.width} / ${g.height}` }}
                onClick={() => onPick(g)}
                title={g.title}
              >
                <img src={g.previewUrl} alt={g.title} loading="lazy" />
              </button>
            ))}
            {!loading && !error && items.length === 0 && enabled && <p className="gif-note">No results</p>}
            {loading && <p className="gif-note">Loading…</p>}
            {error && <p className="gif-note error-text">{error}</p>}
          </div>
          <div className="gif-attribution">
            Powered by <b>KLIPY</b>
          </div>
        </>
      )}
    </div>
  )
}
