import { server } from '@mocks/node'
import { testWalkIn } from '@mocks/patients'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { NewPatientForm } from './new-patient-form'

// Outside Next.js there is no router: the test checks where the form sends the front desk
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { push: vi.fn() }

beforeEach(() => {
  router.push = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const form = () => (
  <StoreProvider>
    <ToastProvider>
      <NewPatientForm locale="es" labels={es.newPatientPage} />
    </ToastProvider>
  </StoreProvider>
)

const fillIn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(/^Nombre/), 'Ramón')
  await user.type(screen.getByLabelText(/Apellidos/), 'Ortega Salas')
  await user.type(screen.getByLabelText(/Fecha de nacimiento/), '1958-03-14')
  await user.type(screen.getByLabelText(/Teléfono celular/), '55 8765 4321')
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Registrar paciente' }))

describe('NewPatientForm', () => {
  it('registers the patient, says so and opens their file', async () => {
    const user = userEvent.setup()
    let sent: unknown
    server.use(
      http.post('*/api/patients', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ patient: testWalkIn }, { status: 201 })
      }),
    )
    render(form())

    await fillIn(user)
    await user.click(screen.getByLabelText('Quiere recibir recordatorios por WhatsApp'))
    await submit(user)

    expect(await screen.findByText('Registramos a Ramón Ortega Salas.')).toBeInTheDocument()
    expect(router.push).toHaveBeenCalledWith(`/es/front-desk/patients/${testWalkIn.id}`)
    expect(sent).toEqual({
      firstName: 'Ramón',
      lastName: 'Ortega Salas',
      birthDate: '1958-03-14',
      phone: '5587654321',
      contactEmail: null,
      emailRemindersOptIn: false,
      whatsappOptIn: true,
    })
  })

  it('explains each problem next to its field and moves the focus to the first one', async () => {
    const user = userEvent.setup()
    let requests = 0
    server.use(
      http.post('*/api/patients', () => {
        requests += 1
        return HttpResponse.json({ patient: testWalkIn }, { status: 201 })
      }),
    )
    render(form())

    await user.type(screen.getByLabelText(/Teléfono celular/), '123')
    await user.type(screen.getByLabelText('Correo para recordatorios'), 'ramon@')
    await submit(user)

    expect(screen.getByLabelText(/^Nombre/)).toHaveAccessibleDescription(/Escribe el nombre\./)
    expect(screen.getByLabelText(/^Nombre/)).toHaveFocus()
    expect(screen.getByLabelText(/Teléfono celular/)).toHaveAccessibleDescription(
      /Escribe un celular de México con 10 dígitos\./,
    )
    expect(screen.getByLabelText('Correo para recordatorios')).toHaveAccessibleDescription(
      /Escribe un correo válido/,
    )
    expect(requests).toBe(0)
  })

  it('explains why the API did not register the patient', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/patients', () => HttpResponse.json({}, { status: 400 })))
    render(form())

    await fillIn(user)
    await submit(user)

    const title = await screen.findByText('No pudimos registrar al paciente')
    expect(title.closest('[role="alert"]')).toHaveTextContent('Revisa los datos')
    expect(router.push).not.toHaveBeenCalled()
  })

  it('registers only once, however many times it is submitted', async () => {
    const user = userEvent.setup()
    let requests = 0
    server.use(
      http.post('*/api/patients', () => {
        requests += 1
        return HttpResponse.json({ patient: testWalkIn }, { status: 201 })
      }),
    )
    render(form())
    await fillIn(user)
    const element = screen.getByRole('button', { name: 'Registrar paciente' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1))
    expect(requests).toBe(1)
  })

  it('goes back to the patients without registering', () => {
    render(form())

    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute(
      'href',
      '/es/front-desk/patients',
    )
  })

  it('can only be submitted once React runs, and never by GET', () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
    expect(container.querySelector('button[type="submit"]')).toBeDisabled()
  })
})
