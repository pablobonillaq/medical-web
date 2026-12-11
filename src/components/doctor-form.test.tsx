import { testAdminDoctors } from '@mocks/admin'
import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminDoctor } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { DoctorForm } from './doctor-form'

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

const [garay] = testAdminDoctors

const form = (doctor?: AdminDoctor, onSaved?: () => void) => (
  <StoreProvider>
    <ToastProvider>
      <DoctorForm doctor={doctor} labels={es.adminDoctorsPage} onSaved={onSaved} />
    </ToastProvider>
  </StoreProvider>
)

// What the browser sends, and how
const sends = () => {
  const sent: { method: string; body: unknown }[] = []
  const answer = async ({ request }: { request: Request }) => {
    const body = (await request.json()) as object
    sent.push({ method: request.method, body })
    return HttpResponse.json({ doctor: { ...garay, ...body } })
  }
  server.use(http.post('*/api/doctors', answer), http.patch('*/api/doctors/:id', answer))
  return sent
}

const field = (label: RegExp) => screen.getByLabelText(label)

const fillNewDoctor = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(field(/^Nombre/), 'Elena')
  await user.type(field(/^Apellidos/), 'Soto')
  await user.type(field(/^Especialidad/), 'Cardiología')
  await user.type(field(/^Cédula/), '1357924')
  await user.type(field(/^Correo/), 'dra.soto@clinica.test')
  await user.type(field(/^Contraseña/), 'una-contraseña')
}

describe('DoctorForm', () => {
  it('adds a doctor with their account, says so, refreshes the catalog and the list', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(form())

    await fillNewDoctor(user)
    await user.click(screen.getByRole('button', { name: 'Agregar médico' }))

    expect(await screen.findByText('Agregamos a Elena Soto al equipo médico.')).toBeInTheDocument()
    expect(sent).toEqual([
      {
        method: 'POST',
        body: {
          firstName: 'Elena',
          lastName: 'Soto',
          specialty: 'Cardiología',
          licenseNumber: '1357924',
          email: 'dra.soto@clinica.test',
          password: 'una-contraseña',
        },
      },
    ])
    expect(refreshCatalog).toHaveBeenCalledWith('doctors')
    expect(router.refresh).toHaveBeenCalledOnce()
    // Ready for the next one
    expect(field(/^Nombre/)).toHaveValue('')
  })

  it('changes the profile, starting from what it has, without the account fields', async () => {
    const user = userEvent.setup()
    const sent = sends()
    const onSaved = vi.fn()
    render(form(garay, onSaved))
    expect(field(/^Nombre/)).toHaveValue('Ana')
    expect(screen.queryByLabelText(/^Correo/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Contraseña/)).not.toBeInTheDocument()

    await user.clear(field(/^Especialidad/))
    await user.type(field(/^Especialidad/), 'Medicina familiar')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Guardamos los cambios de Ana Garay.')).toBeInTheDocument()
    expect(sent).toEqual([
      {
        method: 'PATCH',
        body: {
          firstName: 'Ana',
          lastName: 'Garay',
          specialty: 'Medicina familiar',
          licenseNumber: '12345678',
        },
      },
    ])
    expect(refreshCatalog).toHaveBeenCalledWith('doctors')
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it('says what is wrong next to each field, sends nothing and moves the focus there', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(form())

    await user.type(field(/^Cédula/), '12-345')
    await user.click(screen.getByRole('button', { name: 'Agregar médico' }))

    expect(field(/^Nombre/)).toHaveAccessibleDescription('Error: Escribe el nombre.')
    expect(field(/^Cédula/)).toHaveAccessibleDescription(
      expect.stringContaining('La cédula tiene 7 u 8 dígitos, sin espacios ni guiones.'),
    )
    expect(field(/^Contraseña/)).toHaveAccessibleDescription(
      expect.stringContaining('Escribe una contraseña.'),
    )
    expect(field(/^Nombre/)).toHaveFocus()
    expect(sent).toEqual([])
  })

  it('says so when the email or the license is taken, for a new doctor and for a change', async () => {
    const user = userEvent.setup()
    const taken = () => HttpResponse.json({}, { status: 409 })
    server.use(http.post('*/api/doctors', taken), http.patch('*/api/doctors/:id', taken))
    const message = 'Ya hay una cuenta con ese correo o un médico con esa cédula.'
    const { unmount } = render(form())

    await fillNewDoctor(user)
    await user.click(screen.getByRole('button', { name: 'Agregar médico' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    unmount()

    render(form(garay))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(refreshCatalog).not.toHaveBeenCalled()
  })

  it('saves only once, however many times it is submitted while saving', async () => {
    const sent = sends()
    render(form(garay))
    const element = screen.getByRole('button', { name: 'Guardar cambios' }).closest('form')!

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
