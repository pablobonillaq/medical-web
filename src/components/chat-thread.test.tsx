import { testConversation, testMessages } from '@mocks/chat'
import { server } from '@mocks/node'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { renderToString } from 'react-dom/server'
import { Provider } from 'react-redux'
import { describe, expect, it } from 'vitest'
import type { ChatMessage, Conversation } from '@/chat/types'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { messageReceived } from '@/store/chat-slice'
import { makeStore } from '@/store/store'
import { StoreProvider } from '@/store/store-provider'
import { ChatThread } from './chat-thread'

type ThreadOptions = {
  conversation?: Conversation | null
  messages?: ChatMessage[]
  nextCursor?: string | null
  side?: 'patient' | 'clinic'
  dictionary?: typeof es
}

// Nothing unread by default: marking it as read is a request of its own (see its test)
const chatThread = ({
  conversation = { ...testConversation, unreadCount: 0 },
  messages = testMessages,
  nextCursor = null,
  side = 'patient',
  dictionary = es,
}: ThreadOptions = {}) => (
  <ChatThread
    conversation={conversation}
    messages={messages}
    nextCursor={nextCursor}
    side={side}
    locale={dictionary === es ? 'es' : 'en'}
    labels={dictionary.chat}
  />
)

const thread = (options?: ThreadOptions) => <StoreProvider>{chatThread(options)}</StoreProvider>

// With a store of its own, to send it what arrives live
const liveThread = () => {
  const store = makeStore()
  render(<Provider store={store}>{chatThread()}</Provider>)
  return store
}

// The messages the browser sends, and where
const sends = () => {
  const sent: { path: string; body: unknown }[] = []
  server.use(
    http.post('*/api/conversations/:id/messages', async ({ request }) => {
      const body = (await request.json()) as { body: string }
      sent.push({ path: new URL(request.url).pathname, body })
      return HttpResponse.json(
        {
          message: {
            ...testMessages[0],
            id: `sent-${sent.length}`,
            body: body.body,
            createdAt: '2026-12-03T17:00:00.000Z',
          },
          conversation: testConversation,
        },
        { status: 201 },
      )
    }),
  )
  return sent
}

const write = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByLabelText(/^Mensaje/), text)
  await user.click(screen.getByRole('button', { name: 'Enviar' }))
}

