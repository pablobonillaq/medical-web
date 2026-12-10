import { server } from '@mocks/node'
import { fakeToken, testUsers } from '@mocks/session'
import { http, HttpResponse } from 'msw/http'
import { updateTag } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { describe, expect, it, vi } from 'vitest'
import { refreshCatalog } from './actions'

// Outside a Next.js request: the session is set by hand, and the cache is a spy
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/cache', () => ({ updateTag: vi.fn() }))

const signedIn = (user: (typeof testUsers)[keyof typeof testUsers]) => {
  const token = fakeToken({ sub: user.id, exp: Date.now() / 1000 + 3600 })
  vi.mocked(cookies).mockResolvedValue({
    get: () => ({ name: 'access_token', value: token }),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
  vi.mocked(headers).mockResolvedValue(new Headers() as Awaited<ReturnType<typeof headers>>)
  server.use(http.get('http://localhost:3000/auth/me', () => HttpResponse.json({ user })))
}

describe('refreshCatalog', () => {
  it('expires the cached list when an administrator changed it', async () => {
    vi.mocked(updateTag).mockClear()
    signedIn(testUsers.admin)

    await refreshCatalog('services')

    expect(updateTag).toHaveBeenCalledWith('services')
  })

  it('does nothing for anyone else', async () => {
    vi.mocked(updateTag).mockClear()
    signedIn(testUsers.employee)

    await refreshCatalog('doctors')

    expect(updateTag).not.toHaveBeenCalled()
  })
})
