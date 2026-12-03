import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AgendaDay, AgendaDayFallback } from '@/components/agenda-day'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { doctorAgendaPage } = await getDictionary()
  return { title: doctorAgendaPage.title }
}

// Doctors only: their own agenda, the same day view as the front desk's. The heading is in the
// static shell; the agenda reads the session and the URL, so it streams in
export default async function DoctorAgendaPage({
  searchParams,
}: PageProps<'/[lang]/doctor/agenda'>) {
  const locale = await getLocale()
  const { doctorAgendaPage, agendaPage, appointmentPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{doctorAgendaPage.title}</h1>
        <p className="text-lg text-muted-foreground">{doctorAgendaPage.intro}</p>
      </div>
      <Suspense fallback={<AgendaDayFallback label={doctorAgendaPage.loading} />}>
        <AgendaDay
          locale={locale}
          labels={agendaPage}
          statuses={appointmentPage.statuses}
          searchParams={searchParams}
          role="doctor"
        />
      </Suspense>
    </div>
  )
}
