import type { Metadata } from 'next'
import { Suspense } from 'react'
import { DoctorSchedule, DoctorScheduleFallback } from '@/components/doctor-schedule'
import { getDictionary } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { doctorSchedulePage } = await getDictionary()
  return { title: doctorSchedulePage.title }
}

// Doctors only. The heading is in the static shell; the schedule reads the session, so it
// streams in. Without a session the Proxy already sent the visitor to sign in
export default async function DoctorSchedulePage() {
  const { doctorSchedulePage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{doctorSchedulePage.title}</h1>
        <p className="text-lg text-muted-foreground">{doctorSchedulePage.intro}</p>
      </div>
      <Suspense fallback={<DoctorScheduleFallback label={doctorSchedulePage.loading} />}>
        <DoctorSchedule labels={doctorSchedulePage} />
      </Suspense>
    </div>
  )
}
