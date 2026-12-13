import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type ChangeEvent,
} from 'react'
import Avatar from './Avatar'
import { displayName, formatDay, formatTime, lastSeenText } from '../api'
import { REACTION_EMOJIS, type Message, type ReactionEmoji, type ReplyPreview } from '../types'
import { activeChanged } from '../store/conversationsSlice'
import {
  loadOlder,
  retryMessage,
  sendImage,
  sendText,
  sendTyping,
  requestWatchState,
  startCall,
  toggleReaction,
} from '../store/chatThunks'
import { watchOpened } from '../store/watchSlice'
import WatchPanel from './watch/WatchPanel'
import StartWatchDialog from './watch/StartWatchDialog'
import { imageViewerOpened, momentPlayed } from '../store/uiSlice'
import MomentPicker from './moments/MomentPicker'
import { momentInfo } from './moments/catalog'
import { replyCancelled, replyStarted } from '../store/messagesSlice'
import { selectConversationById, selectIsTyping, selectMe, selectReplyDraft, selectThread } from '../store/selectors'
import { useAppDispatch, useAppSelector } from '../store/withTypes'

const NO_ITEMS: Message[] = []
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'

const ReplyIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      d="M10 6 4 12l6 6M4 12h10a6 6 0 0 1 6 6v1"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

/** Groups reactions for display: ❤️ 2 (including mine). */
function groupReactions(m: Message, myId: string) {
  const groups = new Map<ReactionEmoji, { count: number; mine: boolean }>()
  for (const r of m.reactions ?? []) {
    const g = groups.get(r.emoji) ?? { count: 0, mine: false }
    g.count += 1
    g.mine ||= r.userId === myId
    groups.set(r.emoji, g)
  }
  return [...groups.entries()]
}

const previewText = (r: ReplyPreview) =>
  r.type === 'image' ? `📷 ${r.text || 'Photo'}` : r.type === 'moment' ? `✨ ${r.text || 'Special moment'}` : r.text

