import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PatientRecord, PatientRecordFallback } from '@/components/patient-record'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

// The id is only known when someone opens a patient (see appointments/[id]/page.tsx)
export const instant = false

export async function generateMetadata(): Promise<Metadata> {
  const { patientRecordPage } = await getDictionary()
  return { title: patientRecordPage.title }
}

// Doctors only, and only their patients. The heading is in the static shell; the record reads
// the session and the URL (?page= of the notes, ?files= of the files), so it streams in
export default async function PatientRecordPage({
  params,
  searchParams,
}: PageProps<'/[lang]/doctor/patients/[id]'>) {
  const locale = await getLocale()
  const { patientRecordPage, medicalHistory, clinicalNotes, attachments, account } =
    await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{patientRecordPage.title}</h1>
        <p className="text-lg text-muted-foreground">{patientRecordPage.intro}</p>
      </div>
      <Suspense fallback={<PatientRecordFallback label={patientRecordPage.loading} />}>
        <PatientRecord
          locale={locale}
          labels={patientRecordPage}
          fields={medicalHistory}
          notesLabels={clinicalNotes}
          filesLabels={attachments}
          roles={account.roles}
          params={params}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
