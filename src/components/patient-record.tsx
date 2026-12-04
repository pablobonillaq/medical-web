import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ApiError } from '@/api/client'
import { getMyPatient } from '@/appointments/server'
import type { Appointment } from '@/appointments/types'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { getMedicalHistory } from '@/medical-records/medical-history'
import type { MedicalHistory } from '@/medical-records/types'
import { historyUpdated } from './medical-history-details'
import { MedicalHistoryForm } from './medical-history-form'

type PatientRecordProps = {
  locale: Locale
  labels: Dictionary['patientRecordPage']
  fields: Dictionary['medicalHistory']
  params: Promise<{ id: string }>
}

// The medical record of a patient, for a doctor who treats them: who they are and their medical
// history, ready to change. A patient the doctor has never seen is a 404, as in the API. It
// reads the URL and the session, so the page puts it behind <Suspense>
export async function PatientRecord({ locale, labels, fields, params }: PatientRecordProps) {
  const { id } = await params
  await requireSession({ path: `/doctor/patients/${id}`, roles: ['doctor'] })

  const unavailable = (
    <Alert variant="warning" title={labels.unavailableTitle}>
      {labels.unavailable}
    </Alert>
  )
  let patient: Appointment['patient'] | null
  try {
    patient = await getMyPatient(id)
  } catch {
    return unavailable
  }
  if (!patient) notFound()

  let history: MedicalHistory | null
  try {
    history = await getMedicalHistory(id)
  } catch (error) {
    // Only cancelled appointments: the API no longer counts the doctor as theirs
    if (error instanceof ApiError && error.status === 404) notFound()
    return unavailable
  }

  return (
    <div className="flex flex-col gap-10">
      <h2 className="text-2xl font-semibold tracking-tight">
        {patient.firstName} {patient.lastName}
      </h2>
      <section aria-labelledby="record-history" className="flex flex-col gap-4">
        <h2 id="record-history" className="text-xl font-semibold tracking-tight">
          {labels.history}
        </h2>
        <p className="text-muted-foreground">
          {history ? historyUpdated(history, locale, fields) : fields.none}
        </p>
        {/* The key starts the form over when the saved history comes back from the server */}
        <MedicalHistoryForm
          key={history?.updatedAt ?? 'none'}
          patientId={id}
          history={history}
          labels={labels}
          fields={fields}
        />
      </section>
      <Link
        href={`/${locale}/doctor/agenda`}
        className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
      >
        {labels.back}
      </Link>
    </div>
  )
}

// aria-busy and a text for screen readers say that the record is loading
export function PatientRecordFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
