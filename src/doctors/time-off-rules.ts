import { appointmentDate, appointmentTime, calendarDate } from '@/appointments/format'
import { addDays, clinicDate, clinicDayStart } from '@/config/clinic'
import type { Locale } from '@/i18n/config'
import type { TimeOff } from './types'

// Why a field of the form cannot be sent: the keys of doctorTimeOffPage.fieldErrors
export type TimeOffError = 'required' | 'past' | 'beforeStart'

export type TimeOffErrors = { from?: TimeOffError; to?: TimeOffError }

// The reason, as long as the API takes it (medical-api, schedules.schema.ts)
export const MAX_TIME_OFF_REASON = 200

// The days off as the form asks for them: from one date to another, both included, at the
// clinic. The API takes any range that ends in the future, so the last day can't be before
// today. null when the dates are fine
export function validateTimeOff(
  { from, to }: { from: string; to: string },
  today: string,
): TimeOffErrors | null {
  const errors: TimeOffErrors = {}
  if (!from) errors.from = 'required'
  if (!to) errors.to = 'required'
  else if (to < today) errors.to = 'past'
  else if (from && to < from) errors.to = 'beforeStart'
  return Object.keys(errors).length > 0 ? errors : null
}

// Whole days at the clinic, as instants: from the start of the first day to the start of the
// day after the last one
export const timeOffRange = (from: string, to: string) => ({
  startsAt: clinicDayStart(from),
  endsAt: clinicDayStart(addDays(to, 1)),
})

// When a time off is, in words: "Del jueves, 10 de diciembre de 2026 al viernes, 11 de
// diciembre de 2026", or one date for a single day. A range that is not whole days (the API
// takes any) also says the times
export function timeOffPeriod(
  { startsAt, endsAt }: Pick<TimeOff, 'startsAt' | 'endsAt'>,
  locale: Locale,
  range: string,
) {
  const from = clinicDate(new Date(startsAt))
  // The last day is the one of the last moment before the end
  const to = clinicDate(new Date(Date.parse(endsAt) - 1))
  const whole = timeOffRange(from, to)
  const wholeDays =
    Date.parse(whole.startsAt) === Date.parse(startsAt) &&
    Date.parse(whole.endsAt) === Date.parse(endsAt)
  if (wholeDays && from === to) return calendarDate(from, locale)
  if (wholeDays) {
    return range
      .replace('{from}', calendarDate(from, locale))
      .replace('{to}', calendarDate(to, locale))
  }
  const moment = (instant: string) =>
    `${appointmentDate(instant, locale)}, ${appointmentTime(instant, locale)}`
  return range.replace('{from}', moment(startsAt)).replace('{to}', moment(endsAt))
}
