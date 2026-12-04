import { serverApiRequest } from '@/api/server'
import type { MedicalHistory } from './types'

// A patient's medical history, read on the server with the visitor's session: the patient
// themselves or a doctor who treats them. null when nothing has been recorded yet. Throws an
// ApiError if the API cannot give it: 404 also when the visitor may not open the record, so the
// answer doesn't reveal whether the patient exists (see serverApiRequest)
export async function getMedicalHistory(patientId: string): Promise<MedicalHistory | null> {
  const { medicalHistory } = await serverApiRequest<{ medicalHistory: MedicalHistory | null }>(
    `/patients/${encodeURIComponent(patientId)}/medical-history`,
  )
  return medicalHistory
}
