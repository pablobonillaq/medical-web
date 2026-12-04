import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { TimeOffForm } from './time-off-form'

// Outside Next.js there is no router: the test checks that the page reads the list again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const doctorId = '0190a7b2-2222-7000-8000-000000000001'
const today = '2026-12-04'

const form = (labels = es.doctorTimeOffPage) => (
  <StoreProvider>
    <ToastProvider>
      <TimeOffForm doctorId={doctorId} today={today} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

// The POST the browser sends, and what it carried
const added = () => {
  const sent: unknown[] = []
  server.use(
    http.post(`*/api/doctors/${doctorId}/time-off`, async ({ request }) => {
      const body = (await request.json()) as object
      sent.push(body)
      return HttpResponse.json({ timeOff: { id: 'time-off-1', ...body } }, { status: 201 })
    }),
  )
  return sent
}

const fill = (from: string, to: string) => {
  fireEvent.change(screen.getByLabelText('Primer día'), { target: { value: from } })
  fireEvent.change(screen.getByLabelText('Último día'), { target: { value: to } })
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Agregar días libres' }))

describe('TimeOffForm', () => {
  it('asks for whole days from today on, with an optional reason', () => {
    render(form())

    expect(screen.getByLabelText('Primer día')).toHaveAttribute('min', today)
    expect(screen.getByLabelText('Último día')).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveAttribute('maxLength', '200')
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveAccessibleDescription(
      'Lo ve el personal de la clínica, no los pacientes. Hasta 200 caracteres.',
    )
  })

  it('sends the days as instants at the clinic, says so, clears the form and reads the list again', async () => {
    const user = userEvent.setup()
    const sent = added()
    render(form())

    fill('2026-12-10', '2026-12-11')
    await user.type(screen.getByLabelText('Motivo (opcional)'), '  Congreso  ')
    await submit(user)

    expect(await screen.findByText('Agregamos tus días libres.')).toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
    // From the start of December 10 to the start of December 12, in Mexico City
    expect(sent).toEqual([
      {
        startsAt: '2026-12-10T06:00:00.000Z',
        endsAt: '2026-12-12T06:00:00.000Z',
        reason: 'Congreso',
      },
    ])
    expect(screen.getByLabelText('Primer día')).toHaveValue('')
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveValue('')
  })

  it('sends no reason when there is none', async () => {
    const user = userEvent.setup()
    const sent = added()
    render(form())

    fill('2026-12-10', '2026-12-10')
    await submit(user)

    await waitFor(() =>
      expect(sent).toEqual([
        { startsAt: '2026-12-10T06:00:00.000Z', endsAt: '2026-12-11T06:00:00.000Z' },
      ]),
    )
  })

  it('asks for both dates and focuses the first one', async () => {
    const user = userEvent.setup()
    const sent = added()
    render(form())

    await submit(user)

    expect(screen.getByLabelText('Primer día')).toHaveAccessibleDescription(
      'Error: Escribe la fecha.',
    )
    expect(screen.getByLabelText('Primer día')).toHaveFocus()
    expect(screen.getByLabelText('Último día')).toHaveAccessibleDescription(
      'Error: Escribe la fecha.',
    )
    expect(sent).toEqual([])
  })

  it('asks for a last day from today on, and not before the first one', async () => {
    const user = userEvent.setup()
    render(form())

    fill('2026-12-01', '2026-12-03')
    await submit(user)
    expect(screen.getByLabelText('Último día')).toHaveAccessibleDescription(
      'Error: Elige un día de hoy en adelante.',
    )
    expect(screen.getByLabelText('Último día')).toHaveFocus()

    fill('2026-12-11', '2026-12-10')
    await submit(user)
    expect(screen.getByLabelText('Último día')).toHaveAccessibleDescription(
      'Error: Elige el mismo día que el primero o uno después.',
    )
  })

  it('says so when the days overlap others, and keeps what was written', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/doctors/:id/time-off', () =>
        HttpResponse.json({ error: 'Conflict' }, { status: 409 }),
      ),
    )
    render(form(en.doctorTimeOffPage))

    fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-12-22' } })
    await user.click(screen.getByRole('button', { name: 'Add time off' }))

    // The toasts have their own alert region: this is the one in the form
    const title = await screen.findByText("We couldn't add your time off")
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      'You already have time off on those dates. Remove it first or choose others.',
    )
    expect(screen.getByLabelText('First day')).toHaveValue('2026-12-21')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while adding', async () => {
    const sent = added()
    render(form())
    fill('2026-12-10', '2026-12-11')
    const element = screen.getByRole('button', { name: 'Agregar días libres' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(within(container).getByRole('button', { name: 'Agregar días libres' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
