import { testAuditLog, testPatientId } from '@mocks/admin'
import { server } from '@mocks/node'
import { testWalkIn } from '@mocks/patients'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { es } from '@/i18n/dictionaries/es'
import { AuditLogList, AuditLogListFallback } from './audit-log-list'

// Outside a Next.js request: the session and the language are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))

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

// What the page asks the API for the log, and the entries it answers. The patients: Ramón Ortega
// Salas for the fictitious id; the other one fails
const answers = (entries = testAuditLog, total = entries.length) => {
  const asked: URLSearchParams[] = []
  server.use(
    http.get('http://localhost:3000/audit-logs', ({ request }) => {
      asked.push(new URL(request.url).searchParams)
      return HttpResponse.json({ entries, page: 1, pageSize: 20, total })
    }),
    http.get('http://localhost:3000/patients/:id', ({ params }) =>
      params.id === testPatientId
        ? HttpResponse.json({ patient: { ...testWalkIn, id: testPatientId } })
        : HttpResponse.json({}, { status: 500 }),
    ),
  )
  return asked
}

beforeEach(() => {
  signedIn(testUsers.admin)
})

const list = (query: Record<string, string> = {}) =>
  AuditLogList({
    locale: 'es',
    labels: es.auditLogPage,
    roles: es.account.roles,
    searchParams: Promise.resolve(query),
  })

const renderList = async (query?: Record<string, string>) => render(await list(query))

describe('AuditLogList', () => {
  it('lists who did what to whose record, the newest first, at the clinic', async () => {
    const asked = answers()

    await renderList()

    expect(asked[0].toString()).toBe('page=1&pageSize=20')
    const rows = within(screen.getByRole('table', { name: 'Accesos a los expedientes' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveTextContent(
      '20 nov 2026, 10:20Ana GarayMédico · IP 127.0.0.1Solo sus registros de Ana GarayCreó una nota clínicaRamón Ortega SalasSolo sus registros de Ramón Ortega Salas',
    )
    expect(rows[3]).toHaveTextContent('recepcion@clinica.testRecepción')
    expect(within(rows[3]).getByText('Intentó abrir una nota clínica sin permiso')).toHaveClass(
      'text-danger',
    )
    // A patient the API no longer gives, and an entry without IP
    expect(rows[0]).toHaveTextContent('Paciente no disponible')
    expect(rows[0]).not.toHaveTextContent('IP')
    expect(screen.getByRole('table')).toHaveAccessibleDescription('Horas de la Ciudad de México.')
  })

  it('links to the records of one person and one patient, keeping the other filters', async () => {
    answers()

    await renderList({ action: 'read' })

    const [, , history] = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(
      within(history).getByRole('link', { name: 'Solo sus registros de Ana Garay' }),
    ).toHaveAttribute('href', `/es/admin/audit?action=read&actorId=${testUsers.doctor.id}`)
    expect(
      within(history).getByRole('link', { name: 'Solo sus registros de Ramón Ortega Salas' }),
    ).toHaveAttribute('href', `/es/admin/audit?action=read&patientId=${testPatientId}`)
  })

  it('filters by action, part of the record and whole days at the clinic', async () => {
    const asked = answers()

    await renderList({
      action: 'denied',
      resource: 'clinical_note',
      from: '2026-11-19',
      to: '2026-11-20',
      page: '2',
    })

    expect(Object.fromEntries(asked[0])).toEqual({
      action: 'denied',
      resource: 'clinical_note',
      from: '2026-11-19T06:00:00.000Z',
      to: '2026-11-21T06:00:00.000Z',
      page: '2',
      pageSize: '20',
    })
    expect(screen.getByLabelText('Qué hizo')).toHaveValue('denied')
    expect(screen.getByLabelText('Parte del expediente')).toHaveValue('clinical_note')
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-19')
    expect(screen.getByRole('link', { name: 'Quitar filtros' })).toHaveAttribute(
      'href',
      '/es/admin/audit',
    )
  })

  it('says when the last day is before the first, and asks for no dates', async () => {
    const asked = answers()

    await renderList({ from: '2026-11-20', to: '2026-11-19' })

    expect(asked[0].has('from')).toBe(false)
    expect(screen.getByLabelText(/^Hasta/)).toHaveAccessibleDescription(
      expect.stringContaining('Debe ser el mismo día que «Desde» o uno posterior.'),
    )
  })

  it('says whose records it shows, and links back to everyone', async () => {
    const asked = answers(testAuditLog.slice(1, 3))
    const { container } = await renderList({
      actorId: testUsers.doctor.id,
      patientId: testPatientId,
    })

    expect(asked[0].get('actorId')).toBe(testUsers.doctor.id)
    expect(screen.getByText(/^Solo los registros de Ana Garay\./)).toBeInTheDocument()
    expect(
      screen.getByText(/^Solo los registros del expediente de Ramón Ortega Salas\./),
    ).toBeInTheDocument()
    const [everyone, allPatients] = screen.getAllByRole('link', { name: 'Ver todos' })
    expect(everyone).toHaveAttribute('href', `/es/admin/audit?patientId=${testPatientId}`)
    expect(allPatients).toHaveAttribute('href', `/es/admin/audit?actorId=${testUsers.doctor.id}`)
    // Already chosen: no links to choose them, and the form keeps them
    expect(screen.queryByRole('link', { name: /^Solo sus registros/ })).not.toBeInTheDocument()
    expect(container.querySelector('input[name="actorId"]')).toHaveValue(testUsers.doctor.id)
    expect(container.querySelector('input[name="patientId"]')).toHaveValue(testPatientId)
  })

  it('names no one it cannot find, and says when nothing matches', async () => {
    answers([])

    const { unmount } = await renderList({ actorId: testUsers.doctor.id })
    expect(
      screen.getByText(/^Solo los registros de una persona del personal\./),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
      'href',
      '/es/admin/audit',
    )
    expect(screen.getByText('No hay accesos con estos filtros.')).toBeInTheDocument()
    unmount()

    await renderList({ patientId: testPatientId })
    expect(
      screen.getByText(/^Solo los registros del expediente de un paciente\./),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
      'href',
      '/es/admin/audit',
    )
  })

  it('says when there is nothing in the log yet, and pages through it', async () => {
    answers([])
    const { unmount } = await renderList()
    expect(screen.getByText('Todavía no hay accesos registrados.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Quitar filtros' })).not.toBeInTheDocument()
    unmount()

    answers(testAuditLog, 45)
    await renderList({ resource: 'attachment' })
    expect(screen.getByRole('link', { name: 'Más antiguos' })).toHaveAttribute(
      'href',
      '/es/admin/audit?resource=attachment&page=2',
    )
  })

  it("says so when the log can't be read, and keeps the filters", async () => {
    server.use(
      http.get('http://localhost:3000/audit-logs', () => HttpResponse.json({}, { status: 500 })),
    )

    await renderList()

    expect(screen.getByText('No pudimos cargar el registro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filtrar' })).toBeInTheDocument()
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
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fadmin%2Faudit;'),
    })
  })

  it('says that the log is loading, for screen readers too', () => {
    const { container } = render(<AuditLogListFallback label="Cargando el registro…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando el registro…')).toBeInTheDocument()
  })
})
