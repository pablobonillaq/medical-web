import { testAppointment } from '@mocks/appointments'
import { testDoctors } from '@mocks/catalog'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Appointment } from '@/appointments/types'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { AgendaDay, AgendaDayFallback } from './agenda-day'

// Outside a Next.js request: the session, the language, the cache, the router and <Form> are
// set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))
vi.mock('next/form', () => ({ default: (props: object) => <form {...props} /> }))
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
  // The morning of the test appointment (November 26, 2026, 9:00 at the clinic). Only the clock:
  // the requests still run
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-26T14:00:00.000Z'))
  signedIn(testUsers.employee)
})

afterEach(() => {
  vi.useRealTimers()
})

// An appointment that already started that day, for another patient
const started: Appointment = {
  ...testAppointment,
  id: '0190a7b2-4444-7000-8000-000000000003',
  status: 'confirmed',
  startsAt: '2026-11-26T13:30:00.000Z',
  patient: { id: 'patient-2', firstName: 'Elena', lastName: 'Quiroga', phone: '+525544332211' },
}

// The agenda the API answers, and the queries it was asked
const agenda = (appointments: Appointment[]) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/appointments', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({
        appointments,
        page: 1,
        pageSize: 100,
        total: appointments.length,
      })
    }),
  )
  return asked
}

const day = (
  query: Record<string, string> = {},
  locale: 'es' | 'en' = 'es',
  role: 'employee' | 'doctor' = 'employee',
) =>
  AgendaDay({
    locale,
    labels: locale === 'es' ? es.agendaPage : en.agendaPage,
    statuses: (locale === 'es' ? es : en).appointmentPage.statuses,
    searchParams: Promise.resolve(query),
    role,
  })

const renderDay = async (...args: Parameters<typeof day>) =>
  render(
    <StoreProvider>
      <ToastProvider>{await day(...args)}</ToastProvider>
    </StoreProvider>,
  )

// The text of each cell of a row, its header included
const texts = (row: HTMLElement) =>
  [...within(row).getAllByRole('rowheader'), ...within(row).getAllByRole('cell')].map(
    (cell) => cell.textContent,
  )

describe('AgendaDay', () => {
  it("shows today's appointments, earliest first, with what the front desk may do", async () => {
    const asked = agenda([started, testAppointment])

    await renderDay()

    expect(Object.fromEntries(asked[0])).toEqual({
      from: '2026-11-26T06:00:00.000Z',
      to: '2026-11-27T06:00:00.000Z',
      order: 'asc',
      pageSize: '100',
    })
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-11-26')
    expect(screen.getByText('2 citas')).toHaveAttribute('role', 'status')
    const table = screen.getByRole('table', {
      name: 'Citas del jueves, 26 de noviembre de 2026',
    })
    expect(table).toHaveAccessibleDescription('Horas de la clínica, en la Ciudad de México.')
    const [, early, later] = within(table).getAllByRole('row')
    expect(texts(early).slice(0, 4)).toEqual([
      '7:30',
      'Elena Quiroga',
      'Ultrasonido · Luis Ruiz',
      'Confirmada',
    ])
    expect(within(early).getByRole('link', { name: 'Elena Quiroga' })).toHaveAttribute(
      'href',
      '/es/front-desk/patients/patient-2',
    )
    // Started: its attendance; not started yet: it can be confirmed
    expect(within(early).getByRole('button', { name: /^Asistió/ })).toBeInTheDocument()
    expect(within(later).getByRole('button', { name: /^Confirmar/ })).toBeInTheDocument()
  })

  it('shows the day and the doctor of the URL, and links to the days around it', async () => {
    const asked = agenda([testAppointment])
    const [, ruiz] = testDoctors

    await renderDay({ date: '2026-12-31', doctor: ruiz.id })

    expect(asked[0].get('from')).toBe('2026-12-31T06:00:00.000Z')
    expect(asked[0].get('doctorId')).toBe(ruiz.id)
    expect(screen.getByLabelText('Médico')).toHaveValue(ruiz.id)
    const days = screen.getByRole('navigation', { name: 'Otros días' })
    expect(within(days).getByRole('link', { name: 'Día anterior' })).toHaveAttribute(
      'href',
      `/es/front-desk/agenda?date=2026-12-30&doctor=${ruiz.id}`,
    )
    expect(within(days).getByRole('link', { name: 'Día siguiente' })).toHaveAttribute(
      'href',
      '/es/front-desk/agenda?date=2027-01-01&doctor=' + ruiz.id,
    )
  })

  it.each(['2026-02-31', '2026-13-45'])(
    'ignores a date that is not one (%s), and a doctor who is not the clinic’s',
    async (date) => {
      const asked = agenda([])

      await renderDay({ date, doctor: 'nadie' })

      expect(asked[0].get('from')).toBe('2026-11-26T06:00:00.000Z')
      expect(asked[0].has('doctorId')).toBe(false)
      expect(screen.getByLabelText('Médico')).toHaveValue('')
      expect(screen.getByText('No hay citas este día.')).toBeInTheDocument()
      expect(screen.getByText('0 citas')).toHaveAttribute('role', 'status')
    },
  )

  it('counts a single appointment in the singular, in each language', async () => {
    agenda([testAppointment])

    await renderDay({}, 'en')

    expect(screen.getByText('1 appointment')).toHaveAttribute('role', 'status')
    expect(screen.getByRole('table', { name: 'Appointments on Thursday, November 26, 2026' }))
  })

  it('shows the agenda of every doctor when the doctors could not be loaded', async () => {
    agenda([testAppointment])
    server.use(http.get('*/doctors', () => HttpResponse.error()))

    await renderDay()

    expect(screen.queryByLabelText('Médico')).not.toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('explains that the agenda could not be loaded when the API fails', async () => {
    server.use(http.get('*/appointments', () => HttpResponse.error()))

    await renderDay()

    expect(screen.getByText('No pudimos cargar la agenda')).toBeInTheDocument()
  })

  it('shows a doctor their own day: no choice of doctor, no files, only the attendance', async () => {
    signedIn(testUsers.doctor)
    const asked = agenda([started, testAppointment])
    let doctorsAsked = false
    server.use(
      http.get('*/doctors', () => {
        doctorsAsked = true
        return HttpResponse.json({ doctors: testDoctors })
      }),
    )

    await renderDay({ doctor: testDoctors[0].id }, 'es', 'doctor')

    expect(asked[0].has('doctorId')).toBe(false)
    expect(doctorsAsked).toBe(false)
    expect(screen.queryByLabelText('Médico')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Fecha').closest('form')).toHaveAttribute(
      'action',
      '/es/doctor/agenda',
    )
    const [, early, later] = screen.getAllByRole('row')
    expect(within(early).queryByRole('link')).not.toBeInTheDocument()
    expect(within(early).getByRole('cell', { name: 'Elena Quiroga' })).toBeInTheDocument()
    expect(within(early).getByRole('button', { name: /^Asistió/ })).toBeInTheDocument()
    // Not started yet: confirming is for the patient and the front desk
    expect(within(later).queryByRole('button')).not.toBeInTheDocument()
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(day()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Ffront-desk%2Fagenda;'),
    })
  })

  it('says that the agenda is loading, for screen readers too', () => {
    const { container } = render(<AgendaDayFallback label="Cargando la agenda…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando la agenda…')).toBeInTheDocument()
  })
})
