import { serverApiRequest } from '@/api/server'
import type { AuditLogPage } from './types'

type AuditLogQuery = {
  page: number
  pageSize: number
  action?: string
  resource?: string
  actorId?: string
  patientId?: string
  // ISO instants
  from?: string
  to?: string
}

// One page of the audit log, the newest first, read on the server with the administrator's
// session. Throws an ApiError if the API cannot give it (see serverApiRequest)
export async function getAuditLog(query: AuditLogQuery): Promise<AuditLogPage> {
  const params = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => [name, String(value)]),
  )
  return serverApiRequest<AuditLogPage>(`/audit-logs?${params}`)
}
