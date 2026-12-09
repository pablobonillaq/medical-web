import { testConversation, testMessages } from '@mocks/chat'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { MyChat, MyChatFallback } from './my-chat'

// Outside a Next.js request: the session and the language are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))

const signedIn = (user: (typeof testUsers)[keyof typeof testUsers] | null) => {
  const token = user && fakeToken({ sub: user.id, exp: Date.now() / 1000 + 3600 })
  vi.mocked(cookies).mockResolvedValue({
    get: () => (token ? { name: 'access_token', value: token } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
  vi.mocked(headers).mockResolvedValue(new Headers() as Awaited<ReturnType<typeof headers>>)
  server.use(
    http.get('http://localhost:3000/auth/me', () =>
      user ? HttpResponse.json({ user }) : HttpResponse.json({}, { status: 401 }),
    ),
  )
}

beforeEach(() => {
  signedIn(testUsers.patient)
  // Nothing unread: marking it as read is ChatThread's (see its tests)
  server.use(
    http.get('http://localhost:3000/conversations/me', () =>
      HttpResponse.json({ conversation: { ...testConversation, unreadCount: 0 } }),
    ),
  )
})

const chat = () => MyChat({ locale: 'es', labels: es.messagesPage, chat: es.chat })

const renderChat = async () => render(<StoreProvider>{await chat()}</StoreProvider>)

describe('MyChat', () => {
  it("shows the latest messages of the patient's conversation, ready to answer", async () => {
    let asked: { id: string; query: URLSearchParams } | undefined
    server.use(
      http.get('http://localhost:3000/conversations/:id/messages', ({ request, params }) => {
        asked = { id: params.id as string, query: new URL(request.url).searchParams }
        return HttpResponse.json({ messages: testMessages, nextCursor: null })
      }),
    )

    await renderChat()

    expect(asked?.id).toBe(testConversation.id)
    expect(asked?.query.get('limit')).toBe('30')
    expect(within(screen.getByRole('log')).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeInTheDocument()
  })

  it('invites the patient to write before there is a conversation', async () => {
    server.use(
      http.get('http://localhost:3000/conversations/me', () =>
        HttpResponse.json({ conversation: null }),
      ),
    )

    await renderChat()

    expect(
      screen.getByText(
        'Todavía no hay mensajes. Escribe tu pregunta y recepción te responderá aquí.',
      ),
    ).toBeInTheDocument()
  })

  it.each([
    ['the conversation', 'http://localhost:3000/conversations/me'],
    ['the messages', 'http://localhost:3000/conversations/:id/messages'],
  ])("says so when %s can't be read", async (_, path) => {
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))

    await renderChat()

    expect(screen.getByText('No pudimos cargar tus mensajes')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a patient', async () => {
    signedIn(testUsers.employee)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(chat()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(chat()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fmessages;'),
    })
  })

  it('says that the messages are loading, for screen readers too', () => {
    const { container } = render(<MyChatFallback label="Cargando tus mensajes…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando tus mensajes…')).toBeInTheDocument()
  })
})
