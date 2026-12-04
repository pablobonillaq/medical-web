import { testDoctors } from '@mocks/catalog'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { DoctorTimeOff, DoctorTimeOffFallback } from './doctor-time-off'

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

// GET /doctors as the staff sees it: with the account of each doctor. Ana Garay is the
// signed-in doctor's
const staffDoctors = (ofAna: string | null = testUsers.doctor.id) =>
  server.use(
    http.get('http://localhost:3000/doctors', () =>
      HttpResponse.json({
        doctors: testDoctors.map((doctor, i) => ({
          ...doctor,
          userId: i === 0 && ofAna ? ofAna : `user-${i}`,
        })),
      }),
    ),
  )

beforeEach(() => {
  // December 4, 2026 at the clinic. Only the clock: the requests still run
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T18:00:00.000Z'))
  signedIn(testUsers.doctor)
  staffDoctors()
})

afterEach(() => {
  vi.useRealTimers()
})

const timeOff = () => DoctorTimeOff({ locale: 'es', labels: es.doctorTimeOffPage })

const renderTimeOff = async () =>
  render(
    <StoreProvider>
      <ToastProvider>{await timeOff()}</ToastProvider>
    </StoreProvider>,
  )

describe('DoctorTimeOff', () => {
  it("shows the signed-in doctor's upcoming time off, in words, and the form to add more", async () => {
    const asked: string[] = []
    server.use(
      http.get('http://localhost:3000/doctors/:id/time-off', ({ params }) => {
        asked.push(params.id as string)
        return HttpResponse.json({
          timeOff: [
            {
              id: 'time-off-1',
              startsAt: '2026-12-21T06:00:00.000Z',
              endsAt: '2026-12-26T06:00:00.000Z',
              reason: 'Vacaciones',
            },
          ],
        })
      }),
    )

    await renderTimeOff()

    expect(asked).toEqual([testDoctors[0].id])
    const upcoming = screen.getByRole('region', { name: 'Próximos días libres' })
    expect(within(upcoming).getByRole('listitem')).toHaveTextContent(
      'Del lunes, 21 de diciembre de 2026 al viernes, 25 de diciembre de 2026',
    )
    const add = screen.getByRole('region', { name: 'Agregar días libres' })
    // Today at the clinic, decided on the server
    expect(within(add).getByLabelText('Primer día')).toHaveAttribute('min', '2026-12-04')
  })

  it('says so when the account has no doctor profile', async () => {
    staffDoctors(null)

    await renderTimeOff()

    expect(screen.getByText('No encontramos tu perfil de médico')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agregar días libres' })).not.toBeInTheDocument()
  })

  it("says so when the API can't answer", async () => {
    server.use(
      http.get('http://localhost:3000/doctors/:id/time-off', () =>
        HttpResponse.json({ error: 'Internal error' }, { status: 500 }),
      ),
    )

    await renderTimeOff()

    expect(screen.getByText('No pudimos cargar tus días libres')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a doctor', async () => {
    signedIn(testUsers.employee)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(timeOff()).rejects.toMatchObject({
        digest: 'NEXT_HTTP_ERROR_FALLBACK;403',
      })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(timeOff()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fdoctor%2Ftime-off;'),
    })
  })

  it('says that the time off is loading, for screen readers too', () => {
    const { container } = render(<DoctorTimeOffFallback label="Cargando tus días libres…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando tus días libres…')).toBeInTheDocument()
  })
})
