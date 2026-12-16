import { useState } from 'react'
import Avatar from './Avatar'
import { displayName, formatListTime } from '../api'
import { loggedOut } from '../store/authSlice'
import { openConversation } from '../store/chatThunks'
import { dialogOpened } from '../store/uiSlice'
import {
  selectActiveId,
  selectConversations,
  selectFilteredConversations,
  selectMe,
  selectTypingMap,
} from '../store/selectors'
import { useAppDispatch, useAppSelector } from '../store/withTypes'
import FestiveBanner from './festive/FestiveBanner'

export default function Sidebar() {
  const dispatch = useAppDispatch()
  const [query, setQuery] = useState('')
  const me = useAppSelector(selectMe)!
  const total = useAppSelector(selectConversations).length
  const list = useAppSelector((s) => selectFilteredConversations(s, query))
  const activeId = useAppSelector(selectActiveId)
  const typing = useAppSelector(selectTypingMap)
  const connected = useAppSelector((s) => s.ui.connected)

  const newChat = () => dispatch(dialogOpened('newChat'))

  return (
    <aside className="sidebar">
      <header className="sidebar-header">
        <button className="me-button" onClick={() => dispatch(dialogOpened('profile'))} title="Edit profile">
          <Avatar user={me} size={38} />
          <span className="me-name">{me.name}</span>
        </button>
        <div className="sidebar-actions">
          <button className="icon-btn" onClick={newChat} title="New chat">
            ✏️
          </button>
          <button className="icon-btn" onClick={() => dispatch(loggedOut())} title="Sign out">
            ⎋
          </button>
        </div>
      </header>

      {!connected && <div className="conn-banner">Connecting…</div>}
      <FestiveBanner />

      <div className="search">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" />
      </div>

      <ul className="conv-list">
        {list.map((c) => {
          const last = c.lastMessage
          const preview = typing[c.id] ? (
            <em className="typing-text">typing…</em>
          ) : last ? (
            <>
              {last.sender === me.id && <span className="muted">You: </span>}
              {last.type === 'image'
                ? `📷 ${last.text || 'Photo'}`
                : last.type === 'moment'
                  ? `✨ ${last.text || 'Special moment'}`
                  : last.type === 'gif'
                    ? `🎞️ ${last.text && last.text !== 'GIF' ? last.text : 'GIF'}`
                    : last.text}
            </>
          ) : (
            <span className="muted">Say hi 👋</span>
          )
          return (
            <li key={c.id}>
              <button
                className={`conv-item ${c.id === activeId ? 'active' : ''}`}
                onClick={() => dispatch(openConversation(c.id))}
              >
                <Avatar user={c.other} size={48} online={c.other?.online} />
                <div className="conv-body">
                  <div className="conv-top">
                    <span className="conv-name">{displayName(c.other)}</span>
                    <span className={`conv-time ${c.unread ? 'unread' : ''}`}>{formatListTime(last?.createdAt)}</span>
                  </div>
                  <div className="conv-bottom">
                    <span className="conv-preview">{preview}</span>
                    {c.unread > 0 && <span className="badge">{c.unread > 99 ? '99+' : c.unread}</span>}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
        {total === 0 && (
          <li className="conv-empty">
            No chats yet.
            <button className="link" onClick={newChat}>
              Start one
            </button>
          </li>
        )}
      </ul>
    </aside>
  )
}