describe('ChatThread', () => {
  it('shows the messages, the oldest first, who wrote each one and when', () => {
    render(thread())

    const [mine, reply] = within(screen.getByRole('log', { name: 'Conversación' })).getAllByRole(
      'listitem',
    )
    expect(mine).toHaveTextContent('Tú · 2 dic 2026, 10:00')
    expect(mine).toHaveTextContent('¿Puedo llevar mis estudios a la consulta?')
    expect(reply).toHaveTextContent('Recepción · 2 dic 2026, 10:05')
    expect(within(reply).getByRole('time')).toHaveAttribute('datetime', testMessages[1].createdAt)
  })

  it("shows the front desk the patient's name, and its own messages as its own", () => {
    render(thread({ side: 'clinic', dictionary: en }))

    const [fromPatient, reply] = screen.getAllByRole('listitem')
    expect(fromPatient).toHaveTextContent('Luz Méndez · Dec 2, 2026, 10:00 AM')
    expect(reply).toHaveTextContent(/^You ·/)
  })

  it('marks the unread messages as read, and nothing when there are none', async () => {
    const read: string[] = []
    server.use(
      http.post('*/api/conversations/:id/read', ({ params }) => {
        read.push(params.id as string)
        return HttpResponse.json({ conversation: { ...testConversation, unreadCount: 0 } })
      }),
    )

    const { unmount } = render(thread({ conversation: testConversation }))
    await waitFor(() => expect(read).toEqual([testConversation.id]))
    unmount()
    render(thread())

    expect(read).toEqual([testConversation.id])
  })

  it('invites the patient to write the first message, which starts the conversation', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(thread({ conversation: null, messages: [] }))

    expect(
      screen.getByText(
        'Todavía no hay mensajes. Escribe tu pregunta y recepción te responderá aquí.',
      ),
    ).toBeInTheDocument()
    await write(user, '  Hola, ¿atienden el sábado?  ')

    expect(await screen.findByRole('log')).toHaveTextContent('Hola, ¿atienden el sábado?')
    expect(screen.getByLabelText(/^Mensaje/)).toHaveValue('')
    // The next one goes to the conversation the first one started
    await write(user, 'Gracias')
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent).toEqual([
      { path: '/api/conversations/me/messages', body: { body: 'Hola, ¿atienden el sábado?' } },
      { path: `/api/conversations/${testConversation.id}/messages`, body: { body: 'Gracias' } },
    ])
  })

  it('asks for the message, sends nothing and leaves the focus on it', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(thread())

    await write(user, '   ')

    const message = screen.getByLabelText(/^Mensaje/)
    expect(message).toHaveAccessibleDescription('Error: Escribe tu mensaje. Hasta 2000 caracteres.')
    expect(message).toHaveFocus()
    expect(message).toHaveAttribute('maxLength', '2000')
    expect(sent).toEqual([])
  })

  it('says so when the message could not be sent, and keeps it', async () => {
    const user = userEvent.setup()
    server.use(http.post('*/api/conversations/:id/messages', () => HttpResponse.error()))
    render(thread())

    await write(user, 'Hola')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos enviar tu mensajeNo pudimos conectar con el servicio.',
    )
    expect(screen.getByLabelText(/^Mensaje/)).toHaveValue('Hola')
  })

  it('loads the earlier messages on demand, before the ones shown', async () => {
    const user = userEvent.setup()
    let asked: URLSearchParams | undefined
    server.use(
      http.get('*/api/conversations/:id/messages', ({ request }) => {
        asked = new URL(request.url).searchParams
        return HttpResponse.json({
          messages: [{ ...testMessages[0], id: 'old-1', body: 'Un mensaje anterior' }],
          nextCursor: null,
        })
      }),
    )
    render(thread({ nextCursor: testMessages[0].id }))

    await user.click(screen.getByRole('button', { name: 'Ver mensajes anteriores' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(asked?.get('before')).toBe(testMessages[0].id)
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Un mensaje anterior')
    // There are no more
    expect(
      screen.queryByRole('button', { name: 'Ver mensajes anteriores' }),
    ).not.toBeInTheDocument()
  })

  it('says so when the earlier messages could not be loaded', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/api/conversations/:id/messages', () => HttpResponse.error()))
    render(thread({ nextCursor: testMessages[0].id }))

    await user.click(screen.getByRole('button', { name: 'Ver mensajes anteriores' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos cargar los mensajes anteriores',
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('tells the patient when the front desk closed the conversation', () => {
    render(thread({ conversation: { ...testConversation, status: 'closed' } }))

    expect(
      screen.getByText('Recepción cerró esta conversación. Si escribes, se abre de nuevo.'),
    ).toBeInTheDocument()
  })

  it('sends only once, however many times it is submitted while sending', async () => {
    const user = userEvent.setup()
    const sent = sends()
    render(thread())
    await user.type(screen.getByLabelText(/^Mensaje/), 'Hola')
    const form = screen.getByRole('button', { name: 'Enviar' }).closest('form')!

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(sent).toHaveLength(1)
  })

  it('adds the messages of its conversation that arrive live, in order, and reads them', async () => {
    const read: string[] = []
    server.use(
      http.post('*/api/conversations/:id/read', ({ params }) => {
        read.push(params.id as string)
        return HttpResponse.json({ conversation: { ...testConversation, unreadCount: 0 } })
      }),
    )
    const store = liveThread()
    const reply = {
      ...testMessages[1],
      id: 'live-1',
      body: 'También puede enviarlos por correo.',
      createdAt: '2026-12-02T16:10:00.000Z',
    }

    act(() => {
      store.dispatch(messageReceived({ message: reply, conversation: testConversation }))
      // One already shown, and one of another conversation, are left out
      store.dispatch(messageReceived({ message: testMessages[0], conversation: testConversation }))
      store.dispatch(
        messageReceived({
          message: { ...reply, id: 'live-2', conversationId: 'other' },
          conversation: { ...testConversation, id: 'other' },
        }),
      )
    })

    const items = within(screen.getByRole('log')).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[2]).toHaveTextContent('Recepción · 2 dic 2026, 10:10')
    expect(items[2]).toHaveTextContent('También puede enviarlos por correo.')
    await waitFor(() => expect(read).toEqual([testConversation.id]))
  })

  it("doesn't mark as read the messages of its own side that arrive live", async () => {
    const read: string[] = []
    server.use(
      http.post('*/api/conversations/:id/read', ({ params }) => {
        read.push(params.id as string)
        return HttpResponse.json({ conversation: testConversation })
      }),
    )
    const store = liveThread()

    act(() => {
      store.dispatch(
        messageReceived({
          message: { ...testMessages[0], id: 'live-mine', createdAt: '2026-12-02T16:20:00.000Z' },
          conversation: testConversation,
        }),
      )
    })

    expect(within(screen.getByRole('log')).getAllByRole('listitem')).toHaveLength(3)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(read).toEqual([])
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(thread())

    expect(within(container).getByRole('button', { name: 'Enviar' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
