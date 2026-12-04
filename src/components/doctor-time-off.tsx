import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { clinicDate } from '@/config/clinic'
import { getMyDoctorId } from '@/doctors/schedule'
import { getTimeOff } from '@/doctors/time-off'
import { timeOffPeriod } from '@/doctors/time-off-rules'
import type { TimeOff } from '@/doctors/types'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { TimeOffForm } from './time-off-form'
import { TimeOffList } from './time-off-list'

type DoctorTimeOffProps = {
  locale: Locale
  labels: Dictionary['doctorTimeOffPage']
}

// The signed-in doctor's upcoming time off, read on the server with their session, and the
// form to add more. It reads the session, so the page puts it behind <Suspense>
export async function DoctorTimeOff({ locale, labels }: DoctorTimeOffProps) {
  const { user } = await requireSession({ path: '/doctor/time-off', roles: ['doctor'] })

  let doctorId: string | null
  let timeOff: TimeOff[] = []
  try {
    doctorId = await getMyDoctorId(user.id)
    if (doctorId) timeOff = await getTimeOff(doctorId)
  } catch {
    return (
      <Alert variant="warning" title={labels.unavailableTitle}>
        {labels.unavailable}
      </Alert>
    )
  }
  if (!doctorId) {
    return (
      <Alert variant="warning" title={labels.noProfileTitle}>
        {labels.noProfile}
      </Alert>
    )
  }

  const items = timeOff.map(({ id, startsAt, endsAt, reason }) => ({
    id,
    period: timeOffPeriod({ startsAt, endsAt }, locale, labels.range),
    reason,
  }))

  return (
    <div className="flex flex-col gap-10">
      <TimeOffList doctorId={doctorId} items={items} labels={labels} />
      <section aria-labelledby="add-time-off" className="flex flex-col gap-4">
        <h2 id="add-time-off" className="text-xl font-semibold tracking-tight">
          {labels.add}
        </h2>
        <TimeOffForm doctorId={doctorId} today={clinicDate(new Date())} labels={labels} />
      </section>
    </div>
  )
}

// aria-busy and a text for screen readers say that the time off is loading
export function DoctorTimeOffFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
