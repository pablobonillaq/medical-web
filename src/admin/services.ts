import { serverApiRequest } from '@/api/server'
import type { AdminService } from './types'

// Every service, also the inactive ones, sorted by name, read on the server with the
// administrator's session: the public catalog (src/catalog) only has the active ones. Throws an
// ApiError if the API cannot answer (see serverApiRequest)
export async function getAllServices(): Promise<AdminService[]> {
  const { services } = await serverApiRequest<{ services: AdminService[] }>(
    '/services?includeInactive=true',
  )
  return services
}
