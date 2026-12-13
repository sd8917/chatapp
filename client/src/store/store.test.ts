import { describe, expect, it } from 'vitest'
import { makeStore } from './index'
import { loggedIn, loggedOut } from './authSlice'
import { conversationUpserted, presenceChanged, unreadIncremented, unreadReset } from './conversationsSlice'
import { latestLoaded, messageUpserted, olderLoaded } from './messagesSlice'
import { selectConversations, selectFilteredConversations, selectThreadMessages, selectTotalUnread } from './selectors'
import type { Conversation, Message, User } from '../types'

const user = (id: string, name: string): User => ({
  id,
  name,
  about: '',
  email: `${name.toLowerCase()}@example.com`,
  phone: null,
  avatarUrl: null,
})

const conv = (id: string, other: User, lastMessageAt: string): Conversation => ({
  id,
  other,
  lastMessage: null,
  lastMessageAt,
  otherLastReadAt: null,
  unread: 0,
})

const msg = (id: string, conversation: string, extra: Partial<Message> = {}): Message => ({
  id,
  conversation,
  sender: 'u2',
  type: 'text',
  text: `message ${id}`,
  image: null,
  clientId: null,
  createdAt: new Date().toISOString(),
  ...extra,
})

describe('conversations', () => {
  it('keeps chats sorted by latest activity', () => {
    const store = makeStore()
    store.dispatch(conversationUpserted(conv('a', user('u2', 'Asha'), '2026-01-01T10:00:00Z')))
    store.dispatch(conversationUpserted(conv('b', user('u3', 'Ravi'), '2026-01-01T12:00:00Z')))
    expect(selectConversations(store.getState()).map((c) => c.id)).toEqual(['b', 'a'])

    store.dispatch(conversationUpserted({ ...conv('a', user('u2', 'Asha'), '2026-01-01T13:00:00Z') }))
    expect(selectConversations(store.getState()).map((c) => c.id)).toEqual(['a', 'b'])
  })

  it('tracks unread counts and presence', () => {
    const store = makeStore()
    store.dispatch(conversationUpserted(conv('a', user('u2', 'Asha'), '2026-01-01T10:00:00Z')))
    store.dispatch(unreadIncremented('a'))
    store.dispatch(unreadIncremented('a'))
    expect(selectTotalUnread(store.getState())).toBe(2)
    store.dispatch(unreadReset('a'))
    expect(selectTotalUnread(store.getState())).toBe(0)

    store.dispatch(presenceChanged({ userId: 'u2', online: true }))
    expect(selectConversations(store.getState())[0].other.online).toBe(true)
  })

  it('filters by name, email or phone', () => {
    const store = makeStore()
    store.dispatch(conversationUpserted(conv('a', user('u2', 'Asha'), '2026-01-01T10:00:00Z')))
    store.dispatch(conversationUpserted(conv('b', user('u3', 'Ravi'), '2026-01-01T12:00:00Z')))
    expect(selectFilteredConversations(store.getState(), 'ravi@').map((c) => c.id)).toEqual(['b'])
    expect(selectFilteredConversations(store.getState(), '')).toHaveLength(2)
  })
})