export default function ChatWindow({ conversationId }: { conversationId: string }) {
  const dispatch = useAppDispatch()
  const me = useAppSelector(selectMe)!
  const conversation = useAppSelector((s) => selectConversationById(s, conversationId))!
  const thread = useAppSelector((s) => selectThread(s, conversationId))
  const isTyping = useAppSelector((s) => selectIsTyping(s, conversationId))
  const replyDraft = useAppSelector((s) => selectReplyDraft(s, conversationId))
  const watchSession = useAppSelector((s) => s.watch.sessions[conversationId])
  const watching = useAppSelector((s) => s.watch.openFor === conversationId) && !!watchSession
  const [showWatchDialog, setShowWatchDialog] = useState(false)
  const [showMoments, setShowMoments] = useState(false)
  const { other } = conversation
  const [text, setText] = useState('')
  const [pending, setPending] = useState<{ file: File; url: string } | null>(null) // image waiting for a caption
  const [dragging, setDragging] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null) // message showing its actions
  const [copied, setCopied] = useState(false)
  const [burstId, setBurstId] = useState<string | null>(null) // message showing the heart animation
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const typingSent = useRef(0)
  const typingStop = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stickToBottom = useRef(true)
  const prevHeight = useRef<number | null>(null)

  const items = thread?.items ?? NO_ITEMS

  // ----- scrolling -----
  function onScroll() {
    const el = listRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    if (el.scrollTop < 60 && thread?.hasMore && !thread.loadingOlder) {
      prevHeight.current = el.scrollHeight
      dispatch(loadOlder(conversationId))
    }
  }

  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    if (prevHeight.current != null) {
      // older messages were prepended: keep the view where it was
      el.scrollTop += el.scrollHeight - prevHeight.current
      prevHeight.current = null
    } else if (stickToBottom.current || items.at(-1)?.sender === me.id) {
      el.scrollTop = el.scrollHeight
    }
  }, [items, me.id])

  useEffect(() => inputRef.current?.focus(), [])

  // Is a video already playing in this chat?
  useEffect(() => requestWatchState(conversationId), [conversationId])

  // Escape closes the selected message's actions
  useEffect(() => {
    if (!selectedId) return
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setSelectedId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  // ----- replying -----
  const authorName = (senderId: string) => (senderId === me.id ? 'You' : displayName(other))

  function startReply(m: Message) {
    if (m.status) return
    dispatch(replyStarted({ conversationId, message: m }))
    setSelectedId(null)
    inputRef.current?.focus()
  }

  /** Scrolls to the quoted message and briefly highlights it. */
  function jumpTo(messageId: string) {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-msg-id="${messageId}"]`)
    if (!el) return // older than the loaded history
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.remove('flash')
    void el.offsetWidth // restart the animation
    el.classList.add('flash')
  }

  // ----- reactions -----
  function react(m: Message, emoji: ReactionEmoji) {
    if (m.status) return
    const alreadyMine = m.reactions?.some((r) => r.userId === me.id && r.emoji === emoji)
    if (emoji === '❤️' && !alreadyMine) {
      setBurstId(m.id)
      setTimeout(() => setBurstId((id) => (id === m.id ? null : id)), 900)
    }
    dispatch(toggleReaction({ message: m, emoji }))
    setSelectedId(null)
  }

  /** Double-tap / double-click sends a ❤️ (like Instagram). */
  function loveOnDoubleTap(m: Message) {
    window.getSelection()?.removeAllRanges()
    const alreadyLoved = m.reactions?.some((r) => r.userId === me.id && r.emoji === '❤️')
    if (!alreadyLoved) react(m, '❤️')
  }

  async function copyText(m: Message) {
    await navigator.clipboard?.writeText(m.text).catch(() => {})
    setCopied(true)
    setTimeout(() => {
      setCopied(false)
      setSelectedId(null)
    }, 900)
  }

  // ----- typing indicator -----
  function emitTyping(isTyping: boolean) {
    sendTyping(conversationId, isTyping)
  }

  function onChange(e: ChangeEvent<HTMLTextAreaElement>) {
    setText(e.target.value)
    const now = Date.now()
    if (now - typingSent.current > 2500) {
      typingSent.current = now
      emitTyping(true)
    }
    clearTimeout(typingStop.current)
    typingStop.current = setTimeout(() => {
      typingSent.current = 0
      emitTyping(false)
    }, 3000)
  }

  // ----- sending -----
  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (pending) {
      dispatch(sendImage({ conversationId, file: pending.file, caption: text.trim() }))
      URL.revokeObjectURL(pending.url)
      setPending(null)
      setText('')
    } else if (text.trim()) {
      dispatch(sendText({ conversationId, text: text.trim() }))
      setText('')
    }
    clearTimeout(typingStop.current)
    typingSent.current = 0
    emitTyping(false)
    stickToBottom.current = true
    inputRef.current?.focus()
  }

  function pickFile(file: File | undefined) {
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type)) {
      alert('Only JPEG, PNG, WebP and GIF images are supported')
      return
    }
    if (pending) URL.revokeObjectURL(pending.url)
    setPending({ file, url: URL.createObjectURL(file) })
    inputRef.current?.focus()
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (file) {
      e.preventDefault()
      pickFile(file)
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
    if (e.key === 'Escape') {
      if (pending) setPending(null)
      else if (replyDraft) dispatch(replyCancelled(conversationId))
    }
  }

  const status = isTyping ? 'typing…' : lastSeenText(other)
  const seenUntil = conversation.otherLastReadAt ? new Date(conversation.otherLastReadAt) : null

  return (
    <main
      className={`chat-window ${dragging ? 'dragging' : ''} ${watching ? 'watching' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        pickFile(e.dataTransfer.files?.[0])
      }}
    >
      <header className="chat-header">
        <button className="icon-btn back-btn" onClick={() => dispatch(activeChanged(null))} aria-label="Back">
          ←
        </button>
        <Avatar user={other} size={40} online={other?.online} />
        <div className="chat-title">
          <div className="chat-name">{displayName(other)}</div>
          <div className={`chat-status ${isTyping || other?.online ? 'accent' : ''}`}>
            {status || other?.phone || other?.email}
          </div>
        </div>
        <button
          className={`icon-btn watch-toggle ${watchSession ? 'live' : ''}`}
          onClick={() => (watchSession ? dispatch(watchOpened(conversationId)) : setShowWatchDialog(true))}
          title="Watch together"
          aria-label="Watch a video together"
        >
          🎬
        </button>
        <button className="icon-btn" onClick={() => dispatch(startCall(conversationId))} title="Video call">
          📹
        </button>
      </header>

      {watching && <WatchPanel conversationId={conversationId} onChangeVideo={() => setShowWatchDialog(true)} />}
      {watchSession && !watching && (
        <div className="watch-banner">
          <span>
            🎬 {watchSession.startedBy.id === me.id ? 'You' : watchSession.startedBy.name} started a video in this chat
          </span>
          <button type="button" className="btn primary small" onClick={() => dispatch(watchOpened(conversationId))}>
            Watch together
          </button>
        </div>
      )}

      <div
        className="messages"
        ref={listRef}
        onScroll={onScroll}
        onClick={(e) => {
          // clicking empty space closes the message actions
          if (!(e.target as HTMLElement).closest('.msg-row')) setSelectedId(null)
        }}
      >
        {thread?.loadingOlder && <div className="loading-older">Loading…</div>}
        {!thread?.loaded && <div className="loading-older">Loading messages…</div>}
        {thread?.loaded && items.length === 0 && (
          <div className="system-note">This is the start of your chat with {displayName(other)}. Say hi 👋</div>
        )}

        {items.map((m, i) => {
          const prev = items[i - 1]
          const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString()
          const mine = m.sender === me.id
          const grouped = prev && !newDay && prev.sender === m.sender
          const seen = mine && !m.status && seenUntil && new Date(m.createdAt) <= seenUntil
          const canAct = !m.status
          const selected = selectedId === m.id
          return (
            <Fragment key={m.clientId || m.id}>
              {newDay && <div className="day-sep">{formatDay(m.createdAt)}</div>}
              <div
                className={`msg-row ${mine ? 'mine' : 'theirs'} ${grouped ? 'grouped' : ''} ${selected ? 'selected' : ''}`}
                data-msg-id={m.id}
              >
                <div className="bubble-line">
                  <div
                    className={`bubble ${m.type === 'image' ? 'has-image' : ''} ${m.type === 'moment' ? 'has-moment' : ''} ${m.status === 'failed' ? 'failed' : ''}`}
                    onClick={(e) => {
                      if (!canAct || (e.target as HTMLElement).closest('button')) return
                      setSelectedId(selected ? null : m.id)
                    }}
                    onDoubleClick={() => canAct && loveOnDoubleTap(m)}
                  >
                    {burstId === m.id && (
                      <span className="heart-burst" aria-hidden>
                        ❤️
                      </span>
                    )}
                    {m.replyTo && (
                      <button
                        type="button"
                        className={`quote ${m.replyTo.sender === me.id ? 'quote-mine' : ''}`}
                        onClick={() => jumpTo(m.replyTo!.id)}
                        title="Show original message"
                      >
                        <span className="quote-author">{authorName(m.replyTo.sender)}</span>
                        <span className="quote-text">{previewText(m.replyTo)}</span>
                      </button>
                    )}
                    {m.type === 'image' && m.image && (
                      <button
                        className="img-wrap"
                        onClick={() => m.image?.url && dispatch(imageViewerOpened(m.image.url))}
                        style={
                          m.image.width && m.image.height
                            ? { aspectRatio: `${m.image.width} / ${m.image.height}` }
                            : undefined
                        }
                      >
                        <img src={m.localUrl ?? m.image.url ?? undefined} alt="" loading="lazy" />
                        {m.status === 'sending' && <span className="img-uploading">Uploading…</span>}
                      </button>
                    )}
                    {m.type === 'moment' && m.moment && (
                      <button
                        type="button"
                        className="moment-card"
                        style={{ background: momentInfo(m.moment.kind).gradient }}
                        onClick={() => dispatch(momentPlayed(m))}
                      >
                        <span className="moment-card-icon">{momentInfo(m.moment.kind).icon}</span>
                        <span className="moment-card-body">
                          <span className="moment-card-title">{momentInfo(m.moment.kind).title}</span>
                          {m.moment.text && <span className="moment-card-text">{m.moment.text}</span>}
                          <span className="moment-card-play">▶ Tap to play</span>
                        </span>
                      </button>
                    )}
                    {m.text && <span className="msg-text">{m.text}</span>}
                    <span className="meta">
                      {formatTime(m.createdAt)}
                      {mine && (
                        <span className={`ticks ${seen ? 'seen' : ''}`}>
                          {m.status === 'sending' ? '🕓' : m.status === 'failed' ? '⚠' : seen ? '✓✓' : '✓'}
                        </span>
                      )}
                    </span>
                  </div>
                  {canAct && (
                    <button
                      type="button"
                      className="msg-reply-btn"
                      onClick={() => startReply(m)}
                      aria-label={`Reply to ${authorName(m.sender) === 'You' ? 'your message' : authorName(m.sender)}`}
                      title="Reply"
                    >
                      <ReplyIcon />
                    </button>
                  )}
                </div>
                {(m.reactions?.length ?? 0) > 0 && (
                  <div className="reactions">
                    {groupReactions(m, me.id).map(([emoji, g]) => (
                      <button
                        key={emoji}
                        type="button"
                        className={`reaction-chip ${g.mine ? 'mine' : ''}`}
                        onClick={() => react(m, emoji)}
                        title={g.mine ? 'Tap to remove your reaction' : `React ${emoji}`}
                        aria-label={`${emoji} ${g.count}${g.mine ? ', including you' : ''}`}
                      >
                        <span className={emoji === '❤️' ? 'chip-heart' : ''}>{emoji}</span>
                        {g.count > 1 && <span className="chip-count">{g.count}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {selected && (
                  <div className="msg-toolbar" role="toolbar" aria-label="Message actions">
                    <div className="react-row" role="group" aria-label="React">
                      {REACTION_EMOJIS.map((emoji) => {
                        const active = m.reactions?.some((r) => r.userId === me.id && r.emoji === emoji)
                        return (
                          <button
                            key={emoji}
                            type="button"
                            className={`react-btn ${active ? 'active' : ''}`}
                            onClick={() => react(m, emoji)}
                            aria-pressed={!!active}
                            aria-label={`React ${emoji}`}
                          >
                            {emoji}
                          </button>
                        )
                      })}
                    </div>
                    <button type="button" onClick={() => startReply(m)}>
                      <ReplyIcon /> Reply
                    </button>
                    {m.text && (
                      <button type="button" onClick={() => copyText(m)}>
                        {copied ? 'Copied' : 'Copy text'}
                      </button>
                    )}
                  </div>
                )}
                {m.status === 'failed' && (
                  <button className="retry" onClick={() => dispatch(retryMessage(m))} title={m.error}>
                    Not sent · Retry
                  </button>
                )}
              </div>
            </Fragment>
          )
        })}
        {isTyping && (
          <div className="msg-row theirs">
            <div className="bubble typing-bubble">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      {pending && (
        <div className="pending-image">
          <img src={pending.url} alt="Selected" />
          <div>
            <div className="pending-name">{pending.file.name}</div>
            <div className="muted small">Add a caption below, then press Enter to send</div>
          </div>
          <button
            className="icon-btn"
            onClick={() => {
              URL.revokeObjectURL(pending.url)
              setPending(null)
            }}
            aria-label="Remove image"
          >
            ✕
          </button>
        </div>
      )}

      {replyDraft && (
        <div className="reply-bar">
          <button type="button" className="reply-bar-quote" onClick={() => jumpTo(replyDraft.id)}>
            <span className="quote-author">
              Replying to {authorName(replyDraft.sender) === 'You' ? 'yourself' : authorName(replyDraft.sender)}
            </span>
            <span className="quote-text">{previewText(replyDraft)}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => dispatch(replyCancelled(conversationId))}
            aria-label="Cancel reply"
          >
            ✕
          </button>
        </div>
      )}

      <form className="composer" onSubmit={submit}>
        <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} title="Send a photo">
          📎
        </button>
        <button
          type="button"
          className="icon-btn moment-btn"
          onClick={() => setShowMoments(true)}
          title="Send a special moment"
          aria-label="Send a special moment"
        >
          ✨
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            pickFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          maxLength={4000}
          placeholder={pending ? 'Add a caption…' : 'Type a message'}
        />
        <button className="send-btn" disabled={!pending && !text.trim()} aria-label="Send">
          ➤
        </button>
      </form>

      {dragging && <div className="drop-overlay">Drop image to send</div>}
      {showMoments && <MomentPicker conversationId={conversationId} onClose={() => setShowMoments(false)} />}
      {showWatchDialog && (
        <StartWatchDialog conversationId={conversationId} onClose={() => setShowWatchDialog(false)} />
      )}
    </main>
  )
}
