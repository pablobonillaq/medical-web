import { describe, expect, it } from 'vitest'
import { apiRewrites, SOCKET_PATH } from './rewrites'

describe('apiRewrites', () => {
  it('forwards every /api path to the API, without the /api prefix', () => {
    expect(apiRewrites('http://localhost:3000')).toContainEqual({
      source: '/api/:path*',
      destination: 'http://localhost:3000/:path*',
    })
  })

  it("forwards the chat's live connection to the path where the API listens, before the rest", () => {
    expect(apiRewrites('http://localhost:3000')[0]).toEqual({
      source: SOCKET_PATH,
      destination: 'http://localhost:3000/socket.io/',
    })
    expect(SOCKET_PATH).toBe('/api/socket.io')
  })

  it('ignores a trailing slash in the API URL', () => {
    expect(apiRewrites('https://api.clinica.test/').map(({ destination }) => destination)).toEqual([
      'https://api.clinica.test/socket.io/',
      'https://api.clinica.test/:path*',
    ])
  })
})