describe('messages', () => {
  it('replaces an optimistic message with the server copy (matched by clientId)', () => {
    const store = makeStore()
    store.dispatch(latestLoaded({ conversationId: 'a', messages: [msg('1', 'a')], hasMore: false }))
    store.dispatch(messageUpserted(msg('tmp-1', 'a', { clientId: 'tmp-1', status: 'sending', localUrl: 'blob:x' })))
    store.dispatch(messageUpserted(msg('srv-9', 'a', { clientId: 'tmp-1' })))

    const items = selectThreadMessages(store.getState(), 'a')
    expect(items.map((m) => m.id)).toEqual(['1', 'srv-9'])
    expect(items[1].status).toBeUndefined()
    expect(items[1].localUrl).toBe('blob:x') // keeps the local preview to avoid a flash
  })

  it('ignores messages for chats that were never opened', () => {
    const store = makeStore()
    store.dispatch(messageUpserted(msg('1', 'never-opened')))
    expect(store.getState().messages.threads['never-opened']).toBeUndefined()
  })

  it('keeps unsent messages when the latest page is reloaded, and prepends older pages', () => {
    const store = makeStore()
    store.dispatch(latestLoaded({ conversationId: 'a', messages: [msg('2', 'a')], hasMore: true }))
    store.dispatch(messageUpserted(msg('tmp', 'a', { clientId: 'tmp', status: 'failed' })))
    store.dispatch(latestLoaded({ conversationId: 'a', messages: [msg('2', 'a'), msg('3', 'a')], hasMore: true }))
    expect(selectThreadMessages(store.getState(), 'a').map((m) => m.id)).toEqual(['2', '3', 'tmp'])

    store.dispatch(olderLoaded({ conversationId: 'a', messages: [msg('1', 'a')], hasMore: false }))
    expect(selectThreadMessages(store.getState(), 'a').map((m) => m.id)).toEqual(['1', '2', '3', 'tmp'])
    expect(store.getState().messages.threads.a.hasMore).toBe(false)
  })
})

describe('auth', () => {
  it('signing out clears every slice', () => {
    const store = makeStore()
    store.dispatch(loggedIn({ token: 't', user: user('u1', 'Me'), isNew: false }))
    store.dispatch(conversationUpserted(conv('a', user('u2', 'Asha'), '2026-01-01T10:00:00Z')))
    store.dispatch(latestLoaded({ conversationId: 'a', messages: [msg('1', 'a')], hasMore: false }))

    store.dispatch(loggedOut())
    const s = store.getState()
    expect(s.auth.me).toBeNull()
    expect(selectConversations(s)).toHaveLength(0)
    expect(s.messages.threads).toEqual({})
  })
})

describe('replies', () => {
  it('starts and cancels a reply draft per chat', async () => {
    const { replyStarted, replyCancelled } = await import('./messagesSlice')
    const { selectReplyDraft } = await import('./selectors')
    const store = makeStore()
    store.dispatch(replyStarted({ conversationId: 'a', message: msg('1', 'a', { text: 'x'.repeat(300) }) }))
    const draft = selectReplyDraft(store.getState(), 'a')
    expect(draft).toEqual({ id: '1', sender: 'u2', type: 'text', text: 'x'.repeat(200) })
    expect(selectReplyDraft(store.getState(), 'b')).toBeUndefined()

    store.dispatch(replyCancelled('a'))
    expect(selectReplyDraft(store.getState(), 'a')).toBeUndefined()
  })

  it("won't reply to a message that is still sending", async () => {
    const { replyStarted } = await import('./messagesSlice')
    const store = makeStore()
    store.dispatch(replyStarted({ conversationId: 'a', message: msg('tmp', 'a', { status: 'sending' }) }))
    expect(store.getState().messages.replyDrafts.a).toBeUndefined()
  })
})

describe('theme settings', () => {
  it('rejects unknown values and falls back to the defaults', async () => {
    const { normalizeTheme } = await import('../theme')
    expect(normalizeTheme({ mode: 'dark', accent: 'rose' })).toEqual({ mode: 'dark', accent: 'rose' })
    expect(normalizeTheme({ mode: 'neon', accent: 42 })).toEqual({ mode: 'system', accent: 'mint' })
    expect(normalizeTheme(null)).toEqual({ mode: 'system', accent: 'mint' })
  })

  it('takes the theme saved on the account when signing in, and keeps it after signing out', async () => {
    const { themeChanged } = await import('./settingsSlice')
    const store = makeStore()
    store.dispatch(themeChanged({ mode: 'light', accent: 'ocean' }))
    store.dispatch(
      loggedIn({ token: 't', user: { ...user('u1', 'Me'), theme: { mode: 'dark', accent: 'violet' } }, isNew: false }),
    )
    expect(store.getState().settings.theme).toEqual({ mode: 'dark', accent: 'violet' })

    store.dispatch(loggedOut())
    expect(store.getState().settings.theme).toEqual({ mode: 'dark', accent: 'violet' })
    expect(store.getState().auth.me).toBeNull()
  })

  it('changes the theme on this device without calling the server when signed out', async () => {
    const { changeTheme } = await import('./settingsSlice')
    const store = makeStore()
    const result = await store.dispatch(changeTheme({ accent: 'sunset' })).unwrap()
    expect(result.accent).toBe('sunset')
    expect(store.getState().settings.theme.accent).toBe('sunset')
    expect(store.getState().settings.themeSaving).toBe('saved')
  })
})

