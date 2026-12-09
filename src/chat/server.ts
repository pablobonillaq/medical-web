import { serverApiRequest } from '@/api/server'
import { MESSAGES_LIMIT, type Conversation, type MessagePage } from './types'

// The signed-in patient's conversation with the front desk, read on the server with their
// session; null until they write their first message. Throws an ApiError if the API cannot
// answer (see serverApiRequest)
export async function getMyConversation(): Promise<Conversation | null> {
  const { conversation } = await serverApiRequest<{ conversation: Conversation | null }>(
    '/conversations/me',
  )
  return conversation
}

// The latest messages of a conversation, the oldest first, read on the server
export async function getLatestMessages(conversationId: string): Promise<MessagePage> {
  const query = new URLSearchParams({ limit: String(MESSAGES_LIMIT) })
  return serverApiRequest<MessagePage>(
    `/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
  )
}
