import { server } from '@mocks/node'
import { testUsers } from '@mocks/session'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { Provider } from 'react-redux'
import { unreadLoaded } from '@/store/chat-slice'
import { makeStore } from '@/store/store'
import { StoreProvider } from '@/store/store-provider'
import { AccountMenu } from './account-menu'

// Outside Next.js there is no router: the test checks where the menu sends the visitor
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { replace: vi.fn(), refresh: vi.fn() }

beforeEach(() => {
  router.replace = vi.fn()
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const renderMenu = (
  labels = es.account,
  locale: 'es' | 'en' = 'es',
  user: (typeof testUsers)[keyof typeof testUsers] = testUsers.employee,
) =>
  render(
    <StoreProvider>
      <ToastProvider>
        <AccountMenu user={user} locale={locale} labels={labels} />
      </ToastProvider>
    </StoreProvider>,
  )

describe('AccountMenu', () => {
  it('says who is signed in and with which role', () => {
    renderMenu()

    expect(screen.getByText(/Sesión iniciada como/).parentElement).toHaveTextContent(
      'Sesión iniciada como recepcion@clinica.test · Recepción',
    )
  })

  it('links to the account page in the language of the page', () => {
    renderMenu()

    expect(screen.getByRole('link', { name: 'Mi cuenta' })).toHaveAttribute('href', '/es/account')
  })

  it('links patients to their profile, their appointments and their messages too', () => {
    renderMenu(es.account, 'es', testUsers.patient)

    expect(screen.getByRole('link', { name: 'Mi perfil' })).toHaveAttribute('href', '/es/profile')
    expect(screen.getByRole('link', { name: 'Mis citas' })).toHaveAttribute(
      'href',
      '/es/appointments',
    )
    expect(screen.getByRole('link', { name: 'Mensajes' })).toHaveAttribute('href', '/es/messages')
    expect(screen.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mi agenda' })).not.toBeInTheDocument()
  })

  it('links the front desk to its agenda, the patients and the messages, not to the patient area', () => {
    renderMenu()

    expect(screen.getByRole('link', { name: 'Agenda' })).toHaveAttribute(
      'href',
      '/es/front-desk/agenda',
    )
    expect(screen.getByRole('link', { name: 'Pacientes' })).toHaveAttribute(
      'href',
      '/es/front-desk/patients',
    )
    expect(screen.getByRole('link', { name: 'Mensajes' })).toHaveAttribute(
      'href',
      '/es/front-desk/messages',
    )
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mis citas' })).not.toBeInTheDocument()
  })

  it('links doctors to their agenda, schedule and time off, and to no other area', () => {
    renderMenu(es.account, 'es', testUsers.doctor)

    expect(screen.getByRole('link', { name: 'Mi agenda' })).toHaveAttribute(
      'href',
      '/es/doctor/agenda',
    )
    expect(screen.getByRole('link', { name: 'Mi horario' })).toHaveAttribute(
      'href',
      '/es/doctor/schedule',
    )
    expect(screen.getByRole('link', { name: 'Mis días libres' })).toHaveAttribute(
      'href',
      '/es/doctor/time-off',
    )
    expect(screen.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mis citas' })).not.toBeInTheDocument()
  })

  it.each([
    [{ a: 1 }, 'Mensajes 1 sin leer'],
    [{ a: 2, b: 1 }, 'Mensajes 3 sin leer'],
  ])('shows %j unread next to the messages, as "%s"', (unread, name) => {
    const store = makeStore()
    store.dispatch(unreadLoaded(unread))

    render(
      <Provider store={store}>
        <ToastProvider>
          <AccountMenu user={testUsers.patient} locale="es" labels={es.account} />
        </ToastProvider>
      </Provider>,
    )

    expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/es/messages')
  })

  it('links administrators to the accounts, the services, the doctors and the access log, and to no other area', () => {
    renderMenu(es.account, 'es', testUsers.admin)

    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute(
      'href',
      '/es/admin/users',
    )
    expect(screen.getByRole('link', { name: 'Catálogo de servicios' })).toHaveAttribute(
      'href',
      '/es/admin/services',
    )
    expect(screen.getByRole('link', { name: 'Equipo médico' })).toHaveAttribute(
      'href',
      '/es/admin/doctors',
    )
    expect(screen.getByRole('link', { name: 'Registro de accesos' })).toHaveAttribute(
      'href',
      '/es/admin/audit',
    )
    expect(screen.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Mensajes/ })).not.toBeInTheDocument()
  })

  it('signs out and goes to the home page', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })))
    renderMenu()

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/es'))
    expect(router.refresh).toHaveBeenCalled()
  })

  it('announces that the session could not be closed and stays on the page', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/auth/logout', () => HttpResponse.error()))
    renderMenu()

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByText(/No pudimos cerrar tu sesión/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cerrar tu sesión')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('speaks the language of the page', () => {
    renderMenu(en.account, 'en')

    expect(screen.getByText(/Front desk/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})
