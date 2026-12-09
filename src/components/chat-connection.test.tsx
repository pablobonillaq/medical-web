import { render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { describe, expect, it, vi } from 'vitest'
import { chatStarted, chatStopped } from '@/store/chat-slice'
import { makeStore } from '@/store/store'
import { ChatConnection } from './chat-connection'

describe('ChatConnection', () => {
  it('starts the chat for its role, and stops it when it leaves the page', () => {
    const store = makeStore()
    const dispatch = vi.spyOn(store, 'dispatch')
    const page = (connected: boolean) => (
      <Provider store={store}>{connected && <ChatConnection role="employee" />}</Provider>
    )

    const { rerender, container } = render(page(true))
    expect(dispatch).toHaveBeenLastCalledWith(chatStarted({ role: 'employee' }))
    expect(container).toBeEmptyDOMElement()

    rerender(page(false))
    expect(dispatch).toHaveBeenLastCalledWith(chatStopped())
  })
})
