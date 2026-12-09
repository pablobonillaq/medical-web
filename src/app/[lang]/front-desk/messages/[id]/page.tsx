import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { FrontDeskChat, FrontDeskChatFallback } from '@/components/front-desk-chat'
import { getDictionary, getLocale } from '@/i18n/dictionaries'

// The id is only known when someone opens a conversation (see appointments/[id]/page.tsx)
export const instant = false

export async function generateMetadata(): Promise<Metadata> {
  const { frontDeskChatPage } = await getDictionary()
  return { title: frontDeskChatPage.title }
}

// Front desk only. The heading and the way back are in the static shell; the conversation reads
// the URL and the session, so it streams in
export default async function FrontDeskChatPage({
  params,
}: PageProps<'/[lang]/front-desk/messages/[id]'>) {
  const locale = await getLocale()
  const { frontDeskChatPage, chat } = await getDictionary()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <Link
          href={`/${locale}/front-desk/messages`}
          className="self-start text-sm underline underline-offset-4 hover:text-primary"
        >
          {frontDeskChatPage.back}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{frontDeskChatPage.title}</h1>
      </div>
      <Suspense fallback={<FrontDeskChatFallback label={frontDeskChatPage.loading} />}>
        <FrontDeskChat locale={locale} labels={frontDeskChatPage} chat={chat} params={params} />
      </Suspense>
    </div>
  )
}
