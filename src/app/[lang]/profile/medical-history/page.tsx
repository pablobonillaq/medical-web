import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MyMedicalHistory, MyMedicalHistoryFallback } from '@/components/my-medical-history'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { myMedicalHistoryPage } = await getDictionary()
  return { title: myMedicalHistoryPage.title }
}

// Patients only. The heading is in the static shell; the history reads the session, so it
// streams in. Without a session the Proxy already sent the visitor to sign in
export default async function MyMedicalHistoryPage() {
  const locale = await getLocale()
  const { myMedicalHistoryPage, medicalHistory } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{myMedicalHistoryPage.title}</h1>
        <p className="text-lg text-muted-foreground">{myMedicalHistoryPage.intro}</p>
      </div>
      <Suspense fallback={<MyMedicalHistoryFallback label={myMedicalHistoryPage.loading} />}>
        <MyMedicalHistory locale={locale} labels={myMedicalHistoryPage} fields={medicalHistory} />
      </Suspense>
    </div>
  )
}
