import type { MetadataRoute } from 'next'
import { env } from '@/config/env'
import { LOCALES } from '@/i18n/config'

// The public pages worth finding in a search engine, as paths after the language. The sign-in
// page and the private areas stay out (see robots.ts)
export const SITEMAP_PATHS = ['', '/services', '/doctors', '/register'] as const

const absolute = (path: string) => new URL(path, env.SITE_URL).toString()

// /sitemap.xml: each public page in each language, with its versions in the other languages
// (hreflang), so search engines show visitors the one in theirs
export default function sitemap(): MetadataRoute.Sitemap {
  return SITEMAP_PATHS.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: absolute(`/${locale}${path}`),
      alternates: {
        languages: Object.fromEntries(
          LOCALES.map((other) => [other, absolute(`/${other}${path}`)]),
        ),
      },
    })),
  )
}
