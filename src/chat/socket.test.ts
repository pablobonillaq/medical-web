import { io } from 'socket.io-client'
import { describe, expect, it, vi } from 'vitest'
import { createChatSocket } from './socket'

vi.mock('socket.io-client', () => ({ io: vi.fn(() => ({ connected: false })) }))

describe('createChatSocket', () => {
  it("connects to this app's origin, on the path forwarded to the API, only when asked", () => {
    const socket = createChatSocket()

    expect(io).toHaveBeenCalledWith({
      path: '/api/socket.io',
      addTrailingSlash: false,
      autoConnect: false,
    })
    expect(socket).toEqual({ connected: false })
  })
})
