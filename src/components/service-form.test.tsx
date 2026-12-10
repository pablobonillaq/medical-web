import { testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminService } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ServiceForm } from './service-form'

// Outside Next.js there is no router nor Server Actions: the test checks that the page reads
// the list again and that the public catalog is refreshed
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
  vi.mocked(refreshCatalog).mockClear()
})

const [consultation] = testAdminServices

const form = (service?: AdminService, onSaved?: () => void) => (
  <StoreProvider>
    <ToastProvider>
      <ServiceForm service={service} labels={es.adminServicesPage} onSaved={onSaved} />
    </ToastProvider>
  </StoreProvider>
)

// What the browser sends, and where
const sends = () => {
  const sent: { method: string; body: unknown }[] = []
  const answer = async ({ request }: { request: Request }) => {
    const body = (await request.json()) as object
    sent.push({ method: request.method, body })
    return HttpResponse.json({ service: { ...consultation, ...body } })
  }
  server.use(http.post('*/api/services', answer), http.patch('*/api/services/:id', answer))
  return sent
}

const name = () => screen.getByLabelText(/^Nombre/)
const duration = () => screen.getByLabelText(/^Duración/)

describe('ServiceForm', () => {
  it('adds a service, says so, refreshes the catalog and reads the list again', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(form())

    await user.type(name(), 'Nutrición')
    await user.type(duration(), '45')
    await user.click(screen.getByRole('button', { name: 'Agregar servicio' }))

    expect(await screen.findByText('Agregamos Nutrición al catálogo.')).toBeInTheDocument()
    expect(sent).toEqual([{ method: 'POST', body: { name: 'Nutrición', durationMinutes: 45 } }])
    expect(refreshCatalog).toHaveBeenCalledWith('services')
    expect(router.refresh).toHaveBeenCalledOnce()
    // Ready for the next one
    expect(name()).toHaveValue('')
  })

  it('changes a service, starting from what it has, and says when it is done', async () => {
    const user = userEvent.setup()
    const sent = sends()
    const onSaved = vi.fn()
    render(form(consultation, onSaved))
    expect(name()).toHaveValue('Consulta general')
    expect(duration()).toHaveValue(30)

    await user.clear(screen.getByLabelText(/^Descripción/))
    await user.clear(duration())
    await user.type(duration(), '40')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(
      await screen.findByText('Guardamos los cambios de Consulta general.'),
    ).toBeInTheDocument()
    expect(sent).toEqual([
      {
        method: 'PATCH',
        body: { name: 'Consulta general', description: null, durationMinutes: 40 },
      },
    ])
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it('says what is wrong next to each field, sends nothing and moves the focus there', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(form())

    await user.type(duration(), '32')
    await user.click(screen.getByRole('button', { name: 'Agregar servicio' }))

    expect(name()).toHaveAccessibleDescription('Error: Escribe el nombre del servicio.')
    expect(duration()).toHaveAccessibleDescription(
      expect.stringContaining('Usa pasos de 5 minutos, como 25 o 30.'),
    )
    expect(name()).toHaveFocus()
    expect(sent).toEqual([])
  })

  it('says so when another service has that name, for a new one and for a change', async () => {
    const user = userEvent.setup()
    const taken = () => HttpResponse.json({}, { status: 409 })
    server.use(http.post('*/api/services', taken), http.patch('*/api/services/:id', taken))
    const { unmount } = render(form())

    await user.type(name(), 'Ultrasonido')
    await user.type(duration(), '45')
    await user.click(screen.getByRole('button', { name: 'Agregar servicio' }))
    expect(await screen.findByText('Ya hay un servicio con ese nombre.')).toBeInTheDocument()
    unmount()

    render(form(consultation))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Ya hay un servicio con ese nombre.')).toBeInTheDocument()
    expect(refreshCatalog).not.toHaveBeenCalled()
  })

  it('saves only once, however many times it is submitted while saving', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(form())
    await user.type(name(), 'Nutrición')
    await user.type(duration(), '45')
    const element = screen.getByRole('button', { name: 'Agregar servicio' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(container.querySelector('button[type="submit"]')).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
