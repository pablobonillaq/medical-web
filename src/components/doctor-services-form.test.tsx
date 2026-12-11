import { testAdminDoctors, testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshCatalog } from '@/catalog/actions'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { DoctorServicesForm } from './doctor-services-form'

// Outside Next.js there is no router nor Server Actions
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
  vi.mocked(refreshCatalog).mockClear()
})

const [garay] = testAdminDoctors
// The services the clinic offers
const offered = testAdminServices.filter(({ active }) => active)

const renderForm = (lang?: string, onSaved?: () => void) =>
  render(
    <StoreProvider>
      <ToastProvider>
        <DoctorServicesForm
          doctor={garay}
          services={offered}
          lang={lang}
          labels={es.adminDoctorsPage}
          onSaved={onSaved}
        />
      </ToastProvider>
    </StoreProvider>,
  )

// The services the browser sends
const sends = () => {
  const sent: unknown[] = []
  server.use(
    http.put('*/api/doctors/:id/services', async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ doctor: garay })
    }),
  )
  return sent
}

describe('DoctorServicesForm', () => {
  it('starts from the services the doctor offers', () => {
    renderForm()

    expect(
      screen.getByRole('group', { name: 'Servicios que ofrece Ana Garay' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Consulta general' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Ultrasonido' })).not.toBeChecked()
  })

  it('saves all of them at once, says so, refreshes the catalog and the list', async () => {
    const user = userEvent.setup()
    const sent = sends()
    const onSaved = vi.fn()
    renderForm(undefined, onSaved)

    await user.click(screen.getByRole('checkbox', { name: 'Consulta general' }))
    await user.click(screen.getByRole('checkbox', { name: 'Ultrasonido' }))
    await user.click(screen.getByRole('button', { name: 'Guardar servicios' }))

    expect(await screen.findByText('Guardamos los servicios de Ana Garay.')).toBeInTheDocument()
    expect(sent).toEqual([{ serviceIds: [offered[1].id] }])
    expect(refreshCatalog).toHaveBeenCalledWith('doctors')
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it('says why it could not save them', async () => {
    const user = userEvent.setup()
    server.use(http.put('*/api/doctors/:id/services', () => HttpResponse.json({}, { status: 400 })))
    renderForm()

    await user.click(screen.getByRole('button', { name: 'Guardar servicios' }))

    expect(await screen.findByText('Revisa los datos e inténtalo de nuevo.')).toBeInTheDocument()
    expect(refreshCatalog).not.toHaveBeenCalled()
  })

  it('marks the catalog names as Spanish on pages in another language', () => {
    renderForm('es')

    expect(screen.getByText('Ultrasonido')).toHaveAttribute('lang', 'es')
  })

  it('saves only once, however many times it is submitted while saving', async () => {
    const sent = sends()
    renderForm()
    const element = screen.getByRole('button', { name: 'Guardar servicios' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect(sent).toHaveLength(1)
  })
})
