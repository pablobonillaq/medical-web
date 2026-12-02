import { server } from '@mocks/node'
import { testWalkIn } from '@mocks/patients'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { BookForPatient } from './book-for-patient'

// Outside a Next.js request: the session, the language, the cache, the router and <Form> are
// set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))
vi.mock('next/form', () => ({ default: (props: object) => <form {...props} /> }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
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

const book = (id = testWalkIn.id) =>
  BookForPatient({
    locale: 'es',
    labels: es.bookingPage,
    page: es.bookForPatientPage,
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({}),
  })

describe('BookForPatient', () => {
  it('shows for whom the front desk books, the steps and the way back to the file', async () => {
    render(
      <StoreProvider>
        <ToastProvider>{await book()}</ToastProvider>
      </StoreProvider>,
    )

    expect(screen.getByText('Para Ramón Ortega Salas.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '1. Servicio' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testWalkIn.id}`,
    )
  })

  it('answers 404 to an id that is no patient', async () => {
    server.use(http.get('*/patients/:id', () => HttpResponse.json({}, { status: 404 })))

    await expect(book('nadie')).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  })

  it('explains that the patient could not be loaded when the API fails', async () => {
    server.use(http.get('*/patients/:id', () => HttpResponse.error()))

    render(await book())

    expect(screen.getByText('No pudimos cargar al paciente')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not from the front desk', async () => {
    signedIn(testUsers.patient)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(book()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(book()).rejects.toMatchObject({
      digest: expect.stringContaining(
        `;/es/login?next=%2Fes%2Ffront-desk%2Fpatients%2F${testWalkIn.id}%2Fbook;`,
      ),
    })
  })
})
