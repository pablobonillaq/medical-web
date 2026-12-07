import { testAppointment } from '@mocks/appointments'
import { testDoctors } from '@mocks/catalog'
import { testAttachmentPage, testNotePage } from '@mocks/medical-records'
import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Appointment } from '@/appointments/types'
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

// The doctor's appointments with the patient, the latest first: one to come, one cancelled, one
// that took place without a note, and the one Luis Ruiz's note is for
const upcoming: Appointment = {
  ...testAppointment,
  id: 'appointment-upcoming',
  startsAt: '2026-12-10T15:00:00.000Z',
}
const cancelled: Appointment = {
  ...testAppointment,
  id: 'appointment-cancelled',
  status: 'cancelled',
  startsAt: '2026-12-02T15:00:00.000Z',
}
const completed: Appointment = {
  ...testAppointment,
  id: 'appointment-completed',
  status: 'completed',
  startsAt: '2026-11-30T16:00:00.000Z',
}

// The appointments the API answers, and the queries they were asked
const appointmentsWith = (appointments = [upcoming, cancelled, completed, testAppointment]) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/appointments', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({ appointments, page: 1, pageSize: 100, total: appointments.length })
    }),
  )
  return asked
}

// The notes the API answers, and the pages it was asked
const notesAnswer = (page = testNotePage) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/patients/:id/notes', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json(page)
    }),
  )
  return asked
}

beforeEach(() => {
  // December 4, 2026. Only the clock: the requests still run
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T18:00:00.000Z'))
  signedIn(testUsers.doctor)
  // GET /doctors as the staff sees it: Ana Garay is the signed-in doctor
  server.use(
    http.get('http://localhost:3000/doctors', () =>
      HttpResponse.json({
        doctors: testDoctors.map((doctor, i) => ({
          ...doctor,
          userId: i === 0 ? testUsers.doctor.id : `user-${i}`,
        })),
      }),
    ),
  )
})

afterEach(() => {
  vi.useRealTimers()
})

const record = (id = patient.id, query: Record<string, string> = {}) =>
  PatientRecord({
    locale: 'es',
    labels: es.patientRecordPage,
    fields: es.medicalHistory,
    notesLabels: es.clinicalNotes,
    filesLabels: es.attachments,
    roles: es.account.roles,
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  })

