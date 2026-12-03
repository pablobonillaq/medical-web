import { testAppointment } from '@mocks/appointments'
import { server } from '@mocks/node'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StaffActions } from '@/appointments/rules'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { makeStore } from '@/store/store'
import { AgendaActions } from './agenda-actions'

// Outside Next.js there is no router: the test checks that the agenda is read again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const upcoming: StaffActions = { canConfirm: true, canRecordAttendance: false }
const started: StaffActions = { canConfirm: false, canRecordAttendance: true }

const renderActions = (actions: StaffActions, store = makeStore()) =>
  render(
    <Provider store={store}>
      <ToastProvider>
        <AgendaActions
          appointmentId={testAppointment.id}
          patientName="Luz Méndez"
          actions={actions}
          labels={es.agendaPage}
        />
      </ToastProvider>
    </Provider>,
  )

// What the API was asked to set
const sent = () => {
  const statuses: unknown[] = []
  server.use(
    http.patch('*/api/appointments/:id/status', async ({ request }) => {
      const body = (await request.json()) as { status: string }
      statuses.push(body.status)
      return HttpResponse.json({ appointment: { ...testAppointment, status: body.status } })
    }),
  )
  return statuses
}

describe('AgendaActions', () => {
  it('confirms an upcoming appointment, says whose and reads the agenda again', async () => {
    const user = userEvent.setup()
    const statuses = sent()
    renderActions(upcoming)

    await user.click(screen.getByRole('button', { name: 'Confirmar la cita de Luz Méndez' }))

    expect(await screen.findByText('Confirmamos la cita de Luz Méndez.')).toBeInTheDocument()
    expect(statuses).toEqual(['confirmed'])
    expect(router.refresh).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Asistió/ })).not.toBeInTheDocument()
  })

  it.each([
    ['Asistió la cita de Luz Méndez', 'completed'],
    ['No asistió la cita de Luz Méndez', 'no_show'],
  ])('records the attendance of a started appointment: %s', async (name, status) => {
    const user = userEvent.setup()
    const statuses = sent()
    renderActions(started)

    await user.click(screen.getByRole('button', { name }))

    expect(await screen.findByText('Guardamos la asistencia de Luz Méndez.')).toBeInTheDocument()
    expect(statuses).toEqual([status])
    expect(screen.queryByRole('button', { name: /Confirmar/ })).not.toBeInTheDocument()
  })

  it('explains in the row why it failed, and reads the agenda again if it changed', async () => {
    const user = userEvent.setup()
    server.use(
      http.patch('*/api/appointments/:id/status', () =>
        HttpResponse.json({ error: 'Cannot change status' }, { status: 409 }),
      ),
    )
    renderActions(upcoming)

    await user.click(screen.getByRole('button', { name: /Confirmar/ }))

    // In the row: the toasts have alert regions of their own
    expect(await screen.findByText(/La cita cambió mientras tanto/)).toHaveAttribute(
      'role',
      'alert',
    )
    expect(router.refresh).toHaveBeenCalled()
  })

  it('keeps the agenda as it is when the change was not possible', async () => {
    const user = userEvent.setup()
    server.use(
      http.patch('*/api/appointments/:id/status', () =>
        HttpResponse.json({ error: 'Too early' }, { status: 400 }),
      ),
    )
    renderActions(started)

    await user.click(screen.getByRole('button', { name: /No asistió/ }))

    expect(await screen.findByText(/Ya no es posible este cambio/)).toHaveAttribute('role', 'alert')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it("waits while another appointment changes, without showing that one's error", async () => {
    const store = makeStore({
      agenda: { changingId: 'other', changeError: { id: 'another', reason: 'network' } },
    })

    renderActions(started, store)

    await waitFor(() => expect(screen.getByRole('button', { name: /^Asistió/ })).toBeDisabled())
    expect(screen.queryByText(/No pudimos conectar/)).not.toBeInTheDocument()
  })

  it('offers nothing when no change applies', () => {
    renderActions({ canConfirm: false, canRecordAttendance: false })

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
