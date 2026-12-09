import { testConversation } from '@mocks/chat'
import { act, render } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { conversationUpdated } from '@/store/chat-slice'
import { makeStore } from '@/store/store'
import { ChatUpdatesRefresher } from './chat-updates-refresher'

// Outside Next.js there is no router: the test checks that the page is read again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

describe('ChatUpdatesRefresher', () => {
  it('reads the page again when something changes live, and not when it first shows', () => {
    const store = makeStore()
    // A change from before: the page was read with it
    store.dispatch(conversationUpdated({ conversation: testConversation }))
    const { container } = render(
      <Provider store={store}>
        <ChatUpdatesRefresher />
      </Provider>,
    )
    expect(router.refresh).not.toHaveBeenCalled()
    expect(container).toBeEmptyDOMElement()

    act(() => {
      store.dispatch(conversationUpdated({ conversation: { ...testConversation, unreadCount: 0 } }))
    })

    expect(router.refresh).toHaveBeenCalledOnce()
  })
})
