import { ApiError } from '@/api/client'
import { serverApiRequest } from '@/api/server'
import {
  MESSAGES_LIMIT,
  type Conversation,
  type ConversationPage,
  type ConversationStatus,
  type MessagePage,
} from './types'

// The signed-in patient's conversation with the front desk, read on the server with their
// session; null until they write their first message. Throws an ApiError if the API cannot
// answer (see serverApiRequest)
export async function getMyConversation(): Promise<Conversation | null> {
  const { conversation } = await serverApiRequest<{ conversation: Conversation | null }>(
    '/conversations/me',
  )
  return conversation
}

// The front desk inbox, page by page, the most recent first: only the open or closed
// conversations, or all of them without a status
export async function getConversations({
  status,
  page,
  pageSize,
}: {
  status?: ConversationStatus
  page: number
  pageSize: number
}): Promise<ConversationPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (status) query.set('status', status)
  return serverApiRequest<ConversationPage>(`/conversations?${query}`)
}

// One conversation, as the front desk sees it. null when there is no such conversation (404, or
// an id that is not one: 400); other failures throw, as in serverApiRequest
export async function getConversation(id: string): Promise<Conversation | null> {
  try {
    const { conversation } = await serverApiRequest<{ conversation: Conversation }>(
      `/conversations/${encodeURIComponent(id)}`,
    )
    return conversation
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) return null
    throw error
  }
}

// The latest messages of a conversation, the oldest first, read on the server
export async function getLatestMessages(conversationId: string): Promise<MessagePage> {
  const query = new URLSearchParams({ limit: String(MESSAGES_LIMIT) })
  return serverApiRequest<MessagePage>(
    `/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
  )
}
