import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireSession } from '@/auth/guard'
import { getConversation, getLatestMessages } from '@/chat/server'
import type { Conversation, MessagePage } from '@/chat/types'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { ChatThread } from './chat-thread'
import { ConversationStatusAction } from './conversation-status-action'

type FrontDeskChatProps = {
  locale: Locale
  labels: Dictionary['frontDeskChatPage']
  chat: Dictionary['chat']
  params: Promise<{ id: string }>
}

// A patient's conversation for the front desk: who wrote, its status with the button to close
// or reopen it, and the messages, ready to answer. Read on the server with the staff member's
// session; an id that is no conversation's is a 404. It reads the URL and the session, so the
// page puts it behind <Suspense>
export async function FrontDeskChat({ locale, labels, chat, params }: FrontDeskChatProps) {
  const { id } = await params
  await requireSession({ path: `/front-desk/messages/${id}`, roles: ['employee'] })

  const unavailable = (
    <Alert variant="warning" title={labels.unavailableTitle}>
      {labels.unavailable}
    </Alert>
  )
  let conversation: Conversation | null
  try {
    conversation = await getConversation(id)
  } catch {
    return unavailable
  }
  // First the conversation: an id that is no conversation's is a 404, not a failure
  if (!conversation) notFound()

  let page: MessagePage
  try {
    page = await getLatestMessages(conversation.id)
  } catch {
    return unavailable
  }

  const { patient, status } = conversation
  const patientName = `${patient.firstName} ${patient.lastName}`

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">{patientName}</h2>
          <Link
            href={`/${locale}/front-desk/patients/${patient.id}`}
            className="text-sm underline underline-offset-4 hover:text-primary"
          >
            {labels.patientFile}
          </Link>
        </div>
        <div className="flex items-start gap-3">
          <Badge variant={status === 'open' ? 'success' : 'neutral'} className="mt-1.5">
            {chat.statuses[status]}
          </Badge>
          <ConversationStatusAction
            conversationId={conversation.id}
            status={status}
            patientName={patientName}
            labels={labels}
          />
        </div>
      </div>
      {status === 'closed' && <p className="text-sm text-muted-foreground">{labels.closedHint}</p>}
      <ChatThread
        conversation={conversation}
        messages={page.messages}
        nextCursor={page.nextCursor}
        side="clinic"
        locale={locale}
        labels={chat}
      />
    </div>
  )
}

// aria-busy and a text for screen readers say that the conversation is loading
export function FrontDeskChatFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-16 w-3/4" />
      <Skeleton className="h-16 w-3/4 self-end" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
