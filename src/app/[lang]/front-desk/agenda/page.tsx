import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AgendaDay, AgendaDayFallback } from '@/components/agenda-day'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { agendaPage } = await getDictionary()
  return { title: agendaPage.title }
}

// Front desk only. The heading is in the static shell; the agenda reads the session and the URL,
// so it streams in. Without a session the Proxy already sent the visitor to sign in
export default async function AgendaPage({ searchParams }: PageProps<'/[lang]/front-desk/agenda'>) {
  const locale = await getLocale()
  const { agendaPage, appointmentPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{agendaPage.title}</h1>
        <p className="text-lg text-muted-foreground">{agendaPage.intro}</p>
      </div>
      <Suspense fallback={<AgendaDayFallback label={agendaPage.loading} />}>
        <AgendaDay
          locale={locale}
          labels={agendaPage}
          statuses={appointmentPage.statuses}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
