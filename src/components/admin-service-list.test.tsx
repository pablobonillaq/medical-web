import { testAdminServices } from '@mocks/admin'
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
import { AdminServiceList, AdminServiceListFallback } from './admin-service-list'

// Outside a Next.js request: the session, the language, the router and the Server Actions are
// set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {} }),
}))
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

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

// What the page asks the API, and the services it answers
const services = (list = testAdminServices) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/services', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({ services: list })
    }),
  )
  return asked
}

const list = (dictionary = es) =>
  AdminServiceList({
    locale: dictionary === es ? 'es' : 'en',
    labels: dictionary.adminServicesPage,
  })

const renderList = async (dictionary = es) =>
  render(
    <StoreProvider>
      <ToastProvider>{await list(dictionary)}</ToastProvider>
    </StoreProvider>,
  )

describe('AdminServiceList', () => {
  it('lists every service, also those no longer offered, and the form to add more', async () => {
    const asked = services()

    await renderList()

    expect(asked[0].get('includeInactive')).toBe('true')
    const rows = within(screen.getByRole('table', { name: 'Servicios de la clínica' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent(
      'Consulta generalValoración médica de primera vez o de seguimiento.30 minSe ofrece',
    )
    expect(rows[2]).toHaveTextContent('Rayos X15 minNo se ofrece')
    expect(within(rows[2]).getByRole('button', { name: 'Ofrecer de nuevo Rayos X' })).toBeVisible()
    // The catalog is in Spanish: in Spanish pages, no lang to say so
    expect(
      within(rows[0]).getByText('Consulta general', { selector: 'th > span' }),
    ).not.toHaveAttribute('lang')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Agregar un servicio' }),
    ).toBeInTheDocument()
  })

  it('marks the Spanish catalog with lang on the pages in other languages', async () => {
    services()

    await renderList(en)

    expect(screen.getByText('Consulta general', { selector: 'th > span' })).toHaveAttribute(
      'lang',
      'es',
    )
    expect(
      screen.getByText('Valoración médica de primera vez o de seguimiento.', {
        selector: 'th > p',
      }),
    ).toHaveAttribute('lang', 'es')
  })

  it('says when there are no services yet', async () => {
    services([])

    await renderList()

    expect(screen.getByText('Todavía no hay servicios.')).toBeInTheDocument()
  })

  it("says so when the services can't be read, and still lets the administrator add one", async () => {
    server.use(
      http.get('http://localhost:3000/services', () => HttpResponse.json({}, { status: 500 })),
    )

    await renderList()

    expect(screen.getByText('No pudimos cargar los servicios')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar servicio' })).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not an administrator', async () => {
    signedIn(testUsers.employee)
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(list()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(list()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fadmin%2Fservices;'),
    })
  })

  it('says that the services are loading, for screen readers too', () => {
    const { container } = render(<AdminServiceListFallback label="Cargando los servicios…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando los servicios…')).toBeInTheDocument()
  })
})
