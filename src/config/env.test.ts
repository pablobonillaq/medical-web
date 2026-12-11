import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

describe('parseEnv', () => {
  it('points to the API on port 3000 and the app on port 3001 by default', () => {
    expect(parseEnv({})).toEqual({
      API_URL: 'http://localhost:3000',
      SITE_URL: 'http://localhost:3001',
    })
  })

  it('accepts other http or https URLs', () => {
    expect(
      parseEnv({ API_URL: 'https://api.clinica.test', SITE_URL: 'https://clinica.test' }),
    ).toEqual({
      API_URL: 'https://api.clinica.test',
      SITE_URL: 'https://clinica.test',
    })
  })

  it('rejects a value that is not an http or https URL', () => {
    expect(() => parseEnv({ API_URL: 'localhost:3000' })).toThrow(
      'API_URL must be an http or https URL',
    )
    expect(() => parseEnv({ SITE_URL: 'ftp://clinica.test' })).toThrow(
      'SITE_URL must be an http or https URL',
    )
  })
})