describe('reactions', () => {
  it('updates the reactions on a loaded message', async () => {
    const { reactionsUpdated } = await import('./messagesSlice')
    const store = makeStore()
    store.dispatch(latestLoaded({ conversationId: 'a', messages: [msg('1', 'a')], hasMore: false }))
    store.dispatch(
      reactionsUpdated({
        conversationId: 'a',
        messageId: '1',
        reactions: [
          { userId: 'u1', emoji: '❤️' },
          { userId: 'u2', emoji: '❤️' },
        ],
      }),
    )
    expect(selectThreadMessages(store.getState(), 'a')[0].reactions).toHaveLength(2)
  })
})

describe('watch together', () => {
  const session = (by: string | null) => ({
    conversationId: 'a',
    url: 'https://youtu.be/dQw4w9WgXcQ',
    source: { kind: 'youtube' as const, videoId: 'dQw4w9WgXcQ', vertical: false },
    playing: false,
    position: 0,
    startedBy: { id: 'u2', name: 'Asha' },
    receivedAt: 0,
    by,
  })

  it('invites me when the other person starts a video, but not when I start one', async () => {
    const { sessionUpdated } = await import('./watchSlice')
    const store = makeStore()
    store.dispatch(sessionUpdated({ state: session('u1'), started: true, myId: 'u1' }))
    expect(store.getState().watch.invite).toBeNull()
    store.dispatch(sessionUpdated({ state: session('u2'), started: true, myId: 'u1' }))
    expect(store.getState().watch.invite).toEqual({ conversationId: 'a', name: 'Asha' })
  })

  it('closes the player when the session ends', async () => {
    const { sessionUpdated, sessionEnded, watchOpened } = await import('./watchSlice')
    const store = makeStore()
    store.dispatch(sessionUpdated({ state: session('u2'), started: true, myId: 'u1' }))
    store.dispatch(watchOpened('a'))
    expect(store.getState().watch.invite).toBeNull()
    store.dispatch(sessionEnded('a'))
    expect(store.getState().watch.openFor).toBeNull()
    expect(store.getState().watch.sessions.a).toBeUndefined()
  })
})

describe('special moments', () => {
  const moment = msg('mo1', 'a', {
    type: 'moment',
    text: '',
    moment: { kind: 'proposal', text: 'Will you be mine? 💍', imageUrl: null },
  })

  it('plays and closes a moment', async () => {
    const { momentPlayed, momentClosed } = await import('./uiSlice')
    const store = makeStore()
    store.dispatch(momentPlayed(moment))
    expect(store.getState().ui.playingMoment?.moment?.kind).toBe('proposal')
    store.dispatch(momentClosed())
    expect(store.getState().ui.playingMoment).toBeNull()
  })

  it('quotes the moment text when replying to a moment (the YES answer)', async () => {
    const { toReplyPreview } = await import('./messagesSlice')
    expect(toReplyPreview(moment)).toEqual({
      id: 'mo1',
      sender: 'u2',
      type: 'moment',
      text: 'Will you be mine? 💍',
      momentKind: 'proposal',
    })
  })

  it('keeps a thumbnail when replying to a photo', async () => {
    const { toReplyPreview } = await import('./messagesSlice')
    const photo = {
      ...moment,
      id: 'p1',
      type: 'image' as const,
      text: 'Sunset',
      moment: null,
      image: { url: 'https://cdn.example/p1.jpg', width: 4, height: 3 },
    }
    expect(toReplyPreview(photo)).toEqual({
      id: 'p1',
      sender: 'u2',
      type: 'image',
      text: 'Sunset',
      imageUrl: 'https://cdn.example/p1.jpg',
    })
  })
})
