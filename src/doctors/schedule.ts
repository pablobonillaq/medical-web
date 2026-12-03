import { serverApiRequest } from '@/api/server'
import type { ScheduleBlock } from './types'

// The doctor's profile that belongs to an account. The API shows the staff the whole record,
// with the account it belongs to
type StaffDoctor = { id: string; userId: string }

// The id of the signed-in doctor's profile, read on the server with their session. null when
// the account has no profile. Throws an ApiError if the API cannot answer (see serverApiRequest)
export async function getMyDoctorId(userId: string): Promise<string | null> {
  const { doctors } = await serverApiRequest<{ doctors: StaffDoctor[] }>('/doctors')
  return doctors.find((doctor) => doctor.userId === userId)?.id ?? null
}

// A doctor's weekly schedule, by day and start time. Throws an ApiError if the API cannot
// answer (see serverApiRequest)
export async function getSchedule(doctorId: string): Promise<ScheduleBlock[]> {
  const { blocks } = await serverApiRequest<{ blocks: ScheduleBlock[] }>(
    `/doctors/${encodeURIComponent(doctorId)}/schedule`,
  )
  return blocks.map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end }))
}
