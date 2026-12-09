import { testConversation, testMessages } from '@mocks/chat'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  loadOlderMessages,
  markConversationRead,
  selectChangingStatus,
  selectLoadingOlder,
  selectOlderError,
  selectSendError,
  selectSending,
  selectStatusError,
  sendChatMessage,
  setConversationStatus,
} from './chat-slice'
import { makeStore } from './store'

const answer = { message: testMessages[0], conversation: testConversation }

describe('sendChatMessage', () => {
  it("writes to the patient's own conversation, or to the one given", async () => {
    const sent: { path: string; body: unknown }[] = []
    server.use(
      http.post('*/api/conversations/:id/messages', async ({ request }) => {
        sent.push({ path: new URL(request.url).pathname, body: await request.json() })
        return HttpResponse.json(answer, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(sendChatMessage({ conversationId: null, body: 'Hola' }))
    expect(selectSending(store.getState())).toBe(true)
    const result = await pending
    await store.dispatch(sendChatMessage({ conversationId: 'conversation-1', body: 'Buenas' }))

    expect(sent).toEqual([
      { path: '/api/conversations/me/messages', body: { body: 'Hola' } },
      { path: '/api/conversations/conversation-1/messages', body: { body: 'Buenas' } },
    ])
    expect(result.payload).toEqual(answer)
    expect(selectSending(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [404, 'notFound'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(
      http.post('*/api/conversations/me/messages', () => HttpResponse.json({}, { status })),
    )
    const store = makeStore()

    await store.dispatch(sendChatMessage({ conversationId: null, body: 'Hola' }))

    expect(selectSendError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.post('*/api/conversations/me/messages', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(sendChatMessage({ conversationId: null, body: 'Hola' }))

    expect(selectSendError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(
      sendChatMessage.rejected(new Error('Aborted'), 'request-id', {
        conversationId: null,
        body: 'Hola',
      }),
    )

    expect(selectSendError(store.getState())).toBe('unknown')
  })
})

describe('loadOlderMessages', () => {
  const older = { conversationId: 'conversation-1', before: 'message-31' }

  it('asks for the page before the oldest message shown', async () => {
    let asked: URL | undefined
    server.use(
      http.get('*/api/conversations/:id/messages', ({ request }) => {
        asked = new URL(request.url)
        return HttpResponse.json({ messages: testMessages, nextCursor: 'message-1' })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(loadOlderMessages(older))
    expect(selectLoadingOlder(store.getState())).toBe(true)
    const result = await pending

    expect(asked?.pathname).toBe('/api/conversations/conversation-1/messages')
    expect(asked?.searchParams.get('before')).toBe('message-31')
    expect(asked?.searchParams.get('limit')).toBe('30')
    expect(result.payload).toEqual({ messages: testMessages, nextCursor: 'message-1' })
    expect(selectLoadingOlder(store.getState())).toBe(false)
  })

  it.each([
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s', async (reason, failure) => {
    server.use(http.get('*/api/conversations/:id/messages', failure))
    const store = makeStore()

    await store.dispatch(loadOlderMessages(older))

    expect(selectOlderError(store.getState())).toBe(reason)
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(loadOlderMessages.rejected(new Error('Aborted'), 'request-id', older))

    expect(selectOlderError(store.getState())).toBe('unknown')
  })
})

describe('markConversationRead', () => {
  it('tells the API that everything shown has been read', async () => {
    let asked: string | undefined
    server.use(
      http.post('*/api/conversations/:id/read', ({ request }) => {
        asked = new URL(request.url).pathname
        return HttpResponse.json({ conversation: { ...testConversation, unreadCount: 0 } })
      }),
    )
    const store = makeStore()

    const result = await store.dispatch(markConversationRead('conversation-1'))

    expect(asked).toBe('/api/conversations/conversation-1/read')
    expect(result.payload).toMatchObject({ unreadCount: 0 })
  })
})

describe('setConversationStatus', () => {
  const closing = { conversationId: 'conversation-1', status: 'closed' } as const

  it('closes or reopens the conversation', async () => {
    let asked: { path: string; body: unknown } | undefined
    server.use(
      http.patch('*/api/conversations/:id/status', async ({ request }) => {
        asked = { path: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ conversation: { ...testConversation, status: 'closed' } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(setConversationStatus(closing))
    expect(selectChangingStatus(store.getState())).toBe(true)
    const result = await pending

    expect(asked).toEqual({
      path: '/api/conversations/conversation-1/status',
      body: { status: 'closed' },
    })
    expect(result.payload).toMatchObject({ status: 'closed' })
    expect(selectChangingStatus(store.getState())).toBe(false)
  })

  it.each([
    ['notFound', () => HttpResponse.json({}, { status: 404 })],
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s', async (reason, failure) => {
    server.use(http.patch('*/api/conversations/:id/status', failure))
    const store = makeStore()

    await store.dispatch(setConversationStatus(closing))

    expect(selectStatusError(store.getState())).toBe(reason)
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(setConversationStatus.rejected(new Error('Aborted'), 'request-id', closing))

    expect(selectStatusError(store.getState())).toBe('unknown')
  })
})
