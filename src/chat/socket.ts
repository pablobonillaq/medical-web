import { io, type Socket } from 'socket.io-client'
import { SOCKET_PATH } from '@/config/rewrites'
import type { ChatMessage, Conversation } from './types'

// What the API sends to each side (medical-api, realtime/socket.types.ts). Each side gets the
// conversation with its own unread count. "typing" is not used yet
export interface ServerToClientEvents {
  'message:new': (payload: { message: ChatMessage; conversation: Conversation }) => void
  'conversation:updated': (payload: { conversation: Conversation }) => void
}

// The browser only listens: messages are sent and read with the REST API
export type ChatSocket = Socket<ServerToClientEvents, Record<string, never>>

// A connection to this app's origin, which forwards it to the API (see apiRewrites): the
// session cookie goes with it. It connects when the saga has started listening
export const createChatSocket = (): ChatSocket =>
  io({ path: SOCKET_PATH, addTrailingSlash: false, autoConnect: false })
