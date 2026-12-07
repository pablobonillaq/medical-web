import { serverApiRequest } from '@/api/server'
import type { NotePage } from './types'

// One page of a patient's clinical notes, the newest first, read on the server with the
// session of a doctor who treats them: only they read the notes. Throws an ApiError if the API
// cannot give them (see serverApiRequest)
export async function getClinicalNotes(
  patientId: string,
  { page, pageSize }: { page: number; pageSize: number },
): Promise<NotePage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return serverApiRequest<NotePage>(`/patients/${encodeURIComponent(patientId)}/notes?${query}`)
}
