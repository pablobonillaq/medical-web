import { testConversation, testMessages } from '@mocks/chat'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conversation } from '@/chat/types'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { FrontDeskChat, FrontDeskChatFallback } from './front-desk-chat'

// Outside a Next.js request: the session, the language of the URL and the router are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {} }),
}))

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

// The conversation as the front desk reads it; nothing unread, so nothing is marked as read
const answers = (conversation: Conversation = { ...testConversation, unreadCount: 0 }) =>
  server.use(
    http.get('http://localhost:3000/conversations/:id', () => HttpResponse.json({ conversation })),
  )

beforeEach(() => {
  signedIn(testUsers.employee)
  answers()
})

const chat = (id = testConversation.id) =>
  FrontDeskChat({
    locale: 'es',
    labels: es.frontDeskChatPage,
    chat: es.chat,
    params: Promise.resolve({ id }),
  })

const renderChat = async () =>
  render(
    <StoreProvider>
      <ToastProvider>{await chat()}</ToastProvider>
    </StoreProvider>,
  )

describe('FrontDeskChat', () => {
  it('shows whose conversation it is, its status and the messages, ready to answer', async () => {
    let asked: string | undefined
    server.use(
      http.get('http://localhost:3000/conversations/:id/messages', ({ params }) => {
        asked = params.id as string
        return HttpResponse.json({ messages: testMessages, nextCursor: null })
      }),
    )

    await renderChat()

    expect(asked).toBe(testConversation.id)
    expect(screen.getByRole('heading', { level: 2, name: 'Luz Méndez' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver la ficha del paciente' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testConversation.patient.id}`,
    )
    expect(screen.getByText('Abierta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cerrar conversación' })).toBeInTheDocument()
    // The front desk sees the patient's name, and its own replies as its own
    const [fromPatient, reply] = within(screen.getByRole('log')).getAllByRole('listitem')
    expect(fromPatient).toHaveTextContent(/^Luz Méndez ·/)
    expect(reply).toHaveTextContent(/^Tú ·/)
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeInTheDocument()
  })

  it('offers to reopen a closed conversation, and says what reopens it', async () => {
    answers({ ...testConversation, status: 'closed', unreadCount: 0 })

    await renderChat()

    expect(screen.getByText('Cerrada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reabrir conversación' })).toBeInTheDocument()
    expect(
      screen.getByText('Está cerrada. Si el paciente escribe, se abre de nuevo.'),
    ).toBeInTheDocument()
  })

  it('answers 404 to an id that is no conversation, without asking for messages', async () => {
    let askedMessages = false
    server.use(
      http.get('http://localhost:3000/conversations/:id', () =>
        HttpResponse.json({}, { status: 404 }),
      ),
      http.get('http://localhost:3000/conversations/:id/messages', () => {
        askedMessages = true
        return HttpResponse.json({ messages: [], nextCursor: null })
      }),
    )

    await expect(chat('nadie')).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    })
    expect(askedMessages).toBe(false)
  })

  it.each([
    ['the conversation', 'http://localhost:3000/conversations/:id'],
    ['the messages', 'http://localhost:3000/conversations/:id/messages'],
  ])("says so when %s can't be read", async (_, path) => {
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))

    await renderChat()

    expect(screen.getByText('No pudimos cargar la conversación')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not on the front desk', async () => {
    signedIn(testUsers.patient)
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(chat()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back to the conversation', async () => {
    signedIn(null)

    await expect(chat()).rejects.toMatchObject({
      digest: expect.stringContaining(
        `;/es/login?next=%2Fes%2Ffront-desk%2Fmessages%2F${testConversation.id};`,
      ),
    })
  })

  it('says that the conversation is loading, for screen readers too', () => {
    const { container } = render(<FrontDeskChatFallback label="Cargando la conversación…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando la conversación…')).toBeInTheDocument()
  })
})
