import type { Metadata } from 'next'
import { Suspense } from 'react'
import { UserDirectory, UserDirectoryFallback } from '@/components/user-directory'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { usersPage } = await getDictionary()
  return { title: usersPage.title }
}

// Administrators only. The heading is in the static shell; the accounts read the session and
// the URL, so they stream in. Without a session the Proxy already sent the visitor to sign in
export default async function UsersPage({ searchParams }: PageProps<'/[lang]/admin/users'>) {
  const locale = await getLocale()
  const { usersPage, account } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{usersPage.title}</h1>
        <p className="text-lg text-muted-foreground">{usersPage.intro}</p>
      </div>
      <Suspense fallback={<UserDirectoryFallback label={usersPage.loading} />}>
        <UserDirectory
          locale={locale}
          labels={usersPage}
          roles={account.roles}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
