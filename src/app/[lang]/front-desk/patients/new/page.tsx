import type { Metadata } from 'next'
import { Suspense } from 'react'
import { NewPatient, NewPatientFallback } from '@/components/new-patient'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { newPatientPage } = await getDictionary()
  return { title: newPatientPage.title }
}

// Front desk only. The heading is in the static shell; the form waits for the check of the
// session. Without a session the Proxy already sent the visitor to sign in
export default async function NewPatientPage() {
  const locale = await getLocale()
  const { newPatientPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{newPatientPage.title}</h1>
        <p className="text-lg text-muted-foreground">{newPatientPage.intro}</p>
      </div>
      <Suspense fallback={<NewPatientFallback label={newPatientPage.loading} />}>
        <NewPatient locale={locale} labels={newPatientPage} />
      </Suspense>
    </div>
  )
}
