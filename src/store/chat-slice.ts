import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import { MESSAGES_LIMIT, type ChatMessage, type Conversation, type MessagePage } from '@/chat/types'

// Why sending failed, as the chat explains it (chat.sendErrors in the dictionary)
export type SendError = 'invalidData' | 'notFound' | 'network' | 'unknown'

// Why the older messages could not be read (chat.olderErrors)
export type OlderError = 'network' | 'unknown'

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

type ChatState = {
  sending: boolean
  sendError: SendError | null
  loadingOlder: boolean
  olderError: OlderError | null
}

const initialState: ChatState = {
  sending: false,
  sendError: null,
  loadingOlder: false,
  olderError: null,
}

export const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(sendChatMessage.pending, (state) => {
        state.sending = true
        state.sendError = null
      })
      .addCase(sendChatMessage.fulfilled, (state) => {
        state.sending = false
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
  },
  selectors: {
    selectSending: (state) => state.sending,
    selectSendError: (state) => state.sendError,
    selectLoadingOlder: (state) => state.loadingOlder,
    selectOlderError: (state) => state.olderError,
  },
})

export const { selectSending, selectSendError, selectLoadingOlder, selectOlderError } =
  chatSlice.selectors
