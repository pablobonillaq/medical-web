'use server'

import { updateTag } from 'next/cache'
import { getSession } from '@/auth/session'

export type CatalogTag = 'services' | 'doctors'

// The public catalog is cached for hours (see catalog.ts and ADR 0007). After the administrator
// changes it, this Server Action expires it, so the next visitor reads it from the API again.
// Like any Server Action it can be called by anyone: only an administrator's call counts
export async function refreshCatalog(tag: CatalogTag): Promise<void> {
  const session = await getSession()
  if (session?.user.role !== 'admin') return
  updateTag(tag)
}
