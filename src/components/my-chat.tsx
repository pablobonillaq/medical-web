import { requireSession } from '@/auth/guard'
import { getLatestMessages, getMyConversation } from '@/chat/server'
import type { Conversation, MessagePage } from '@/chat/types'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { ChatThread } from './chat-thread'

type MyChatProps = {
  locale: Locale
  labels: Dictionary['messagesPage']
  chat: Dictionary['chat']
}

// The signed-in patient's chat with the front desk, read on the server with their session: the
// latest messages, ready to answer. It reads the session, so the page puts it behind <Suspense>
export async function MyChat({ locale, labels, chat }: MyChatProps) {
  await requireSession({ path: '/messages', roles: ['patient'] })

  let conversation: Conversation | null
  let page: MessagePage = { messages: [], nextCursor: null }
  try {
    conversation = await getMyConversation()
    if (conversation) page = await getLatestMessages(conversation.id)
  } catch {
    return (
      <Alert variant="warning" title={labels.unavailableTitle}>
        {labels.unavailable}
      </Alert>
    )
  }

  return (
    <ChatThread
      conversation={conversation}
      messages={page.messages}
      nextCursor={page.nextCursor}
      side="patient"
      locale={locale}
      labels={chat}
    />
  )
}

// aria-busy and a text for screen readers say that the messages are loading
export function MyChatFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-16 w-3/4" />
      <Skeleton className="h-16 w-3/4 self-end" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
