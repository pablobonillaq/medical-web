import { serverApiRequest } from '@/api/server'
import type { TimeOff } from './types'

// A doctor's time off that has not ended yet, the earliest first, read on the server with the
// visitor's session. Throws an ApiError if the API cannot answer (see serverApiRequest)
export async function getTimeOff(doctorId: string): Promise<TimeOff[]> {
  const { timeOff } = await serverApiRequest<{ timeOff: TimeOff[] }>(
    `/doctors/${encodeURIComponent(doctorId)}/time-off`,
  )
  return timeOff.map(({ id, startsAt, endsAt, reason }) => ({ id, startsAt, endsAt, reason }))
}
