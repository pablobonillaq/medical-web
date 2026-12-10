import { testAdminUsers } from '@mocks/admin'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { USERS_PAGE_SIZE, UserDirectory, UserDirectoryFallback } from './user-directory'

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
  signedIn(testUsers.admin)
})

// What the page asks the API, and the accounts it answers
const accounts = (users = testAdminUsers) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/users', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({ users })
    }),
  )
  return asked
}

const directory = (query: Record<string, string> = {}, dictionary = es) =>
  UserDirectory({
    locale: dictionary === es ? 'es' : 'en',
    labels: dictionary.usersPage,
    roles: dictionary.account.roles,
    searchParams: Promise.resolve(query),
  })

const renderDirectory = async (...args: Parameters<typeof directory>) =>
  render(
    <StoreProvider>
      <ToastProvider>{await directory(...args)}</ToastProvider>
    </StoreProvider>,
  )

describe('UserDirectory', () => {
  it('lists every account, with its role, status and buttons, and the form to add more', async () => {
    const asked = accounts()

    await renderDirectory()

    expect(asked[0].get('role')).toBeNull()
    const table = screen.getByRole('table', { name: 'Todas las cuentas' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    // The administrator's own account can't be changed here
    expect(rows[0]).toHaveTextContent('admin@clinica.testAdministraciónActiva1 dic 2026Tu cuenta')
    expect(within(rows[0]).queryByRole('button')).not.toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('antes@clinica.testRecepciónDesactivada')
    expect(within(rows[1]).getByRole('button', { name: /^Activar/ })).toBeInTheDocument()
    expect(within(rows[2]).getByRole('button', { name: /^Desactivar/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Todas' })).toHaveAttribute('aria-current', 'page')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Crear una cuenta del personal' }),
    ).toBeInTheDocument()
  })

  it('shows the accounts of one role, and says when there are none', async () => {
    const asked = accounts([])

    await renderDirectory({ role: 'doctor' }, en)

    expect(asked[0].get('role')).toBe('doctor')
    expect(screen.getByText('There are no accounts with this filter.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Doctors' })).toHaveAttribute('aria-current', 'page')
  })

  it('takes any other ?role= as every account', async () => {
    const asked = accounts()

    await renderDirectory({ role: 'otro' })

    expect(asked[0].get('role')).toBeNull()
  })

  it('shows them page by page, keeping the filter', async () => {
    accounts(
      Array.from({ length: USERS_PAGE_SIZE + 5 }, (_, index) => ({
        ...testAdminUsers[2],
        id: `user-${index}`,
        email: `persona${index}@clinica.test`,
      })),
    )

    await renderDirectory({ role: 'employee', page: '2' })

    const rows = within(screen.getByRole('table', { name: 'Cuentas de recepción' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(5)
    expect(rows[0]).toHaveTextContent(`persona${USERS_PAGE_SIZE}@clinica.test`)
    const pages = screen.getByRole('navigation', { name: 'Páginas de cuentas' })
    expect(within(pages).getByRole('link', { name: 'Anteriores' })).toHaveAttribute(
      'href',
      '/es/admin/users?role=employee',
    )
  })

  it("says so when the accounts can't be read, and still lets the administrator create one", async () => {
    server.use(
      http.get('http://localhost:3000/users', () => HttpResponse.json({}, { status: 500 })),
    )

    await renderDirectory()

    expect(screen.getByText('No pudimos cargar las cuentas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not an administrator', async () => {
    signedIn(testUsers.employee)
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(directory()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(directory()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fadmin%2Fusers;'),
    })
  })

  it('says that the accounts are loading, for screen readers too', () => {
    const { container } = render(<UserDirectoryFallback label="Cargando las cuentas…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando las cuentas…')).toBeInTheDocument()
  })
})
