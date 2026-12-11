import { testAdminUsers } from '@mocks/admin'
import { server } from '@mocks/node'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminUser } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { UserActions } from './user-actions'

// Outside Next.js there is no router: the test checks that the list is read again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

// The Server Action that refreshes the public catalog
vi.mock('@/catalog/actions', () => ({ refreshCatalog: vi.fn(async () => {}) }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  vi.mocked(refreshCatalog).mockClear()
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const [, turnedOff, frontDesk, doctor] = testAdminUsers

const renderActions = (user: AdminUser) =>
  render(
    <StoreProvider>
      <ToastProvider>
        <UserActions user={user} labels={es.usersPage} roles={es.account.roles} />
      </ToastProvider>
    </StoreProvider>,
  )

// The changes the browser sends
const changes = () => {
  const sent: unknown[] = []
  server.use(
    http.patch('*/api/users/:id', async ({ request }) => {
      const body = (await request.json()) as object
      sent.push(body)
      return HttpResponse.json({ user: { ...frontDesk, ...body } })
    }),
  )
  return sent
}

describe('UserActions', () => {
  it('moves a front desk account to the administration, and back', async () => {
    const user = userEvent.setup()
    const sent = changes()
    renderActions(frontDesk)

    await user.click(
      screen.getByRole('button', {
        name: 'Pasar a administración la cuenta de recepcion@clinica.test',
      }),
    )

    expect(
      await screen.findByText('La cuenta de recepcion@clinica.test ahora es de Administración.'),
    ).toBeInTheDocument()
    expect(sent).toEqual([{ role: 'admin' }])
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('offers an administrator the front desk instead', () => {
    renderActions({ ...frontDesk, role: 'admin' })

    expect(screen.getByRole('button', { name: /^Pasar a recepción/ })).toBeInTheDocument()
  })

  it("doesn't offer another role to doctors and patients", () => {
    renderActions(doctor)

    expect(screen.queryByRole('button', { name: /^Pasar a/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Desactivar/ })).toBeInTheDocument()
  })

  it('turns an account off only after confirming, and keeps it when asked', async () => {
    const user = userEvent.setup()
    const sent = changes()
    renderActions(frontDesk)
    const button = screen.getByRole('button', {
      name: 'Desactivar la cuenta de recepcion@clinica.test',
    })

    await user.click(button)
    const dialog = screen.getByRole('dialog', { name: '¿Desactivar esta cuenta?' })
    expect(dialog).toHaveTextContent('recepcion@clinica.test ya no podrá iniciar sesión')
    await user.click(within(dialog).getByRole('button', { name: 'No, mantenerla' }))
    expect(sent).toEqual([])

    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Sí, desactivar' }))

    expect(
      await screen.findByText('Desactivaste la cuenta de recepcion@clinica.test.'),
    ).toBeInTheDocument()
    expect(sent).toEqual([{ active: false }])
    expect(router.refresh).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('turns an account on again at once', async () => {
    const user = userEvent.setup()
    const sent = changes()
    renderActions(turnedOff)

    await user.click(screen.getByRole('button', { name: /^Activar/ }))

    expect(
      await screen.findByText('Activaste la cuenta de antes@clinica.test.'),
    ).toBeInTheDocument()
    expect(sent).toEqual([{ active: true }])
    // Not a doctor: the public catalog stays as it is
    expect(refreshCatalog).not.toHaveBeenCalled()
  })

  it("refreshes the public doctors when a doctor's account changes", async () => {
    const user = userEvent.setup()
    const sent = changes()
    renderActions(doctor)

    await user.click(screen.getByRole('button', { name: /^Desactivar/ }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, desactivar' }),
    )

    await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce())
    expect(sent).toEqual([{ active: false }])
    expect(refreshCatalog).toHaveBeenCalledWith('doctors')
  })

  it('changes one account at a time: the other rows wait', async () => {
    const user = userEvent.setup()
    let answer: () => void = () => {}
    server.use(
      http.patch('*/api/users/:id', async () => {
        await new Promise<void>((resolve) => (answer = resolve))
        return HttpResponse.json({ user: { ...frontDesk, role: 'admin' } })
      }),
    )
    render(
      <StoreProvider>
        <ToastProvider>
          <UserActions user={frontDesk} labels={es.usersPage} roles={es.account.roles} />
          <UserActions user={turnedOff} labels={es.usersPage} roles={es.account.roles} />
        </ToastProvider>
      </StoreProvider>,
    )

    await user.click(
      screen.getByRole('button', { name: /^Pasar a administración la cuenta de recepcion/ }),
    )

    expect(
      screen.getByRole('button', { name: /^Pasar a administración la cuenta de antes/ }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Activar/ })).toBeDisabled()
    answer()
    await waitFor(() => expect(screen.getByRole('button', { name: /^Activar/ })).toBeEnabled())
  })

  it('says in the dialog why it could not turn it off, and next to the row afterwards', async () => {
    const user = userEvent.setup()
    server.use(http.patch('*/api/users/:id', () => HttpResponse.json({}, { status: 404 })))
    renderActions(frontDesk)

    await user.click(screen.getByRole('button', { name: /^Desactivar/ }))
    await user.click(screen.getByRole('button', { name: 'Sí, desactivar' }))

    const dialog = screen.getByRole('dialog')
    expect(
      await within(dialog).findByText('Ya no encontramos esta cuenta. Recarga la página.'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'No, mantenerla' }))
    // Next to the row, out of the closed dialog
    expect(
      screen.getByText('Ya no encontramos esta cuenta. Recarga la página.', {
        selector: 'p[role="alert"]',
      }),
    ).toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
