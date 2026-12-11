import { expect, test } from '@playwright/test'

test('search engines find the sitemap and stay out of the private areas', async ({ request }) => {
  const robots = await request.get('/robots.txt')

  expect(robots.ok()).toBe(true)
  const rules = await robots.text()
  expect(rules).toContain('Disallow: /es/admin/')
  expect(rules).not.toContain('Disallow: /es/doctors')
  expect(rules).toContain('Sitemap: http://localhost:3001/sitemap.xml')

  const sitemap = await request.get('/sitemap.xml')

  expect(sitemap.ok()).toBe(true)
  expect(sitemap.headers()['content-type']).toContain('xml')
  const pages = await sitemap.text()
  expect(pages).toContain('<loc>http://localhost:3001/es/doctors</loc>')
  expect(pages).toContain('hreflang="en"')
  expect(pages).not.toContain('/es/account')
})
