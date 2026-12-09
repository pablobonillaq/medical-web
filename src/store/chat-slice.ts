import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import {
  MESSAGES_LIMIT,
  type ChatMessage,
  type Conversation,
  type ConversationStatus,
  type MessagePage,
} from '@/chat/types'

// Who chats: patients with the front desk, and the front desk with every patient
export type ChatRole = 'patient' | 'employee'

// The messages that arrived live are kept up to this many: the chat shows the ones of its
// conversation, and the page reads the rest again when it opens
export const MAX_INCOMING = 200

// Why sending failed, as the chat explains it (chat.sendErrors in the dictionary)
export type SendError = 'invalidData' | 'notFound' | 'network' | 'unknown'

// Why the older messages could not be read (chat.olderErrors)
export type OlderError = 'network' | 'unknown'

// Why closing or reopening failed (frontDeskChatPage.statusErrors)
export type StatusError = 'notFound' | 'network' | 'unknown'

// 404 a conversation that no longer exists, 0 no answer
const STATUS_ERRORS: Record<number, StatusError> = { 0: 'network', 404: 'notFound' }

// The answers of POST …/messages: 400 a message the API did not accept, 404 a conversation that
// is no longer the visitor's, 0 no answer
const SEND_ERRORS: Record<number, SendError> = { 0: 'network', 400: 'invalidData', 404: 'notFound' }

const sendErrorFor = (error: unknown): SendError =>
  (error instanceof ApiError && SEND_ERRORS[error.status]) || 'unknown'

// A patient writes to their own conversation (the first message starts it); the front desk, to
// the one it has open
export const sendChatMessage = createAsyncThunk<
  { message: ChatMessage; conversation: Conversation },
  { conversationId: string | null; body: string },
  { rejectValue: SendError }
>('chat/send', async ({ conversationId, body }, { rejectWithValue }) => {
  const path = conversationId
    ? `/conversations/${conversationId}/messages`
    : '/conversations/me/messages'
  try {
    return await apiRequest<{ message: ChatMessage; conversation: Conversation }>(path, {
      method: 'POST',
      body: { body },
    })
  } catch (error) {
    return rejectWithValue(sendErrorFor(error))
  }
})

// The page of messages before the oldest one shown
export const loadOlderMessages = createAsyncThunk<
  MessagePage,
  { conversationId: string; before: string },
  { rejectValue: OlderError }
>('chat/older', async ({ conversationId, before }, { rejectWithValue }) => {
  const query = new URLSearchParams({ before, limit: String(MESSAGES_LIMIT) })
  try {
    return await apiRequest<MessagePage>(`/conversations/${conversationId}/messages?${query}`)
  } catch (error) {
    return rejectWithValue(error instanceof ApiError && error.status === 0 ? 'network' : 'unknown')
  }
})

// Everything shown has been read. A failure changes nothing the visitor sees: the next visit
// marks it again
export const markConversationRead = createAsyncThunk<Conversation, string>(
  'chat/read',
  async (conversationId) => {
    const { conversation } = await apiRequest<{ conversation: Conversation }>(
      `/conversations/${conversationId}/read`,
      { method: 'POST' },
    )
    return conversation
  },
)

// The front desk closes a conversation that needs nothing more, or opens it again. A message of
// the patient also opens it again, on the API
export const setConversationStatus = createAsyncThunk<
  Conversation,
  { conversationId: string; status: ConversationStatus },
  { rejectValue: StatusError }
>('chat/setStatus', async ({ conversationId, status }, { rejectWithValue }) => {
  try {
    const { conversation } = await apiRequest<{ conversation: Conversation }>(
      `/conversations/${conversationId}/status`,
      { method: 'PATCH', body: { status } },
    )
    return conversation
  } catch (error) {
    return rejectWithValue((error instanceof ApiError && STATUS_ERRORS[error.status]) || 'unknown')
  }
})

