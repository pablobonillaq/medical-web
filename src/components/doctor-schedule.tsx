import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { getMyDoctorId, getSchedule } from '@/doctors/schedule'
import type { ScheduleBlock } from '@/doctors/types'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { ScheduleEditor } from './schedule-editor'

type DoctorScheduleProps = {
  labels: Dictionary['doctorSchedulePage']
}

// The signed-in doctor's weekly schedule, read on the server with their session, ready to
// change. It reads the session, so the page puts it behind <Suspense>
export async function DoctorSchedule({ labels }: DoctorScheduleProps) {
  const { user } = await requireSession({ path: '/doctor/schedule', roles: ['doctor'] })

  let doctorId: string | null
  let blocks: ScheduleBlock[] = []
  try {
    doctorId = await getMyDoctorId(user.id)
    if (doctorId) blocks = await getSchedule(doctorId)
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

  // The key starts the editor over when the saved schedule comes back from the server
  return (
    <ScheduleEditor
      key={JSON.stringify(blocks)}
      doctorId={doctorId}
      blocks={blocks}
      labels={labels}
    />
  )
}

// aria-busy and a text for screen readers say that the schedule is loading
export function DoctorScheduleFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
