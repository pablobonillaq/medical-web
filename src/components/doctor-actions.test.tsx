import { testAdminDoctors, testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminDoctor } from '@/admin/types'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { DoctorActions } from './doctor-actions'

// Outside Next.js there is no router nor Server Actions
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const [garay, ruiz] = testAdminDoctors
const offered = testAdminServices.filter(({ active }) => active)

const actions = (...doctors: AdminDoctor[]) =>
  render(
    <StoreProvider>
      <ToastProvider>
        {doctors.map((doctor) => (
          <DoctorActions
            key={doctor.id}
            doctor={doctor}
            services={offered}
            labels={es.adminDoctorsPage}
          />
        ))}
      </ToastProvider>
    </StoreProvider>,
  )

describe('DoctorActions', () => {
  it('changes the profile in a dialog that closes once it is saved', async () => {
    const user = userEvent.setup()
    actions(garay)

    await user.click(screen.getByRole('button', { name: 'Editar perfil de Ana Garay' }))
    const dialog = screen.getByRole('dialog', { name: 'Perfil de Ana Garay' })
    expect(within(dialog).getByLabelText(/^Nombre/)).toHaveValue('Ana')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('shows the services in another dialog, and closes it without saving', async () => {
    const user = userEvent.setup()
    actions(garay)

    await user.click(screen.getByRole('button', { name: 'Servicios de Ana Garay' }))
    const dialog = screen.getByRole('dialog', { name: 'Servicios de Ana Garay' })
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('changes one doctor at a time: the other rows wait', async () => {
    const user = userEvent.setup()
    let answer: () => void = () => {}
    server.use(
      http.put(
        '*/api/doctors/:id/services',
        () =>
          new Promise<Response>((resolve) => {
            answer = () => resolve(HttpResponse.json({ doctor: garay }))
          }),
      ),
    )
    actions(garay, ruiz)

    await user.click(screen.getByRole('button', { name: 'Servicios de Ana Garay' }))
    await user.click(screen.getByRole('button', { name: 'Guardar servicios' }))

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Servicios de Luis Ruiz', hidden: true }),
      ).toBeDisabled(),
    )
    answer()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Servicios de Luis Ruiz' })).toBeEnabled(),
    )
  })

  it('opens without the error of the last change', async () => {
    const user = userEvent.setup()
    server.use(http.patch('*/api/doctors/:id', () => HttpResponse.json({}, { status: 404 })))
    actions(garay)
    const message = 'Ya no encontramos a este médico. Recarga la página.'

    await user.click(screen.getByRole('button', { name: 'Editar perfil de Ana Garay' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    await user.click(screen.getByRole('button', { name: 'Editar perfil de Ana Garay' }))

    expect(screen.queryByText(message)).not.toBeInTheDocument()
  })
})
