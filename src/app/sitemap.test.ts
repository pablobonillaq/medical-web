import { describe, expect, it } from 'vitest'
import sitemap from './sitemap'

describe('sitemap', () => {
  it('lists each public page in each language, with its other language', () => {
    const pages = sitemap()

    expect(pages.map(({ url }) => url)).toEqual([
      'http://localhost:3001/es',
      'http://localhost:3001/en',
      'http://localhost:3001/es/services',
      'http://localhost:3001/en/services',
      'http://localhost:3001/es/doctors',
      'http://localhost:3001/en/doctors',
      'http://localhost:3001/es/register',
      'http://localhost:3001/en/register',
    ])
    expect(pages[2].alternates).toEqual({
      languages: {
        es: 'http://localhost:3001/es/services',
        en: 'http://localhost:3001/en/services',
      },
    })
  })
})
