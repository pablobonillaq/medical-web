import { testAppointment } from '@mocks/appointments'
import { server } from '@mocks/node'
import { testProfile, testWalkIn } from '@mocks/patients'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Appointment } from '@/appointments/types'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { PAST_PAGE_SIZE, PatientFile, PatientFileFallback } from './patient-file'

// Outside a Next.js request: the session, the language of the URL and the router are set by hand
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
  // Only the clock, for the age: the requests still run
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-26T18:00:00.000Z'))
  signedIn(testUsers.employee)
})

afterEach(() => {
  vi.useRealTimers()
})

const past: Appointment = {
  ...testAppointment,
  id: '0190a7b2-4444-7000-8000-000000000002',
  status: 'completed',
  startsAt: '2026-10-05T16:30:00.000Z',
}

// The API answers the upcoming appointments (from=) and the past ones (to=) apart
const appointments = (
  upcoming: Appointment[],
  pastOnes: Appointment[],
  total = pastOnes.length,
) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/appointments', ({ request }) => {
      const query = new URL(request.url).searchParams
      asked.push(query)
      return query.has('from')
        ? HttpResponse.json({
            appointments: upcoming,
            page: 1,
            pageSize: 100,
            total: upcoming.length,
          })
        : HttpResponse.json({ appointments: pastOnes, page: 1, pageSize: PAST_PAGE_SIZE, total })
    }),
  )
  return asked
}

const file = (id = testWalkIn.id, query: Record<string, string> = {}) =>
  PatientFile({
    locale: 'es',
    labels: es.patientPage,
    statuses: es.appointmentPage.statuses,
    files: es.attachments,
    roles: es.account.roles,
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  })

// The file has forms that change things: the store and the toasts are there, as on the page
const renderFile = async (id?: string, query?: Record<string, string>) =>
  render(
    <StoreProvider>
      <ToastProvider>{await file(id, query)}</ToastProvider>
    </StoreProvider>,
  )

// What the file says next to a term: "Teléfono", "Recordatorios"
const detail = (term: string) => screen.getByText(term).nextElementSibling

