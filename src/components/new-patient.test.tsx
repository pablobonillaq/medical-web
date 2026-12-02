import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { NewPatient, NewPatientFallback } from './new-patient'

// Outside a Next.js request: the session, the language and the router are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: () => {} }),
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

const newPatient = () => NewPatient({ locale: 'es', labels: es.newPatientPage })

describe('NewPatient', () => {
  it('shows the form to the front desk', async () => {
    signedIn(testUsers.employee)

    render(
      <StoreProvider>
        <ToastProvider>{await newPatient()}</ToastProvider>
      </StoreProvider>,
    )

    expect(screen.getByRole('button', { name: 'Registrar paciente' })).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not from the front desk', async () => {
    signedIn(testUsers.patient)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(newPatient()).rejects.toMatchObject({
        digest: 'NEXT_HTTP_ERROR_FALLBACK;403',
      })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(newPatient()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Ffront-desk%2Fpatients%2Fnew;'),
    })
  })

  it('says that the form is loading, for screen readers too', () => {
    const { container } = render(<NewPatientFallback label="Cargando…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando…')).toBeInTheDocument()
  })
})
