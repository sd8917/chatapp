import { createSelector } from '@reduxjs/toolkit'
import type { Message } from '../types'
import { conversationSelectors } from './conversationsSlice'
import type { RootState } from './index'

const NO_MESSAGES: Message[] = []

export const selectMe = (s: RootState) => s.auth.me
export const selectAuthStatus = (s: RootState) => s.auth.status

export const selectConversations = (s: RootState) => conversationSelectors.selectAll(s.conversations)
export const selectConversationById = (s: RootState, id: string | null) =>
  id ? conversationSelectors.selectById(s.conversations, id) : undefined

export const selectActiveId = (s: RootState) => s.conversations.activeId
export const selectActiveConversation = (s: RootState) => selectConversationById(s, s.conversations.activeId)

export const selectIsTyping = (s: RootState, conversationId: string) => !!s.conversations.typing[conversationId]
export const selectTypingMap = (s: RootState) => s.conversations.typing

export const selectThread = (s: RootState, conversationId: string) => s.messages.threads[conversationId]
export const selectThreadMessages = (s: RootState, conversationId: string) =>
  s.messages.threads[conversationId]?.items ?? NO_MESSAGES

export const selectReplyDraft = (s: RootState, conversationId: string) => s.messages.replyDrafts[conversationId]

export const selectTotalUnread = createSelector([selectConversations], (list) =>
  list.reduce((sum, c) => sum + c.unread, 0),
)

/** Sidebar search: matches name, email or phone. */
export const selectFilteredConversations = createSelector(
  [selectConversations, (_: RootState, query: string) => query.trim().toLowerCase()],
  (list, q) =>
    q
      ? list.filter((c) => [c.other.name, c.other.email, c.other.phone].some((v) => v?.toLowerCase().includes(q)))
      : list,
)
