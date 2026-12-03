// One block of a doctor's weekly schedule, as the API answers it (medical-api, schedules):
// dayOfWeek from 1 (Monday) to 7 (Sunday), times in the clinic's time, "09:00"
export type ScheduleBlock = {
  dayOfWeek: number
  start: string
  end: string
}
