import { testConversation, testConversationPage } from '@mocks/chat'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ConversationInbox, ConversationInboxFallback, INBOX_PAGE_SIZE } from './conversation-inbox'

// Outside a Next.js request: the session, the language and the router are set by hand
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

beforeEach(() => {
  signedIn(testUsers.employee)
})

// What the inbox asks the API, and the page it answers
const conversations = (page = testConversationPage) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/conversations', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json(page)
    }),
  )
  return asked
}

const inbox = (query: Record<string, string> = {}, dictionary = es) =>
  ConversationInbox({
    locale: dictionary === es ? 'es' : 'en',
    labels: dictionary.inboxPage,
    statuses: dictionary.chat.statuses,
    searchParams: Promise.resolve(query),
  })

// The inbox reads itself again when something arrives live (see ChatUpdatesRefresher)
const renderInbox = async (...args: Parameters<typeof inbox>) =>
  render(<StoreProvider>{await inbox(...args)}</StoreProvider>)

describe('ConversationInbox', () => {
  it('lists the open conversations by default, with what each one has unread', async () => {
    const asked = conversations()

    await renderInbox()

    expect(asked[0].get('status')).toBe('open')
    expect(asked[0].get('page')).toBe('1')
    expect(asked[0].get('pageSize')).toBe(String(INBOX_PAGE_SIZE))
    const table = screen.getByRole('table', { name: 'Conversaciones abiertas' })
    const [row] = within(table).getAllByRole('row').slice(1)
    expect(within(row).getByRole('link', { name: 'Méndez, Luz' })).toHaveAttribute(
      'href',
      `/es/front-desk/messages/${testConversation.id}`,
    )
    expect(row).toHaveTextContent('2 dic 2026, 10:05')
    expect(row).toHaveTextContent('1 sin leer')
    expect(row).toHaveTextContent('Abierta')
    // The filter shown is marked as the current one
    expect(screen.getByRole('link', { name: 'Abiertas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Cerradas' })).toHaveAttribute(
      'href',
      '/es/front-desk/messages?status=closed',
    )
  })

  it('shows a closed conversation that is up to date, and one without messages', async () => {
    conversations({
      ...testConversationPage,
      conversations: [
        { ...testConversation, status: 'closed', unreadCount: 0 },
        { ...testConversation, id: 'empty', lastMessageAt: null, unreadCount: 3 },
      ],
      total: 2,
    })

    await renderInbox({ status: 'all' }, en)

    const [closed, empty] = screen.getAllByRole('row').slice(1)
    expect(closed).toHaveTextContent('Up to date')
    expect(closed).toHaveTextContent('Closed')
    expect(empty).toHaveTextContent('No messages')
    expect(empty).toHaveTextContent('3 unread')
    expect(screen.getByRole('table', { name: 'All conversations' })).toBeInTheDocument()
  })

  it.each([
    ['closed', 'closed', 'No hay conversaciones cerradas.'],
    ['all', null, 'Todavía no hay conversaciones.'],
    ['otra', 'open', 'No hay conversaciones abiertas.'],
  ])('asks for ?status=%s as %s, and says when there are none', async (status, sent, empty) => {
    const asked = conversations({ ...testConversationPage, conversations: [], total: 0 })

    await renderInbox({ status })

    expect(asked[0].get('status')).toBe(sent)
    expect(screen.getByText(empty)).toBeInTheDocument()
  })

  it('keeps the filter on every page', async () => {
    const asked = conversations({ ...testConversationPage, page: 2, total: 50 })

    await renderInbox({ status: 'closed', page: '2' })

    expect(asked[0].get('page')).toBe('2')
    const pages = screen.getByRole('navigation', { name: 'Páginas de conversaciones' })
    expect(within(pages).getByRole('link', { name: 'Más antiguas' })).toHaveAttribute(
      'href',
      '/es/front-desk/messages?status=closed&page=3',
    )
    expect(within(pages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      '/es/front-desk/messages?status=closed',
    )
  })

  it("says so when the conversations can't be read, and keeps the filter", async () => {
    server.use(
      http.get('http://localhost:3000/conversations', () => HttpResponse.json({}, { status: 500 })),
    )

    await renderInbox()

    expect(screen.getByText('No pudimos cargar las conversaciones')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Mostrar conversaciones' })).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not on the front desk', async () => {
    signedIn(testUsers.patient)
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(inbox()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(inbox()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Ffront-desk%2Fmessages;'),
    })
  })

  it('says that the conversations are loading, for screen readers too', () => {
    const { container } = render(<ConversationInboxFallback label="Cargando las conversaciones…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando las conversaciones…')).toBeInTheDocument()
  })
})
