import { testConversation } from '@mocks/chat'
import { server } from '@mocks/node'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConversationStatus } from '@/chat/types'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ConversationStatusAction } from './conversation-status-action'

// Outside Next.js there is no router: the test checks that the conversation is read again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const renderAction = (status: ConversationStatus) =>
  render(
    <StoreProvider>
      <ToastProvider>
        <ConversationStatusAction
          conversationId={testConversation.id}
          status={status}
          patientName="Luz Méndez"
          labels={es.frontDeskChatPage}
        />
      </ToastProvider>
    </StoreProvider>,
  )

describe('ConversationStatusAction', () => {
  it.each([
    ['open', 'Cerrar conversación', 'closed', 'Cerraste la conversación con Luz Méndez.'],
    ['closed', 'Reabrir conversación', 'open', 'Reabriste la conversación con Luz Méndez.'],
  ] as const)(
    'changes a conversation %s with "%s", says so and reads it again',
    async (status, button, sent, message) => {
      const user = userEvent.setup()
      const bodies: unknown[] = []
      server.use(
        http.patch('*/api/conversations/:id/status', async ({ request }) => {
          bodies.push(await request.json())
          return HttpResponse.json({ conversation: { ...testConversation, status: sent } })
        }),
      )
      renderAction(status)

      await user.click(screen.getByRole('button', { name: button }))

      expect(await screen.findByText(message)).toBeInTheDocument()
      expect(bodies).toEqual([{ status: sent }])
      expect(router.refresh).toHaveBeenCalledOnce()
    },
  )

  it('says why it could not change it, and reads nothing again', async () => {
    const user = userEvent.setup()
    server.use(http.patch('*/api/conversations/:id/status', () => HttpResponse.error()))
    renderAction('open')

    await user.click(screen.getByRole('button', { name: 'Cerrar conversación' }))

    expect(
      await screen.findByText(
        'No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toHaveAttribute('role', 'alert')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cerrar conversación' })).toBeEnabled(),
    )
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
