import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MyChat, MyChatFallback } from '@/components/my-chat'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

export async function generateMetadata(): Promise<Metadata> {
  const { messagesPage } = await getDictionary()
  return { title: messagesPage.title }
}

// Patients only. The heading is in the static shell; the messages read the session, so they
// stream in. Without a session the Proxy already sent the visitor to sign in
export default async function MessagesPage() {
  const locale = await getLocale()
  const { messagesPage, chat } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{messagesPage.title}</h1>
        <p className="text-lg text-muted-foreground">{messagesPage.intro}</p>
      </div>
      <Suspense fallback={<MyChatFallback label={messagesPage.loading} />}>
        <MyChat locale={locale} labels={messagesPage} chat={chat} />
      </Suspense>
    </div>
  )
}
