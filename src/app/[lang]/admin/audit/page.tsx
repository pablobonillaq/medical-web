import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AuditLogList, AuditLogListFallback } from '@/components/audit-log-list'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { auditLogPage } = await getDictionary()
  return { title: auditLogPage.title }
}

// Administrators only. The heading is in the static shell; the log reads the session and the
// URL, so it streams in. Without a session the Proxy already sent the visitor to sign in
export default async function AuditLogPage({ searchParams }: PageProps<'/[lang]/admin/audit'>) {
  const locale = await getLocale()
  const { auditLogPage, account } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{auditLogPage.title}</h1>
        <p className="text-lg text-muted-foreground">{auditLogPage.intro}</p>
      </div>
      <Suspense fallback={<AuditLogListFallback label={auditLogPage.loading} />}>
        <AuditLogList
          locale={locale}
          labels={auditLogPage}
          roles={account.roles}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
