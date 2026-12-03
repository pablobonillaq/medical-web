import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { ScheduleBlock } from '@/doctors/types'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ScheduleEditor } from './schedule-editor'

// Outside Next.js there is no router: the test checks that the page reads the schedule again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const doctorId = '0190a7b2-2222-7000-8000-000000000001'
const week: ScheduleBlock[] = [
  { dayOfWeek: 1, start: '09:00', end: '13:00' },
  { dayOfWeek: 1, start: '16:00', end: '19:00' },
  { dayOfWeek: 3, start: '10:00', end: '14:00' },
]

const editor = (blocks = week, labels = es.doctorSchedulePage) => (
  <StoreProvider>
    <ToastProvider>
      <ScheduleEditor doctorId={doctorId} blocks={blocks} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

const day = (name: string) => screen.getByRole('group', { name })

// The PUT the browser sends, and what it carried
const saved = () => {
  const sent: unknown[] = []
  server.use(
    http.put(`*/api/doctors/${doctorId}/schedule`, async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ blocks: [] })
    }),
  )
  return sent
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Guardar horario' }))

describe('ScheduleEditor', () => {
  it('shows the week a day at a time, each field saying which hours it belongs to', () => {
    render(editor())

    const monday = day('Lunes')
    expect(within(monday).getByLabelText('Desde (Lunes, horario 1)')).toHaveValue('09:00')
    expect(within(monday).getByLabelText('Hasta (Lunes, horario 1)')).toHaveValue('13:00')
    expect(within(monday).getByLabelText('Desde (Lunes, horario 2)')).toHaveValue('16:00')
    expect(within(day('Miércoles')).getByLabelText('Hasta (Miércoles, horario 1)')).toHaveValue(
      '14:00',
    )
    expect(within(day('Martes')).getByText('No atiendes este día.')).toBeInTheDocument()
    expect(within(day('Domingo')).getByText('No atiendes este día.')).toBeInTheDocument()
    expect(screen.getAllByRole('group')).toHaveLength(7)
  })

  it('adds hours to a day and puts the focus on their start', async () => {
    const user = userEvent.setup()
    render(editor())

    await user.click(screen.getByRole('button', { name: 'Agregar horario el Martes' }))

    const tuesday = day('Martes')
    expect(within(tuesday).getByLabelText('Desde (Martes, horario 1)')).toHaveFocus()
    expect(within(tuesday).getByLabelText('Hasta (Martes, horario 1)')).toHaveValue('')
    expect(within(tuesday).queryByText('No atiendes este día.')).not.toBeInTheDocument()
  })

  it("removes hours and leaves the focus on the day's button to add more", async () => {
    const user = userEvent.setup()
    render(editor())

    await user.click(screen.getByRole('button', { name: 'Quitar el horario 1 del Lunes' }))

    // The afternoon is the first hours of Monday now
    expect(screen.getByLabelText('Desde (Lunes, horario 1)')).toHaveValue('16:00')
    expect(screen.queryByLabelText('Desde (Lunes, horario 2)')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar horario el Lunes' })).toHaveFocus()
  })

  it('saves the whole week, says so and reads the schedule again', async () => {
    const user = userEvent.setup()
    const sent = saved()
    render(editor())

    fireEvent.change(screen.getByLabelText('Hasta (Miércoles, horario 1)'), {
      target: { value: '15:30' },
    })
    await save(user)

    expect(await screen.findByText('Guardamos tu horario.')).toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
    expect(sent).toEqual([
      {
        blocks: [
          { dayOfWeek: 1, start: '09:00', end: '13:00' },
          { dayOfWeek: 1, start: '16:00', end: '19:00' },
          { dayOfWeek: 3, start: '10:00', end: '15:30' },
        ],
      },
    ])
  })

  it('saves an empty week too: the doctor sees no one', async () => {
    const user = userEvent.setup()
    const sent = saved()
    render(editor([]))

    await save(user)

    await waitFor(() => expect(sent).toEqual([{ blocks: [] }]))
  })

  it('says what is wrong with each field, sends nothing and focuses the first one', async () => {
    const user = userEvent.setup()
    const sent = saved()
    render(editor())

    // Monday's afternoon now starts before the morning ends; Wednesday ends before it starts
    fireEvent.change(screen.getByLabelText('Desde (Lunes, horario 2)'), {
      target: { value: '12:00' },
    })
    fireEvent.change(screen.getByLabelText('Hasta (Miércoles, horario 1)'), {
      target: { value: '09:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Agregar horario el Viernes' }))
    await save(user)

    expect(screen.getByLabelText('Desde (Lunes, horario 2)')).toHaveAccessibleDescription(
      'Error: Empieza antes de que termine otro horario del mismo día.',
    )
    expect(screen.getByLabelText('Desde (Lunes, horario 2)')).toHaveFocus()
    expect(screen.getByLabelText('Hasta (Miércoles, horario 1)')).toHaveAccessibleDescription(
      'Error: Debe terminar después de la hora de inicio.',
    )
    expect(screen.getByLabelText('Desde (Viernes, horario 1)')).toHaveAccessibleDescription(
      'Error: Escribe la hora.',
    )
    expect(screen.getByLabelText('Desde (Lunes, horario 1)')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(sent).toEqual([])
  })

  it('says that minutes go 5 at a time', async () => {
    const user = userEvent.setup()
    render(editor())

    fireEvent.change(screen.getByLabelText('Desde (Lunes, horario 1)'), {
      target: { value: '09:03' },
    })
    await save(user)

    expect(screen.getByLabelText('Desde (Lunes, horario 1)')).toHaveAccessibleDescription(
      'Error: Usa minutos de 5 en 5, como 9:00 o 9:05.',
    )
  })

  it("says so when the API doesn't take the schedule, and keeps the changes", async () => {
    const user = userEvent.setup()
    server.use(
      http.put('*/api/doctors/:id/schedule', () =>
        HttpResponse.json({ error: 'Invalid data' }, { status: 400 }),
      ),
    )
    render(editor(week, en.doctorSchedulePage))

    fireEvent.change(screen.getByLabelText('To (Monday, hours 1)'), {
      target: { value: '12:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Save schedule' }))

    // The toasts have their own alert region: this is the one in the form
    const title = await screen.findByText("We couldn't save your schedule")
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      en.doctorSchedulePage.errors.invalidData,
    )
    expect(screen.getByLabelText('To (Monday, hours 1)')).toHaveValue('12:00')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while saving', async () => {
    const sent = saved()
    render(editor())
    const element = screen.getByRole('button', { name: 'Guardar horario' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates: the browser would send it itself", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(editor())

    expect(within(container).getByRole('button', { name: 'Guardar horario' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
