import { testDoctors } from '@mocks/catalog'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { DoctorSchedule, DoctorScheduleFallback } from './doctor-schedule'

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
  signedIn(testUsers.doctor)
  staffDoctors()
})

const schedule = () => DoctorSchedule({ labels: es.doctorSchedulePage })

const renderSchedule = async () =>
  render(
    <StoreProvider>
      <ToastProvider>{await schedule()}</ToastProvider>
    </StoreProvider>,
  )

describe('DoctorSchedule', () => {
  it("shows the signed-in doctor's schedule, ready to change", async () => {
    const asked: string[] = []
    server.use(
      http.get('http://localhost:3000/doctors/:id/schedule', ({ params }) => {
        asked.push(params.id as string)
        return HttpResponse.json({
          blocks: [{ id: 'block-1', dayOfWeek: 1, start: '09:00', end: '13:00' }],
        })
      }),
    )

    await renderSchedule()

    expect(asked).toEqual([testDoctors[0].id])
    const monday = screen.getByRole('group', { name: 'Lunes' })
    expect(within(monday).getByLabelText('Desde (Lunes, horario 1)')).toHaveValue('09:00')
    expect(screen.getByRole('button', { name: 'Guardar horario' })).toBeInTheDocument()
  })

  it('says so when the account has no doctor profile', async () => {
    staffDoctors(null)

    await renderSchedule()

    expect(screen.getByText('No encontramos tu perfil de médico')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar horario' })).not.toBeInTheDocument()
  })

  it("says so when the API can't answer", async () => {
    server.use(
      http.get('http://localhost:3000/doctors/:id/schedule', () =>
        HttpResponse.json({ error: 'Internal error' }, { status: 500 }),
      ),
    )

    await renderSchedule()

    expect(screen.getByText('No pudimos cargar tu horario')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a doctor', async () => {
    signedIn(testUsers.employee)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(schedule()).rejects.toMatchObject({
        digest: 'NEXT_HTTP_ERROR_FALLBACK;403',
      })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(schedule()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fdoctor%2Fschedule;'),
    })
  })

  it('says that the schedule is loading, for screen readers too', () => {
    const { container } = render(<DoctorScheduleFallback label="Cargando tu horario…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando tu horario…')).toBeInTheDocument()
  })
})
