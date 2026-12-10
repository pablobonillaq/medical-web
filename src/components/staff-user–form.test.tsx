import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { StaffUserForm } from './staff-user-form'

// Outside Next.js there is no router: the test checks that the page reads the list again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const form = () => (
  <StoreProvider>
    <ToastProvider>
      <StaffUserForm labels={es.usersPage} roles={es.account.roles} />
    </ToastProvider>
  </StoreProvider>
)

// The accounts the browser sends
const creates = () => {
  const sent: unknown[] = []
  server.use(
    http.post('*/api/users', async ({ request }) => {
      const body = (await request.json()) as { email: string }
      sent.push(body)
      return HttpResponse.json({ user: { id: 'user-1', ...body } }, { status: 201 })
    }),
  )
  return sent
}

const fill = async (user: ReturnType<typeof userEvent.setup>, email: string, password: string) => {
  if (email) await user.type(screen.getByLabelText(/^Correo/), email)
  if (password) await user.type(screen.getByLabelText(/^Contraseña inicial/), password)
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

describe('StaffUserForm', () => {
  it('creates a front desk account by default, says so and reads the list again', async () => {
    const user = userEvent.setup()
    const sent = creates()
    render(form())

    await fill(user, 'nueva@clinica.test', '12345678')
    await submit(user)

    expect(await screen.findByText('Creamos la cuenta de nueva@clinica.test.')).toBeInTheDocument()
    expect(sent).toEqual([{ email: 'nueva@clinica.test', password: '12345678', role: 'employee' }])
    expect(router.refresh).toHaveBeenCalledOnce()
    // Ready for the next one
    expect(screen.getByLabelText(/^Correo/)).toHaveValue('')
  })

  it('creates an administration account too', async () => {
    const user = userEvent.setup()
    const sent = creates()
    render(form())

    await fill(user, 'jefa@clinica.test', '12345678')
    await user.selectOptions(screen.getByLabelText('Rol'), 'Administración')
    await submit(user)

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ role: 'admin' })
  })

  it('says what is wrong next to each field, sends nothing and moves the focus there', async () => {
    const user = userEvent.setup()
    const sent = creates()
    render(form())

    await fill(user, 'ana', '123')
    await submit(user)

    const email = screen.getByLabelText(/^Correo/)
    expect(email).toHaveAccessibleDescription(
      'Error: Escribe un correo válido, como nombre@clinica.mx.',
    )
    expect(screen.getByLabelText(/^Contraseña inicial/)).toHaveAccessibleDescription(
      expect.stringContaining('La contraseña debe tener al menos 8 caracteres.'),
    )
    expect(email).toHaveFocus()
    expect(sent).toEqual([])
  })

  it('says so when the email already has an account', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/users', () => HttpResponse.json({}, { status: 409 })))
    render(form())

    await fill(user, 'recepcion@clinica.test', '12345678')
    await submit(user)

    expect(await screen.findByText('No pudimos crear la cuenta')).toBeInTheDocument()
    expect(screen.getByText('Ese correo ya tiene una cuenta.')).toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while sending', async () => {
    const user = userEvent.setup()
    const sent = creates()
    render(form())
    await fill(user, 'nueva@clinica.test', '12345678')
    const element = screen.getByRole('button', { name: 'Crear cuenta' }).closest('form')!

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
