import { testAppointment } from '@mocks/appointments'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { PatientRecord, PatientRecordFallback } from './patient-record'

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

const { patient } = testAppointment

// The doctor's appointments with the patient (the latest one), and the queries they were asked
const appointmentsWith = (appointments = [testAppointment]) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/appointments', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({ appointments, page: 1, pageSize: 1, total: appointments.length })
    }),
  )
  return asked
}

beforeEach(() => {
  signedIn(testUsers.doctor)
})

const record = (id = patient.id) =>
  PatientRecord({
    locale: 'es',
    labels: es.patientRecordPage,
    fields: es.medicalHistory,
    params: Promise.resolve({ id }),
  })

const renderRecord = async () =>
  render(
    <StoreProvider>
      <ToastProvider>{await record()}</ToastProvider>
    </StoreProvider>,
  )

describe('PatientRecord', () => {
  it('shows who the patient is and their history, ready to change', async () => {
    const asked = appointmentsWith()

    await renderRecord()

    expect(asked[0].get('patientId')).toBe(patient.id)
    expect(asked[0].get('order')).toBe('desc')
    expect(
      screen.getByRole('heading', { name: `${patient.firstName} ${patient.lastName}` }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Actualizados el viernes, 20 de noviembre de 2026 por Ana Garay.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Alergias')).toHaveValue('Polen')
    expect(screen.getByRole('link', { name: 'Volver a mi agenda' })).toHaveAttribute(
      'href',
      '/es/doctor/agenda',
    )
  })

  it('says so when nothing has been recorded yet', async () => {
    appointmentsWith()
    server.use(
      http.get('http://localhost:3000/patients/:id/medical-history', () =>
        HttpResponse.json({ medicalHistory: null }),
      ),
    )

    await renderRecord()

    expect(screen.getByText('Todavía no hay antecedentes registrados.')).toBeInTheDocument()
    expect(screen.getByLabelText('Tipo de sangre')).toHaveValue('')
  })

  it.each([
    ['a patient the doctor has never seen', () => appointmentsWith([])],
    [
      'an id that is no patient’s',
      () =>
        server.use(
          http.get('http://localhost:3000/appointments', () =>
            HttpResponse.json({}, { status: 400 }),
          ),
        ),
    ],
    [
      'a patient the API no longer counts as theirs',
      () => {
        appointmentsWith()
        server.use(
          http.get('http://localhost:3000/patients/:id/medical-history', () =>
            HttpResponse.json({ error: 'Patient not found' }, { status: 404 }),
          ),
        )
      },
    ],
  ])('answers 404 to %s', async (_, answer) => {
    answer()

    await expect(record()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  })

  it.each([
    ['the appointments', 'http://localhost:3000/appointments'],
    ['the history', 'http://localhost:3000/patients/:id/medical-history'],
  ])("says so when %s can't be read", async (_, path) => {
    appointmentsWith()
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))

    await renderRecord()

    expect(screen.getByText('No pudimos cargar el expediente')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a doctor', async () => {
    signedIn(testUsers.employee)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(record()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(record('patient-1')).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fdoctor%2Fpatients%2Fpatient-1;'),
    })
  })

  it('says that the record is loading, for screen readers too', () => {
    const { container } = render(<PatientRecordFallback label="Cargando el expediente…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando el expediente…')).toBeInTheDocument()
  })
})
