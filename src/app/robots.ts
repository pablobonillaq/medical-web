import type { MetadataRoute } from 'next'
import { PROTECTED_PATHS } from '@/auth/protected-paths'
import { env } from '@/config/env'
import { LOCALES } from '@/i18n/config'

// /robots.txt: search engines may visit the public pages, never the API nor the private areas
// of any language (they would only find the sign-in page), and they learn where the sitemap is.
// A rule is the start of a path, so each area is the page itself ($: nothing after it) and what
// is under it: "/es/doctor" alone would also keep them away from the public /es/doctors
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        ...LOCALES.flatMap((locale) =>
          PROTECTED_PATHS.flatMap((path) => [`/${locale}${path}$`, `/${locale}${path}/`]),
        ),
      ],
    },
    sitemap: new URL('/sitemap.xml', env.SITE_URL).toString(),
  }
}
