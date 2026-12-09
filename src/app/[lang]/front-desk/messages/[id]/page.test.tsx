import { lang } from 'next/root-params'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import FrontDeskChatPage, { generateMetadata, instant } from './page'

// Outside a Next.js request: the language of the URL is set by hand
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))

describe('FrontDeskChatPage', () => {
  it('has its heading and the way back in the static shell, and the conversation streaming in', async () => {
    vi.mocked(lang).mockResolvedValue('en')
    const container = document.createElement('div')

    container.innerHTML = renderToStaticMarkup(
      await FrontDeskChatPage({
        params: Promise.resolve({ lang: 'en', id: 'conversation-1' }),
        searchParams: Promise.resolve({}),
      }),
    )

    expect(container.querySelector('h1')?.textContent).toBe('Conversation')
    expect(container.querySelector('a')).toHaveAttribute('href', '/en/front-desk/messages')
    expect(container.querySelector('a')?.textContent).toBe('Back to the messages')
    expect(container.querySelector('[aria-busy="true"]')?.textContent).toBe(
      'Loading the conversation…',
    )
  })

  it('names the page', async () => {
    vi.mocked(lang).mockResolvedValue('es')

    expect(await generateMetadata()).toEqual({ title: 'Conversación' })
  })

  it('opts out of the static shell check: its URL is only known at request time', () => {
    expect(instant).toBe(false)
  })
})
