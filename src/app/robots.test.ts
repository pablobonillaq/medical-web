import { describe, expect, it } from 'vitest'
import { SITEMAP_PATHS } from './sitemap'
import robots from './robots'

// Whether a rule of robots.txt covers a path: its start, or the whole path when it ends in $
const covers = (rule: string, path: string) =>
  rule.endsWith('$') ? path === rule.slice(0, -1) : path.startsWith(rule)

describe('robots', () => {
  it('keeps search engines out of the API and the private areas, and points to the sitemap', () => {
    const { rules, sitemap } = robots()

    expect(rules).toMatchObject({ userAgent: '*', allow: '/' })
    const { disallow } = rules as { disallow: string[] }
    for (const path of ['/api/health', '/es/account', '/en/admin/users', '/es/doctor/agenda']) {
      expect(disallow.some((rule) => covers(rule, path))).toBe(true)
    }
    expect(sitemap).toBe('http://localhost:3001/sitemap.xml')
  })

  it('lets them visit every page of the sitemap', () => {
    const { disallow } = robots().rules as { disallow: string[] }

    for (const path of SITEMAP_PATHS.flatMap((page) => [`/es${page}`, `/en${page}`])) {
      expect(disallow.some((rule) => covers(rule, path))).toBe(false)
    }
  })
})
