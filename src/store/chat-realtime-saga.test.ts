import { testConversation, testConversationPage, testMessages } from '@mocks/chat'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { channel, END } from 'redux-saga'
import { expectSaga } from 'redux-saga-test-plan'
import * as matchers from 'redux-saga-test-plan/matchers'
import { describe, expect, it, vi } from 'vitest'
import { createChatSocket, type ChatSocket } from '@/chat/socket'
import {
  chatRealtimeSaga,
  createChatChannel,
  fetchUnread,
  UNREAD_PAGE_SIZE,
  watchChat,
  type ChatEvent,
} from './chat-realtime-saga'
import {
  chatStarted,
  chatStopped,
  conversationUpdated,
  messageReceived,
  selectChatRole,
  unreadLoaded,
} from './chat-slice'
import { signOut } from './session-slice'

// A socket that never connects to anything: the test calls its listeners by hand
const fakeSocket = () => {
  const listeners = new Map<string, (payload?: unknown) => void>()
  const socket = {
    on: vi.fn((event: string, listener: (payload?: unknown) => void) => {
      listeners.set(event, listener)
      return socket
    }),
    off: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }
  const fire = (event: string, payload?: unknown) => listeners.get(event)?.(payload)
  return { socket: socket as unknown as ChatSocket, spies: socket, fire }
}

const reply = { ...testConversation, unreadCount: 1 }

describe('createChatChannel', () => {
  it('connects once it listens, and passes on what the socket says', () => {
    const { socket, spies, fire } = fakeSocket()
    const events: unknown[] = []

    const chatChannel = createChatChannel(socket)
    expect(spies.connect).toHaveBeenCalledOnce()
    fire('connect')
    fire('message:new', { message: testMessages[1], conversation: reply })
    fire('conversation:updated', { conversation: reply })
    for (let index = 0; index < 3; index++) chatChannel.take((event) => events.push(event))

    expect(events).toEqual([
      { type: 'connected' },
      { type: 'message', message: testMessages[1], conversation: reply },
      { type: 'updated', conversation: reply },
    ])
  })

  it('stops listening and disconnects when it closes', () => {
    const { socket, spies } = fakeSocket()

    createChatChannel(socket).close()

    expect(spies.off).toHaveBeenCalledOnce()
    expect(spies.disconnect).toHaveBeenCalledOnce()
  })
})

describe('fetchUnread', () => {
  it("reads the patient's conversation, or nothing before there is one", async () => {
    expect(await fetchUnread('patient')).toEqual({ [testConversation.id]: 1 })

    server.use(http.get('*/api/conversations/me', () => HttpResponse.json({ conversation: null })))
    expect(await fetchUnread('patient')).toEqual({})
  })

  it("reads the front desk's open conversations", async () => {
    let asked: URLSearchParams | undefined
    server.use(
      http.get('*/api/conversations', ({ request }) => {
        asked = new URL(request.url).searchParams
        return HttpResponse.json(testConversationPage)
      }),
    )

    expect(await fetchUnread('employee')).toEqual({ [testConversation.id]: 1 })
    expect(asked?.get('status')).toBe('open')
    expect(asked?.get('pageSize')).toBe(String(UNREAD_PAGE_SIZE))
  })
})

describe('watchChat', () => {
  // The saga with the socket and the API faked; the events are put in the channel by hand
  const run = (events: ChatEvent[], unread: () => unknown = () => ({ a: 1 })) => {
    const chatChannel = channel<ChatEvent>()
    const { socket } = fakeSocket()
    const saga = expectSaga(watchChat, 'patient').provide([
      [matchers.call.fn(createChatSocket), socket],
      [matchers.call.fn(createChatChannel), chatChannel],
      {
        call(effect, next) {
          return effect.fn === fetchUnread ? unread() : next()
        },
      },
    ])
    for (const event of events) chatChannel.put(event)
    chatChannel.put(END)
    return saga
  }

  it('reads what is unread on each connection, and passes on what arrives', async () => {
    await run([
      { type: 'connected' },
      { type: 'message', message: testMessages[1], conversation: reply },
      { type: 'updated', conversation: reply },
    ])
      .call(fetchUnread, 'patient')
      .put(unreadLoaded({ a: 1 }))
      .put(messageReceived({ message: testMessages[1], conversation: reply }))
      .put(conversationUpdated({ conversation: reply }))
      .run()
  })

  it('keeps going when what is unread cannot be read', async () => {
    await run([{ type: 'connected' }, { type: 'updated', conversation: reply }], () => {
      throw new Error('offline')
    })
      .not.put.actionType(unreadLoaded.type)
      .put(conversationUpdated({ conversation: reply }))
      .run()
  })
})

describe('chatRealtimeSaga', () => {
  // The saga with the socket faked, and the chat started or not before it
  const run = (startedAs: 'patient' | null) => {
    const chatChannel = channel<ChatEvent>()
    const close = vi.spyOn(chatChannel, 'close')
    const { socket } = fakeSocket()
    const saga = expectSaga(chatRealtimeSaga).provide([
      [matchers.select.selector(selectChatRole), startedAs],
      [matchers.call.fn(createChatSocket), socket],
      [matchers.call.fn(createChatChannel), chatChannel],
    ])
    return { saga, close }
  }

  it('connects when the chat starts, and closes the connection when it stops', async () => {
    const { saga, close } = run(null)

    await saga
      .fork(watchChat, 'employee')
      .dispatch(chatStarted({ role: 'employee' }))
      .dispatch(chatStopped())
      .silentRun(50)

    expect(close).toHaveBeenCalledOnce()
  })

  it('connects at once for a chat that started before the saga, until the visitor signs out', async () => {
    const { saga, close } = run('patient')

    await saga
      .fork(watchChat, 'patient')
      .dispatch(signOut.fulfilled(undefined, 'request-id'))
      .silentRun(50)

    expect(close).toHaveBeenCalledOnce()
  })
})
