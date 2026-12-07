import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MyFiles, MyFilesFallback } from '@/components/my-files'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { myFilesPage } = await getDictionary()
  return { title: myFilesPage.title }
}

// Patients only. The heading is in the static shell; the files read the session and the URL, so
// they stream in. Without a session the Proxy already sent the visitor to sign in
export default async function MyFilesPage({ searchParams }: PageProps<'/[lang]/profile/files'>) {
  const locale = await getLocale()
  const { myFilesPage, attachments, account } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{myFilesPage.title}</h1>
        <p className="text-lg text-muted-foreground">{myFilesPage.intro}</p>
      </div>
      <Suspense fallback={<MyFilesFallback label={myFilesPage.loading} />}>
        <MyFiles
          locale={locale}
          labels={myFilesPage}
          files={attachments}
          roles={account.roles}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
