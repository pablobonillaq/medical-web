import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { getPatient } from '@/patients/patient'
import type { StaffPatient } from '@/patients/types'
import { BookingSteps } from './booking-steps'

type BookForPatientProps = {
  locale: Locale
  // The booking steps' texts, already written for the front desk (see the page)
  labels: Dictionary['bookingPage']
  page: Dictionary['bookForPatientPage']
  params: Promise<{ id: string }>
  // ?service=, ?doctor= and ?date=, as in BookingSteps
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

// The front desk books for a patient: the same steps as when patients book, for the patient of
// the URL, who must exist (404 otherwise). It reads the URL and the session, so the page puts
// it behind <Suspense>
export async function BookForPatient({
  locale,
  labels,
  page,
  params,
  searchParams,
}: BookForPatientProps) {
  const { id } = await params
  await requireSession({ path: `/front-desk/patients/${id}/book`, roles: ['employee'] })

  let patient: StaffPatient | null
  try {
    patient = await getPatient(id)
  } catch {
    return (
      <Alert variant="warning" title={page.unavailableTitle}>
        {page.unavailable}
      </Alert>
    )
  }
  if (!patient) notFound()

  // Called, not rendered as <BookingSteps>: the page renders in one pass (as with timeStep)
  const steps = await BookingSteps({ locale, labels, searchParams, patientId: patient.id })

  return (
    <div className="flex flex-col gap-8">
      <p className="text-lg font-medium">
        {page.forPatient.replace('{name}', `${patient.firstName} ${patient.lastName}`)}
      </p>
      {steps}
      <Link
        href={`/${locale}/front-desk/patients/${patient.id}`}
        className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
      >
        {page.back}
      </Link>
    </div>
  )
}
