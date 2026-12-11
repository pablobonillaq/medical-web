import { serverApiRequest } from '@/api/server'
import type { AdminDoctor } from './types'

// Every doctor, also those whose account is turned off, sorted by last name, read on the server
// with the administrator's session: the public catalog (src/catalog) only has the active ones.
// Throws an ApiError if the API cannot answer (see serverApiRequest)
export async function getAllDoctors(): Promise<AdminDoctor[]> {
  const { doctors } = await serverApiRequest<{ doctors: AdminDoctor[] }>(
    '/doctors?includeInactive=true',
  )
  return doctors
}
