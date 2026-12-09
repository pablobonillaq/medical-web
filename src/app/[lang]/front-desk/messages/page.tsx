import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ConversationInbox, ConversationInboxFallback } from '@/components/conversation-inbox'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { inboxPage } = await getDictionary()
  return { title: inboxPage.title }
}

// Front desk only. The heading is in the static shell; the conversations read the session and
// the URL, so they stream in. Without a session the Proxy already sent the visitor to sign in
export default async function InboxPage({
  searchParams,
}: PageProps<'/[lang]/front-desk/messages'>) {
  const locale = await getLocale()
  const { inboxPage, chat } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{inboxPage.title}</h1>
        <p className="text-lg text-muted-foreground">{inboxPage.intro}</p>
      </div>
      <Suspense fallback={<ConversationInboxFallback label={inboxPage.loading} />}>
        <ConversationInbox
          locale={locale}
          labels={inboxPage}
          statuses={chat.statuses}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  )
}
