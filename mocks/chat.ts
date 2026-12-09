import type { ChatMessage, Conversation, ConversationPage } from '@/chat/types'
import { testProfile } from './patients'
import { testUsers } from './session'

// The fictitious patient's conversation with the front desk, as the patient sees it: one reply
// of the front desk still unread
export const testConversation: Conversation = {
  id: '0190a7b2-aaaa-7000-8000-000000000001',
  status: 'open',
  lastMessageAt: '2026-12-02T16:05:00.000Z',
  patientLastReadAt: '2026-12-02T16:00:00.000Z',
  clinicLastReadAt: '2026-12-02T16:05:00.000Z',
  createdAt: '2026-12-02T16:00:00.000Z',
  updatedAt: '2026-12-02T16:05:00.000Z',
  patient: { id: testProfile.id, firstName: 'Luz', lastName: 'Méndez' },
  unreadCount: 1,
}

const message = (id: number, senderRole: 'patient' | 'employee', body: string, at: string) => ({
  id: `0190a7b2-bbbb-7000-8000-00000000000${id}`,
  conversationId: testConversation.id,
  senderId: senderRole === 'patient' ? testUsers.patient.id : testUsers.employee.id,
  senderRole,
  body,
  createdAt: at,
})

// Its messages, the oldest first
export const testMessages: ChatMessage[] = [
  message(1, 'patient', '¿Puedo llevar mis estudios a la consulta?', '2026-12-02T16:00:00.000Z'),
  message(
    2,
    'employee',
    'Sí, tráigalos impresos o súbalos a su expediente.',
    '2026-12-02T16:05:00.000Z',
  ),
]

// The front desk inbox: the same conversation, with the patient's first message unread
export const testConversationPage: ConversationPage = {
  conversations: [{ ...testConversation, unreadCount: 1 }],
  page: 1,
  pageSize: 20,
  total: 1,
}
