import Link from 'next/link'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { getMedicalHistory } from '@/medical-records/medical-history'
import type { MedicalHistory } from '@/medical-records/types'
import { getMyProfile } from '@/patients/profile'
import { MedicalHistoryDetails, historyUpdated } from './medical-history-details'

type MyMedicalHistoryProps = {
  locale: Locale
  labels: Dictionary['myMedicalHistoryPage']
  fields: Dictionary['medicalHistory']
}

// The signed-in patient's medical history, to read: only the treating doctor changes it. It
// reads the session, so the page puts it behind <Suspense>
export async function MyMedicalHistory({ locale, labels, fields }: MyMedicalHistoryProps) {
  await requireSession({ path: '/profile/medical-history', roles: ['patient'] })

  let history: MedicalHistory | null
  try {
    const { id } = await getMyProfile()
    history = await getMedicalHistory(id)
  } catch {
    return (
      <Alert variant="warning" title={labels.unavailableTitle}>
        {labels.unavailable}
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {history ? (
        <>
          <p className="text-muted-foreground">{historyUpdated(history, locale, fields)}</p>
          <MedicalHistoryDetails history={history} labels={fields} />
        </>
      ) : (
        <p className="text-muted-foreground">{fields.none}</p>
      )}
      <Link
        href={`/${locale}/profile`}
        className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
      >
        {labels.back}
      </Link>
    </div>
  )
}

// aria-busy and a text for screen readers say that the history is loading
export function MyMedicalHistoryFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-6 w-full" />
    </div>
  )
}
