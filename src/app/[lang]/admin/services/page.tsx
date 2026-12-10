import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AdminServiceList, AdminServiceListFallback } from '@/components/admin-service-list'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { adminServicesPage } = await getDictionary()
  return { title: adminServicesPage.title }
}

// Administrators only. The heading is in the static shell; the services read the session, so
// they stream in. Without a session the Proxy already sent the visitor to sign in
export default async function AdminServicesPage() {
  const locale = await getLocale()
  const { adminServicesPage } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{adminServicesPage.title}</h1>
        <p className="text-lg text-muted-foreground">{adminServicesPage.intro}</p>
      </div>
      <Suspense fallback={<AdminServiceListFallback label={adminServicesPage.loading} />}>
        <AdminServiceList locale={locale} labels={adminServicesPage} />
      </Suspense>
    </div>
  )
}
