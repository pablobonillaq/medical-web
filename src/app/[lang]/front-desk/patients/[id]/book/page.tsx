import type { Metadata } from 'next'
import { Suspense } from 'react'
import { BookForPatient } from '@/components/book-for-patient'
import { BookingStepsFallback } from '@/components/booking-steps'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

// The id is only known when someone opens a patient (see appointments/[id]/page.tsx)
export const instant = false

export async function generateMetadata(): Promise<Metadata> {
  const { bookingPage } = await getDictionary()
  return { title: bookingPage.title }
}

// Front desk only. The heading is in the static shell; the patient and the steps read the URL
// and the session, so they stream in
export default async function BookForPatientPage({
  params,
  searchParams,
}: PageProps<'/[lang]/front-desk/patients/[id]/book'>) {
  const locale = await getLocale()
  const { bookingPage, bookForPatientPage } = await getDictionary()
  // The booking steps' texts, for the front desk: the appointment is the patient's, not theirs
  const labels = {
    ...bookingPage,
    booked: bookForPatientPage.booked,
    errors: { ...bookingPage.errors, slotTaken: bookForPatientPage.slotTaken },
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">{bookingPage.title}</h1>
      <Suspense fallback={<BookingStepsFallback label={bookForPatientPage.loading} />}>
        <BookForPatient
          locale={locale}
          labels={labels}
          page={bookForPatientPage}
          params={params}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
