import type { Role } from '@/auth/types'

// The chat between each patient and the clinic's front desk (medical-api, chat.constants.ts)
export const MAX_MESSAGE_LENGTH = 2000
// Messages per request: the latest when the chat opens, and older ones on demand
export const MESSAGES_LIMIT = 30

export type ConversationStatus = 'open' | 'closed'

// A conversation as each side sees it: unreadCount are the messages of the other side not read
export type Conversation = {
  id: string
  status: ConversationStatus
  lastMessageAt: string | null
  patientLastReadAt: string | null
  clinicLastReadAt: string | null
  createdAt: string
  updatedAt: string
  patient: { id: string; firstName: string; lastName: string }
  unreadCount: number
}

// One page of the front desk inbox, the most recent conversations first
export type ConversationPage = {
  conversations: Conversation[]
  page: number
  pageSize: number
  total: number
}

// Messages are never edited nor deleted. Who wrote it: the patient or the front desk
export type ChatMessage = {
  id: string
  conversationId: string
  senderId: string
  senderRole: Role
  body: string
  createdAt: string
}

// One page of messages, the oldest first; nextCursor asks for the ones before them, if any
export type MessagePage = {
  messages: ChatMessage[]
  nextCursor: string | null
}
