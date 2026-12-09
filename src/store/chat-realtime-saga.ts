import { buffers, eventChannel, type EventChannel, type SagaIterator, type Task } from 'redux-saga'
import { call, cancel, fork, put, select, take } from 'redux-saga/effects'
import { apiRequest } from '@/api/client'
import { createChatSocket, type ChatSocket } from '@/chat/socket'
import type { ChatMessage, Conversation, ConversationPage } from '@/chat/types'
import {
  chatStarted,
  chatStopped,
  conversationUpdated,
  messageReceived,
  selectChatRole,
  unreadLoaded,
  type ChatRole,
} from './chat-slice'
import { signOut } from './session-slice'

// The front desk counts what is unread in the open conversations, up to this many (a message of
// a patient also reopens a closed one)
export const UNREAD_PAGE_SIZE = 100

// What the socket says, as one kind of value the saga can wait on
export type ChatEvent =
  | { type: 'connected' }
  | { type: 'message'; message: ChatMessage; conversation: Conversation }
  | { type: 'updated'; conversation: Conversation }

// The socket's events as a channel. It connects once it listens, and keeps the events that come
// while the saga is busy (reading what is unread), so none is missed. Closing the channel stops
// listening and disconnects. After a drop, Socket.IO reconnects by itself
export const createChatChannel = (socket: ChatSocket): EventChannel<ChatEvent> =>
  eventChannel((emit) => {
    socket.on('connect', () => emit({ type: 'connected' }))
    socket.on('message:new', ({ message, conversation }) =>
      emit({ type: 'message', message, conversation }),
    )
    socket.on('conversation:updated', ({ conversation }) => emit({ type: 'updated', conversation }))
    socket.connect()
    return () => {
      socket.off()
      socket.disconnect()
    }
  }, buffers.expanding<ChatEvent>())

// What each conversation has unread, by id: the patient's own, or the front desk's open ones
export const fetchUnread = async (role: ChatRole): Promise<Record<string, number>> => {
  if (role === 'patient') {
    const { conversation } = await apiRequest<{ conversation: Conversation | null }>(
      '/conversations/me',
    )
    return conversation ? { [conversation.id]: conversation.unreadCount } : {}
  }
  const query = new URLSearchParams({ status: 'open', pageSize: String(UNREAD_PAGE_SIZE) })
  const { conversations } = await apiRequest<ConversationPage>(`/conversations?${query}`)
  return Object.fromEntries(conversations.map(({ id, unreadCount }) => [id, unreadCount]))
}

// One live connection, for as long as the session is on the page
export function* watchChat(role: ChatRole): SagaIterator {
  const socket: ChatSocket = yield call(createChatSocket)
  const events: EventChannel<ChatEvent> = yield call(createChatChannel, socket)
  try {
    while (true) {
      const event: ChatEvent = yield take(events)
      if (event.type === 'connected') {
        try {
          yield put(unreadLoaded(yield call(fetchUnread, role)))
        } catch {
          // The badge keeps what it had; the next connection reads it again
        }
      } else if (event.type === 'message') {
        yield put(messageReceived({ message: event.message, conversation: event.conversation }))
      } else {
        yield put(conversationUpdated({ conversation: event.conversation }))
      }
    }
  } finally {
    // Cancelled: the chat stopped, the visitor signed out, or another session started
    events.close()
  }
}

// A long-running flow, so a saga (see ADR 0003). It closes the connection when the chat stops or
// the visitor signs out, and opens a new one when a session starts. The chat may have started
// before the saga: StoreProvider starts the sagas after the components inside it have mounted
export function* chatRealtimeSaga(): SagaIterator {
  const role: ChatRole | null = yield select(selectChatRole)
  let task: Task | undefined = role ? yield fork(watchChat, role) : undefined
  while (true) {
    const action: { type: string; payload?: { role: ChatRole } } = yield take([
      chatStarted.type,
      chatStopped.type,
      signOut.fulfilled.type,
    ])
    if (task) yield cancel(task)
    task = chatStarted.match(action) ? yield fork(watchChat, action.payload.role) : undefined
  }
}
