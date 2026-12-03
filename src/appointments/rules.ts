import { MIN_PATIENT_NOTICE_HOURS } from '@/config/clinic'
import type { Appointment } from './types'

export type PatientActions = {
  // Only a booked appointment that has not started can be confirmed
  canConfirm: boolean
  // Booked or confirmed, with enough notice
  canCancel: boolean
  // The same rule as cancelling: a new time needs the same notice
  canReschedule: boolean
  // Booked or confirmed and not started, but too close to change here: the patient calls
  tooLateToCancel: boolean
}

// What a patient may do with an appointment now, by the API's rules. The API checks again: this
// only decides which buttons to show
export function patientActions(
  { status, startsAt }: Pick<Appointment, 'status' | 'startsAt'>,
  now: Date,
): PatientActions {
  const hoursLeft = (Date.parse(startsAt) - now.getTime()) / 3_600_000
  const active = status === 'scheduled' || status === 'confirmed'
  const upcoming = hoursLeft > 0
  const withNotice = active && hoursLeft >= MIN_PATIENT_NOTICE_HOURS

  return {
    canConfirm: status === 'scheduled' && upcoming,
    canCancel: withNotice,
    canReschedule: withNotice,
    tooLateToCancel: active && upcoming && hoursLeft < MIN_PATIENT_NOTICE_HOURS,
  }
}

export type StaffActions = {
  // A booked appointment that has not started, as when patients confirm
  canConfirm: boolean
  // Booked or confirmed and already started: the patient came, or did not
  canRecordAttendance: boolean
}

// What the front desk may do with an appointment now, by the API's rules. The staff have no
// notice to give, and record the outcome once the appointment started
export function staffActions(
  { status, startsAt }: Pick<Appointment, 'status' | 'startsAt'>,
  now: Date,
): StaffActions {
  const started = Date.parse(startsAt) <= now.getTime()
  return {
    canConfirm: status === 'scheduled' && !started,
    canRecordAttendance: (status === 'scheduled' || status === 'confirmed') && started,
  }
}

// What a doctor may do with one of their appointments now: only record the attendance, once it
// started. Confirming is for the patient and the front desk
export function doctorActions(
  appointment: Pick<Appointment, 'status' | 'startsAt'>,
  now: Date,
): StaffActions {
  return { ...staffActions(appointment, now), canConfirm: false }
}
