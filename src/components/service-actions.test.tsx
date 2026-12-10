import { testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminService } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ServiceActions } from './service-actions'

// Outside Next.js there is no router nor Server Actions
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
  vi.mocked(refreshCatalog).mockClear()
})

const [consultation, ultrasound, xRay] = testAdminServices

const actions = (...services: AdminService[]) =>
  render(
    <StoreProvider>
      <ToastProvider>
        {services.map((service) => (
          <ServiceActions key={service.id} service={service} labels={es.adminServicesPage} />
        ))}
      </ToastProvider>
    </StoreProvider>,
  )

// The changes the browser sends
const changes = () => {
  const sent: unknown[] = []
  server.use(
    http.patch('*/api/services/:id', async ({ request }) => {
      const body = (await request.json()) as object
      sent.push(body)
      return HttpResponse.json({ service: { ...consultation, ...body } })
    }),
  )
  return sent
}

describe('ServiceActions', () => {
  it('stops offering a service, says so, refreshes the catalog and reads the list again', async () => {
    const user = userEvent.setup()
    const sent = changes()
    actions(consultation)

    await user.click(screen.getByRole('button', { name: 'Dejar de ofrecer Consulta general' }))

    expect(
      await screen.findByText(
        'La clínica ya no ofrece Consulta general. Las citas ya agendadas se mantienen.',
      ),
    ).toBeInTheDocument()
    expect(sent).toEqual([{ active: false }])
    expect(refreshCatalog).toHaveBeenCalledWith('services')
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('offers a service again', async () => {
    const user = userEvent.setup()
    const sent = changes()
    actions(xRay)

    await user.click(screen.getByRole('button', { name: 'Ofrecer de nuevo Rayos X' }))

    expect(await screen.findByText('La clínica vuelve a ofrecer Rayos X.')).toBeInTheDocument()
    expect(sent).toEqual([{ active: true }])
  })

  it('changes a service in a dialog, which closes once it is saved', async () => {
    const user = userEvent.setup()
    const sent = changes()
    actions(ultrasound)

    await user.click(screen.getByRole('button', { name: 'Editar Ultrasonido' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar Ultrasonido' })
    await user.clear(within(dialog).getByLabelText(/^Duración/))
    await user.type(within(dialog).getByLabelText(/^Duración/), '50')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Guardamos los cambios de Ultrasonido.')).toBeInTheDocument()
    expect(sent).toEqual([{ name: 'Ultrasonido', description: null, durationMinutes: 50 }])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('changes one service at a time, and says next to the row why it could not', async () => {
    const user = userEvent.setup()
    let answer: () => void = () => {}
    server.use(
      http.patch('*/api/services/:id', async () => {
        await new Promise<void>((resolve) => (answer = resolve))
        return HttpResponse.json({}, { status: 404 })
      }),
    )
    actions(consultation, xRay)

    await user.click(screen.getByRole('button', { name: 'Dejar de ofrecer Consulta general' }))

    expect(screen.getByRole('button', { name: 'Ofrecer de nuevo Rayos X' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Editar Rayos X' })).toBeDisabled()
    answer()
    expect(
      await screen.findByText('Ya no encontramos este servicio. Recarga la página.', {
        selector: 'p[role="alert"]',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar Rayos X' })).toBeEnabled()
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
