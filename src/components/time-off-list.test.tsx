import { server } from '@mocks/node'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { TimeOffList, type TimeOffItem } from './time-off-list'

// Outside Next.js there is no router: the test checks that the page reads the list again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const doctorId = '0190a7b2-2222-7000-8000-000000000001'
const vacation: TimeOffItem = {
  id: 'time-off-1',
  period: 'Del lunes, 21 de diciembre de 2026 al viernes, 25 de diciembre de 2026',
  reason: 'Vacaciones',
}
const conference: TimeOffItem = {
  id: 'time-off-2',
  period: 'jueves, 14 de enero de 2027',
  reason: null,
}

const list = (items = [vacation, conference], labels = es.doctorTimeOffPage) => (
  <StoreProvider>
    <ToastProvider>
      <TimeOffList doctorId={doctorId} items={items} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

const openRemove = async (user: ReturnType<typeof userEvent.setup>, item = vacation) => {
  await user.click(screen.getByRole('button', { name: `Quitar los días libres: ${item.period}` }))
  return screen.getByRole('dialog', { name: 'Quitar estos días libres' })
}

describe('TimeOffList', () => {
  it('shows each upcoming time off, with its reason when there is one', () => {
    render(list())

    const items = within(screen.getByRole('region', { name: 'Próximos días libres' })).getAllByRole(
      'listitem',
    )
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent(vacation.period)
    expect(items[0]).toHaveTextContent('Vacaciones')
    expect(items[1]).toHaveTextContent(conference.period)
  })

  it('says so when there is none', () => {
    render(list([]))

    expect(screen.getByText('No tienes días libres próximos.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('asks before removing, and keeps the time off if the doctor changes their mind', async () => {
    const user = userEvent.setup()
    render(list())

    const dialog = await openRemove(user)
    expect(dialog).toHaveAccessibleDescription(
      `${vacation.period}. Los pacientes podrán volver a agendar contigo en esos días.`,
    )
    await user.click(within(dialog).getByRole('button', { name: 'Conservarlos' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('removes it, says so, reads the list again and puts the focus on the heading', async () => {
    const user = userEvent.setup()
    let removed: string | undefined
    server.use(
      http.delete('*/api/doctors/:id/time-off/:timeOffId', ({ params }) => {
        removed = params.timeOffId as string
        return new HttpResponse(null, { status: 204 })
      }),
    )
    render(list())

    const dialog = await openRemove(user, conference)
    await user.click(within(dialog).getByRole('button', { name: 'Quitar días libres' }))

    expect(await screen.findByText('Quitamos esos días libres.')).toBeInTheDocument()
    expect(removed).toBe('time-off-2')
    expect(router.refresh).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Próximos días libres' })).toHaveFocus()
  })

  it('shows the list as it is when the time off was already gone', async () => {
    const user = userEvent.setup()
    server.use(
      http.delete('*/api/doctors/:id/time-off/:timeOffId', () =>
        HttpResponse.json({ error: 'Time off not found' }, { status: 404 }),
      ),
    )
    render(list())

    const dialog = await openRemove(user)
    await user.click(within(dialog).getByRole('button', { name: 'Quitar días libres' }))

    // The toasts have their own alert region: this is the one above the list
    const title = await screen.findByText('No pudimos quitar esos días libres')
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      'Ya no estaban: alguien los quitó antes. Esta es la lista de ahora.',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
  })

  it('says so in the dialog when the API cannot be reached, and starts over the next time', async () => {
    const user = userEvent.setup()
    server.use(http.delete('*/api/doctors/:id/time-off/:timeOffId', () => HttpResponse.error()))
    render(list([vacation], en.doctorTimeOffPage))

    await user.click(
      screen.getByRole('button', { name: `Remove the time off: ${vacation.period}` }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove this time off' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove time off' }))

    expect(await within(dialog).findByText("We couldn't remove that time off")).toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    await user.click(
      screen.getByRole('button', { name: `Remove the time off: ${vacation.period}` }),
    )
    await waitFor(() =>
      expect(screen.queryByText("We couldn't remove that time off")).not.toBeInTheDocument(),
    )
  })
})
