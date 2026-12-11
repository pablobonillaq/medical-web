import { testAdminDoctors, testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { AdminDoctorList, AdminDoctorListFallback } from './admin-doctor-list'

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

// What the page asks the API, and the doctors and services it answers
const answers = (list = testAdminDoctors) => {
  const asked: string[] = []
  server.use(
    http.get('http://localhost:3000/doctors', ({ request }) => {
      asked.push(new URL(request.url).search)
      return HttpResponse.json({ doctors: list })
    }),
    http.get('http://localhost:3000/services', ({ request }) => {
      asked.push(new URL(request.url).search)
      return HttpResponse.json({ services: testAdminServices })
    }),
  )
  return asked
}

beforeEach(() => {
  signedIn(testUsers.admin)
})

const list = (dictionary = es) =>
  AdminDoctorList({
    locale: dictionary === es ? 'es' : 'en',
    labels: dictionary.adminDoctorsPage,
  })

const renderList = async (dictionary = es) =>
  render(
    <StoreProvider>
      <ToastProvider>{await list(dictionary)}</ToastProvider>
    </StoreProvider>,
  )

describe('AdminDoctorList', () => {
  it('lists every doctor, also those whose account is off, and the form to add more', async () => {
    const asked = answers()

    await renderList()

    expect(asked).toEqual(['?includeInactive=true', '?includeInactive=true'])
    const rows = within(screen.getByRole('table', { name: 'Médicos de la clínica' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent(
      'Ana GarayMedicina general12345678Consulta generaldra.garay@clinica.testActiva',
    )
    expect(rows[1]).toHaveTextContent('Consulta general, Ultrasonido')
    expect(rows[2]).toHaveTextContent(
      'Sara VelaPediatría2468135Ningunodra.vela@clinica.testDesactivada',
    )
    expect(within(rows[2]).getByRole('button', { name: 'Servicios de Sara Vela' })).toBeVisible()
    // Activation lives with the accounts
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute(
      'href',
      '/es/admin/users?role=doctor',
    )
    // The catalog is in Spanish: in Spanish pages, no lang to say so
    expect(within(rows[0]).getByText('Medicina general')).not.toHaveAttribute('lang')
    expect(screen.getByRole('heading', { level: 2, name: 'Agregar un médico' })).toBeInTheDocument()
  })

  it('offers only the services the clinic offers now', async () => {
    const user = userEvent.setup()
    answers()
    await renderList()

    await user.click(screen.getByRole('button', { name: 'Servicios de Ana Garay' }))

    const dialog = screen.getByRole('dialog', { name: 'Servicios de Ana Garay' })
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(
      testAdminServices.filter(({ active }) => active).length,
    )
    expect(within(dialog).queryByRole('checkbox', { name: 'Rayos X' })).not.toBeInTheDocument()
  })

  it('marks the Spanish catalog with lang on the pages in other languages', async () => {
    answers()

    await renderList(en)

    expect(screen.getByText('Medicina general')).toHaveAttribute('lang', 'es')
    expect(screen.getByText('Consulta general, Ultrasonido')).toHaveAttribute('lang', 'es')
  })

  it('says when there are no doctors yet', async () => {
    answers([])

    await renderList()

    expect(screen.getByText('Todavía no hay médicos.')).toBeInTheDocument()
  })

  it("says so when the doctors can't be read, and still lets the administrator add one", async () => {
    answers()
    server.use(
      http.get('http://localhost:3000/doctors', () => HttpResponse.json({}, { status: 500 })),
    )

    await renderList()

    expect(screen.getByText('No pudimos cargar a los médicos')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar médico' })).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not an administrator', async () => {
    signedIn(testUsers.doctor)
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
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fadmin%2Fdoctors;'),
    })
  })

  it('says that the doctors are loading, for screen readers too', () => {
    const { container } = render(<AdminDoctorListFallback label="Cargando a los médicos…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando a los médicos…')).toBeInTheDocument()
  })
})