describe('PatientFile', () => {
  it('shows who the patient is and how to reach them', async () => {
    appointments([], [])

    await renderFile()

    expect(screen.getByRole('region', { name: 'Ramón Ortega Salas' })).toBeInTheDocument()
    expect(detail('Fecha de nacimiento')).toHaveTextContent('14 de marzo de 1958 (68 años)')
    expect(detail('Teléfono')).toHaveTextContent('+525587654321')
    expect(detail('Cuenta en línea')).toHaveTextContent('No tiene: la registró recepción')
    expect(detail('Correo para recordatorios')).toHaveTextContent('No tiene')
    expect(detail('Recordatorios')).toHaveTextContent('No quiere recordatorios')
    expect(screen.getByRole('link', { name: 'Agendar cita' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testWalkIn.id}/book`,
    )
    expect(screen.getByRole('link', { name: 'Volver a pacientes' })).toHaveAttribute(
      'href',
      '/es/front-desk/patients',
    )
  })

  it('shows the account and the reminders of a patient who signed up', async () => {
    appointments([], [])
    server.use(
      http.get('*/patients/:id', () =>
        HttpResponse.json({
          patient: {
            ...testProfile,
            contactEmail: 'luz.trabajo@test.com',
            whatsappOptIn: true,
            hasAccount: true,
          },
        }),
      ),
    )

    await renderFile(testProfile.id)

    expect(detail('Cuenta en línea')).toHaveTextContent('paciente@test.com')
    expect(detail('Correo para recordatorios')).toHaveTextContent('luz.trabajo@test.com')
    expect(detail('Recordatorios')).toHaveTextContent('Correo y WhatsApp')
  })

  it('counts the years until the last birthday, a single one in the singular', async () => {
    appointments([], [])
    server.use(
      http.get('*/patients/:id', () =>
        HttpResponse.json({ patient: { ...testWalkIn, birthDate: '2024-12-01' } }),
      ),
    )

    await renderFile()

    expect(detail('Fecha de nacimiento')).toHaveTextContent('(1 año)')
  })

  it("lists the patient's upcoming and past appointments", async () => {
    const asked = appointments([testAppointment], [past])

    await renderFile()

    expect(asked.map((query) => query.get('patientId'))).toEqual([testWalkIn.id, testWalkIn.id])
    const upcoming = screen.getByRole('region', { name: 'Próximas citas' })
    const card = within(upcoming).getByRole('heading', { level: 3 })
    expect(card).toHaveTextContent('jueves, 26 de noviembre de 2026, 9:00')
    expect(within(card).queryByRole('link')).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Citas anteriores' })).getByRole('listitem'),
    ).toHaveTextContent('Atendida')
  })

  it('says so when there are no appointments, and pages through the past ones', async () => {
    const asked = appointments([], [past], PAST_PAGE_SIZE * 2)

    await renderFile(testWalkIn.id, { page: '2' })

    expect(screen.getByText('No tiene citas próximas.')).toBeInTheDocument()
    expect(asked.find((query) => query.has('to'))?.get('page')).toBe('2')
    const pages = screen.getByRole('navigation', { name: 'Páginas de las citas anteriores' })
    expect(within(pages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testWalkIn.id}`,
    )
  })

  it('says so when there are no past appointments', async () => {
    appointments([testAppointment], [])

    await renderFile()

    expect(screen.getByText('No tiene citas anteriores.')).toBeInTheDocument()
  })

  it('shows the files the front desk uploaded, to upload more but never to open them', async () => {
    appointments([], [])

    await renderFile()

    const files = screen.getByRole('region', { name: 'Archivos' })
    expect(within(files).getByLabelText(/^Archivo/)).toHaveAttribute('type', 'file')
    expect(within(files).getByText('biometria.pdf')).toBeInTheDocument()
    expect(within(files).queryByRole('link', { name: /^Descargar/ })).not.toBeInTheDocument()
    expect(within(files).queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument()
  })

  it('says so when the front desk has uploaded no files, and keeps the pages of both lists', async () => {
    appointments([], [past], 25)
    let asked: URLSearchParams | undefined
    server.use(
      http.get('http://localhost:3000/patients/:id/attachments', ({ request }) => {
        asked = new URL(request.url).searchParams
        return HttpResponse.json({ attachments: [], page: 3, pageSize: 10, total: 30 })
      }),
    )

    await renderFile(testWalkIn.id, { page: '2', files: '3' })

    expect(asked?.get('page')).toBe('3')
    expect(
      screen.getByText('Recepción no ha subido archivos de este paciente.'),
    ).toBeInTheDocument()
    const filePages = screen.getByRole('navigation', { name: 'Páginas de los archivos' })
    expect(within(filePages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testWalkIn.id}?page=2&files=2`,
    )
    const pastPages = screen.getByRole('navigation', { name: 'Páginas de las citas anteriores' })
    expect(within(pastPages).getByRole('link', { name: 'Más antiguas' })).toHaveAttribute(
      'href',
      `/es/front-desk/patients/${testWalkIn.id}?files=3&page=3`,
    )
  })

  it('answers 404 to an id that is no patient, without asking for appointments', async () => {
    const asked = appointments([], [])
    server.use(http.get('*/patients/:id', () => HttpResponse.json({}, { status: 404 })))

    await expect(file('nadie')).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
    expect(asked).toHaveLength(0)
  })

  it.each([
    ['the patient', '*/patients/:id'],
    ['the appointments', '*/appointments'],
    ['the files', '*/patients/:id/attachments'],
  ])('explains that the file could not be loaded when %s fail', async (_, path) => {
    appointments([], [])
    server.use(http.get(path, () => HttpResponse.error()))

    await renderFile()

    expect(screen.getByText('No pudimos cargar la ficha')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not from the front desk', async () => {
    signedIn(testUsers.patient)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(file()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(file()).rejects.toMatchObject({
      digest: expect.stringContaining(
        `;/es/login?next=%2Fes%2Ffront-desk%2Fpatients%2F${testWalkIn.id};`,
      ),
    })
  })

  it('says that the file is loading, for screen readers too', () => {
    const { container } = render(<PatientFileFallback label="Cargando la ficha…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando la ficha…')).toBeInTheDocument()
  })
})
