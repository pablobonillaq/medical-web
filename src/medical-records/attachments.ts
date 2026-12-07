import { serverApiRequest } from '@/api/server'
import type { AttachmentPage } from './types'

// One page of a patient's files, the newest first, read on the server with the visitor's
// session. The API decides what each one sees: the doctor every file (the voided ones too, if
// asked), the patient the ones not voided, the front desk only those it uploaded. Throws an
// ApiError if the API cannot give them (see serverApiRequest)
export async function getAttachments(
  patientId: string,
  {
    page,
    pageSize,
    includeVoided = false,
  }: { page: number; pageSize: number; includeVoided?: boolean },
): Promise<AttachmentPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (includeVoided) query.set('includeVoided', 'true')
  return serverApiRequest<AttachmentPage>(
    `/patients/${encodeURIComponent(patientId)}/attachments?${query}`,
  )
}