const renderRecord = async (query: Record<string, string> = {}) =>
  render(
    <StoreProvider>
      <ToastProvider>{await record(patient.id, query)}</ToastProvider>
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

  it('shows the notes in words: when, by whom, for which appointment and their corrections', async () => {
    appointmentsWith()
    const asked = notesAnswer()

    await renderRecord()

    expect(asked[0].get('page')).toBe('1')
    expect(asked[0].get('pageSize')).toBe('10')
    const notes = screen.getByRole('region', { name: 'Notas anteriores' })
    const [own, others] = within(notes).getAllByRole('article')
    expect(own).toHaveAccessibleName('martes, 1 de diciembre de 2026, 11:10')
    expect(own).toHaveTextContent('Ana Garay, Medicina general')
    expect(others).toHaveTextContent('Luis Ruiz, Radiología')
    expect(others).toHaveTextContent('De la cita del jueves, 26 de noviembre de 2026, 9:00.')
    expect(others).toHaveTextContent(
      'Corregida el viernes, 27 de noviembre de 2026, 10:00. Motivo: El control es en 12 meses',
    )
    expect(others).toHaveTextContent('Control en 12 meses.')
    expect(
      within(others).getByText('Original del jueves, 26 de noviembre de 2026, 9:40'),
    ).toBeInTheDocument()
    // Only who wrote a note corrects it
    expect(within(own).getByRole('button', { name: /^Corregir/ })).toBeInTheDocument()
    expect(within(others).queryByRole('button')).not.toBeInTheDocument()
  })

  it('lists the earlier versions of a note corrected twice, the newest first', async () => {
    appointmentsWith()
    const [, corrected] = testNotePage.notes
    const [first] = corrected.amendments
    const second = {
      ...first,
      id: 'note-second-correction',
      amendmentReason: 'Faltaba el estudio de control',
      plan: 'Control en 12 meses, con ultrasonido.',
      createdAt: '2026-11-28T16:00:00.000Z',
    }
    notesAnswer({ ...testNotePage, notes: [{ ...corrected, amendments: [first, second] }] })

    await renderRecord()

    const note = screen.getByRole('article')
    expect(note).toHaveTextContent(
      'Corregida el sábado, 28 de noviembre de 2026, 10:00. Motivo: Faltaba el estudio de control',
    )
    expect(within(note).getByText('Versiones anteriores (2)')).toBeInTheDocument()
    expect(
      within(note)
        .getAllByRole('heading', { level: 5 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'Corrección del viernes, 27 de noviembre de 2026, 10:00. Motivo: El control es en 12 meses',
      'Original del jueves, 26 de noviembre de 2026, 9:40',
    ])
  })

  it('offers only the appointments that took place and have no note yet', async () => {
    appointmentsWith()

    await renderRecord()

    const appointment = screen.getByLabelText('Cita')
    expect(
      within(appointment)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Sin cita', 'lunes, 30 de noviembre de 2026, 10:00'])
  })

  it('says a note is for an earlier appointment when it is not among the ones read', async () => {
    appointmentsWith([completed])

    await renderRecord()

    expect(screen.getAllByRole('article')[1]).toHaveTextContent('De una cita anterior.')
  })

  it('reads the page of notes in the URL, and links to the others', async () => {
    appointmentsWith()
    const asked = notesAnswer({ ...testNotePage, page: 2, total: 25 })

    await renderRecord({ page: '2' })

    expect(asked[0].get('page')).toBe('2')
    const pages = screen.getByRole('navigation', { name: 'Páginas de las notas' })
    expect(within(pages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      `/es/doctor/patients/${patient.id}`,
    )
    expect(within(pages).getByRole('link', { name: 'Más antiguas' })).toHaveAttribute(
      'href',
      `/es/doctor/patients/${patient.id}?page=3`,
    )
  })

  it('shows every file, the voided ones too, to download, review and void', async () => {
    appointmentsWith()
    let asked: URLSearchParams | undefined
    server.use(
      http.get('http://localhost:3000/patients/:id/attachments', ({ request }) => {
        asked = new URL(request.url).searchParams
        return HttpResponse.json(testAttachmentPage)
      }),
    )

    await renderRecord()

    expect(asked?.get('includeVoided')).toBe('true')
    expect(asked?.get('pageSize')).toBe('10')
    const files = screen.getByRole('region', { name: 'Archivos del expediente' })
    const [pending, reviewed] = within(files).getAllByRole('listitem')
    expect(pending).toHaveTextContent('biometria.pdf')
    expect(pending).toHaveTextContent('Por revisar')
    expect(pending).toHaveTextContent('Subido por Paciente')
    expect(within(pending).getByRole('link', { name: 'Descargar biometria.pdf' })).toHaveAttribute(
      'href',
      `/api/patients/${patient.id}/attachments/${testAttachmentPage.attachments[0].id}/download`,
    )
    expect(
      within(pending).getByRole('button', { name: 'Marcar como revisado biometria.pdf' }),
    ).toBeInTheDocument()
    expect(reviewed).toHaveTextContent('Subido por Luis Ruiz')
    expect(within(reviewed).queryByRole('button', { name: /^Marcar/ })).not.toBeInTheDocument()
    expect(within(reviewed).getByRole('button', { name: /^Anular/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Subir un archivo' })).toBeInTheDocument()
  })

  it('keeps the page of each list when going through the other', async () => {
    appointmentsWith()
    notesAnswer({ ...testNotePage, page: 2, total: 25 })
    server.use(
      http.get('http://localhost:3000/patients/:id/attachments', () =>
        HttpResponse.json({ ...testAttachmentPage, page: 2, total: 25 }),
      ),
    )

    await renderRecord({ page: '2', files: '2' })

    const notePages = screen.getByRole('navigation', { name: 'Páginas de las notas' })
    expect(within(notePages).getByRole('link', { name: 'Más antiguas' })).toHaveAttribute(
      'href',
      `/es/doctor/patients/${patient.id}?files=2&page=3`,
    )
    const filePages = screen.getByRole('navigation', { name: 'Páginas de los archivos' })
    expect(within(filePages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      `/es/doctor/patients/${patient.id}?page=2`,
    )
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
    ['the notes', 'http://localhost:3000/patients/:id/notes'],
    ['the files', 'http://localhost:3000/patients/:id/attachments'],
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
