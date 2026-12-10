import { serverApiRequest } from '@/api/server'
import type { Role } from '@/auth/types'
import type { AdminUser } from './types'

// Every account, or those of one role, the newest first, read on the server with the
// administrator's session. Throws an ApiError if the API cannot answer (see serverApiRequest)
export async function getUsers(role?: Role): Promise<AdminUser[]> {
  const query = role ? `?${new URLSearchParams({ role })}` : ''
  const { users } = await serverApiRequest<{ users: AdminUser[] }>(`/users${query}`)
  return users
}
