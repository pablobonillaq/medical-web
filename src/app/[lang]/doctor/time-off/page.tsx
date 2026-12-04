import type { Metadata } from 'next'
import { Suspense } from 'react'
import { DoctorTimeOff, DoctorTimeOffFallback } from '@/components/doctor-time-off'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { doctorTimeOffPage } = await getDictionary()
  return { title: doctorTimeOffPage.title }
}

// Doctors only. The heading is in the static shell; the time off reads the session, so it
// streams in. Without a session the Proxy already sent the visitor to sign in
export default async function DoctorTimeOffPage() {
  const locale = await getLocale()
  const { doctorTimeOffPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{doctorTimeOffPage.title}</h1>
        <p className="text-lg text-muted-foreground">{doctorTimeOffPage.intro}</p>
      </div>
      <Suspense fallback={<DoctorTimeOffFallback label={doctorTimeOffPage.loading} />}>
        <DoctorTimeOff locale={locale} labels={doctorTimeOffPage} />
      </Suspense>
    </div>
  )
}
