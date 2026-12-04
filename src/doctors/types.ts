// One block of a doctor's weekly schedule, as the API answers it (medical-api, schedules):
// dayOfWeek from 1 (Monday) to 7 (Sunday), times in the clinic's time, "09:00"
export type ScheduleBlock = {
  dayOfWeek: number
  start: string
  end: string
}

// Time off of a doctor, as the API answers it: from startsAt to endsAt (instants, ISO 8601),
// with an optional reason. Patients can't book in it
export type TimeOff = {
  id: string
  startsAt: string
  endsAt: string
  reason: string | null
}
