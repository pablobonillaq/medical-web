import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AdminDoctorList, AdminDoctorListFallback } from '@/components/admin-doctor-list'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { adminDoctorsPage } = await getDictionary()
  return { title: adminDoctorsPage.title }
}

// Administrators only. The heading is in the static shell; the doctors read the session, so they
// stream in. Without a session the Proxy already sent the visitor to sign in
export default async function AdminDoctorsPage() {
  const locale = await getLocale()
  const { adminDoctorsPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{adminDoctorsPage.title}</h1>
        <p className="text-lg text-muted-foreground">{adminDoctorsPage.intro}</p>
      </div>
      <Suspense fallback={<AdminDoctorListFallback label={adminDoctorsPage.loading} />}>
        <AdminDoctorList locale={locale} labels={adminDoctorsPage} />
      </Suspense>
    </div>
  )
}
