import { requireSession } from '@/auth/guard'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { NewPatientForm } from './new-patient-form'

type NewPatientProps = {
  locale: Locale
  labels: Dictionary['newPatientPage']
}

// The front desk's form to register a patient, behind the check of the session on the server.
// It reads the session, so the page puts it behind <Suspense>
export async function NewPatient({ locale, labels }: NewPatientProps) {
  await requireSession({ path: '/front-desk/patients/new', roles: ['employee'] })
  return <NewPatientForm locale={locale} labels={labels} />
}

// aria-busy and a text for screen readers say that the form is loading
export function NewPatientFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-2/3" />
    </div>
  )
}