type ChatState = {
  sending: boolean
  sendError: SendError | null
  loadingOlder: boolean
  olderError: OlderError | null
  changingStatus: boolean
  statusError: StatusError | null
  // Who is on the page with the live chat (see ChatConnection), or null
  role: ChatRole | null
  // What each conversation has unread for the signed-in side, by id: the badge in the header
  unread: Record<string, number>
  // The messages that arrived live (see chatRealtimeSaga), the oldest first
  incoming: ChatMessage[]
  // Counts the changes that arrived live, so a page can read itself again (the inbox)
  updates: number
}

const initialState: ChatState = {
  sending: false,
  sendError: null,
  loadingOlder: false,
  olderError: null,
  changingStatus: false,
  statusError: null,
  role: null,
  unread: {},
  incoming: [],
  updates: 0,
}

export const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    // A patient or the front desk is on a page with their session: chatRealtimeSaga connects
    chatStarted: (state, action: PayloadAction<{ role: ChatRole }>) => {
      state.role = action.payload.role
    },
    // Signed out, or no longer on a page with the session: it disconnects, and nothing stays
    chatStopped: (state) => {
      state.role = null
      state.unread = {}
      state.incoming = []
    },
    // What is unread, read again on each connection: events may have been missed while offline
    unreadLoaded: (state, action: PayloadAction<Record<string, number>>) => {
      state.unread = action.payload
    },
    messageReceived: (
      state,
      action: PayloadAction<{ message: ChatMessage; conversation: Conversation }>,
    ) => {
      const { message, conversation } = action.payload
      if (!state.incoming.some(({ id }) => id === message.id)) {
        state.incoming = [...state.incoming, message].slice(-MAX_INCOMING)
      }
      state.unread[conversation.id] = conversation.unreadCount
      state.updates += 1
    },
    conversationUpdated: (state, action: PayloadAction<{ conversation: Conversation }>) => {
      const { conversation } = action.payload
      state.unread[conversation.id] = conversation.unreadCount
      state.updates += 1
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendChatMessage.pending, (state) => {
        state.sending = true
        state.sendError = null
      })
      .addCase(sendChatMessage.fulfilled, (state, action) => {
        state.sending = false
        // Writing also reads everything before
        const { conversation } = action.payload
        state.unread[conversation.id] = conversation.unreadCount
      })
      .addCase(sendChatMessage.rejected, (state, action) => {
        state.sending = false
        // No payload only if the request was aborted before it ended
        state.sendError = action.payload ?? 'unknown'
      })
      .addCase(loadOlderMessages.pending, (state) => {
        state.loadingOlder = true
        state.olderError = null
      })
      .addCase(loadOlderMessages.fulfilled, (state) => {
        state.loadingOlder = false
      })
      .addCase(loadOlderMessages.rejected, (state, action) => {
        state.loadingOlder = false
        state.olderError = action.payload ?? 'unknown'
      })
      .addCase(markConversationRead.fulfilled, (state, action) => {
        state.unread[action.payload.id] = action.payload.unreadCount
      })
      .addCase(setConversationStatus.pending, (state) => {
        state.changingStatus = true
        state.statusError = null
      })
      .addCase(setConversationStatus.fulfilled, (state) => {
        state.changingStatus = false
      })
      .addCase(setConversationStatus.rejected, (state, action) => {
        state.changingStatus = false
        state.statusError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectSending: (state) => state.sending,
    selectSendError: (state) => state.sendError,
    selectLoadingOlder: (state) => state.loadingOlder,
    selectOlderError: (state) => state.olderError,
    selectChangingStatus: (state) => state.changingStatus,
    selectStatusError: (state) => state.statusError,
    selectChatRole: (state) => state.role,
    // Everything unread: the patient's messages, or those of every conversation of the front desk
    selectUnreadTotal: (state) =>
      Object.values(state.unread).reduce((total, count) => total + count, 0),
    selectIncomingMessages: (state) => state.incoming,
    selectChatUpdates: (state) => state.updates,
  },
})

export const { chatStarted, chatStopped, unreadLoaded, messageReceived, conversationUpdated } =
  chatSlice.actions

export const {
  selectSending,
  selectSendError,
  selectLoadingOlder,
  selectOlderError,
  selectChangingStatus,
  selectStatusError,
  selectChatRole,
  selectUnreadTotal,
  selectIncomingMessages,
  selectChatUpdates,
} = chatSlice.selectors
