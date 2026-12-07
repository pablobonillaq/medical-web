import { lang } from 'next/root-params'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import ProfilePage, { generateMetadata } from './page'

// Outside a Next.js request: the language of the URL and the cookies are set by hand
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}))

describe('ProfilePage', () => {
  it('has its heading in the static shell and the profile streaming in', async () => {
    vi.mocked(lang).mockResolvedValue('en')
    const container = document.createElement('div')

    container.innerHTML = renderToStaticMarkup(await ProfilePage())

    expect(container.querySelector('h1')?.textContent).toBe('My profile')
    expect(container.querySelector('[aria-busy="true"]')?.textContent).toBe('Loading your profile…')
  })

  it('links to the medical history and the files', async () => {
    vi.mocked(lang).mockResolvedValue('es')
    const container = document.createElement('div')

    container.innerHTML = renderToStaticMarkup(await ProfilePage())

    const link = container.querySelector('a[href="/es/profile/medical-history"]')
    expect(link?.textContent).toBe('Ver mis antecedentes médicos')
    expect(link?.closest('section')?.querySelector('h2')?.textContent).toBe('Mi expediente')
    const files = container.querySelector('a[href="/es/profile/files"]')
    expect(files?.textContent).toBe('Ver mis archivos')
    expect(files?.closest('section')).toBe(link?.closest('section'))
  })

  it('links to who opened the record', async () => {
    vi.mocked(lang).mockResolvedValue('es')
    const container = document.createElement('div')

    container.innerHTML = renderToStaticMarkup(await ProfilePage())

    const link = container.querySelector('a[href="/es/profile/access-log"]')
    expect(link?.textContent).toBe('Ver quién consultó mi expediente')
    expect(link?.closest('section')?.querySelector('h2')?.textContent).toBe('Privacidad')
  })

  it('names the page', async () => {
    vi.mocked(lang).mockResolvedValue('es')

    expect(await generateMetadata()).toEqual({ title: 'Mi perfil' })
  })
})
