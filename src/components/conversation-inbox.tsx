import Link from 'next/link'
import { requireSession } from '@/auth/guard'
import { messageTime } from '@/chat/format'
import { getConversations } from '@/chat/server'
import type { ConversationPage } from '@/chat/types'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { ChatUpdatesRefresher } from './chat-updates-refresher'
import { Pagination, pageParam } from './pagination'

type ConversationInboxProps = {
  locale: Locale
  labels: Dictionary['inboxPage']
  statuses: Dictionary['chat']['statuses']
  // ?status= and ?page=
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const INBOX_PAGE_SIZE = 20

const FILTERS = ['open', 'closed', 'all'] as const
type InboxFilter = (typeof FILTERS)[number]

// ?status= as a filter: the open conversations unless it asks for the closed ones or all
const filterParam = (value: string | string[] | undefined): InboxFilter =>
  value === 'closed' || value === 'all' ? value : 'open'

// The front desk inbox: the patients' conversations, the most recent first, with what each one
// has unread. The filter and the page are in the URL. It reads the session and the URL, so the
// page puts it behind <Suspense>
export async function ConversationInbox({
  locale,
  labels,
  statuses,
  searchParams,
}: ConversationInboxProps) {
  await requireSession({ path: '/front-desk/messages', roles: ['employee'] })
  const query = await searchParams
  const filter = filterParam(query.status)
  const page = pageParam(query.page)
  const path = `/${locale}/front-desk/messages`
  // The open ones are the default: their address has no ?status=
  const filterQuery = (option: InboxFilter) => (option === 'open' ? undefined : { status: option })

  const filters = (
    <nav aria-label={labels.filtersLabel} className="flex flex-wrap gap-2">
      {FILTERS.map((option) => (
        <Link
          key={option}
          href={option === 'open' ? path : `${path}?status=${option}`}
          aria-current={option === filter ? 'page' : undefined}
          className={buttonVariants({
            variant: option === filter ? 'primary' : 'secondary',
            size: 'sm',
          })}
        >
          {labels.filters[option]}
        </Link>
      ))}
    </nav>
  )

  let result: ConversationPage
  try {
    result = await getConversations({
      status: filter === 'all' ? undefined : filter,
      page,
      pageSize: INBOX_PAGE_SIZE,
    })
  } catch {
    return (
      <div className="flex flex-col gap-6">
        {filters}
        <Alert variant="warning" title={labels.unavailableTitle}>
          {labels.unavailable}
        </Alert>
      </div>
    )
  }

  // "1 sin leer", "3 sin leer": the plural rules of each language
  const unread = (count: number) =>
    new Intl.PluralRules(locale).select(count) === 'one'
      ? labels.unreadCount.one
      : labels.unreadCount.other.replace('{count}', String(count))

  return (
    <div className="flex flex-col gap-6">
      {/* A message or a change that arrives live reads the inbox again */}
      <ChatUpdatesRefresher />
      {filters}
      {result.conversations.length === 0 ? (
        <p className="text-muted-foreground">{labels.empty[filter]}</p>
      ) : (
        <Table caption={labels.captions[filter]}>
          <TableHead>
            <TableRow>
              <TableHeader>{labels.patient}</TableHeader>
              <TableHeader>{labels.lastMessage}</TableHeader>
              <TableHeader>{labels.unread}</TableHeader>
              <TableHeader>{labels.status}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.conversations.map((conversation) => (
              <TableRow key={conversation.id}>
                {/* The name names the row for screen readers, and opens the conversation */}
                <TableHeader scope="row">
                  <Link
                    href={`${path}/${conversation.id}`}
                    className="underline underline-offset-4 hover:text-primary"
                  >
                    {conversation.patient.lastName}, {conversation.patient.firstName}
                  </Link>
                </TableHeader>
                <TableCell className="whitespace-nowrap">
                  {conversation.lastMessageAt ? (
                    <time dateTime={conversation.lastMessageAt} suppressHydrationWarning>
                      {messageTime(conversation.lastMessageAt, locale)}
                    </time>
                  ) : (
                    labels.noMessages
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {conversation.unreadCount > 0 ? (
                    <Badge variant="primary">{unread(conversation.unreadCount)}</Badge>
                  ) : (
                    <span className="text-muted-foreground">{labels.upToDate}</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={conversation.status === 'open' ? 'success' : 'neutral'}>
                    {statuses[conversation.status]}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination
        path={path}
        query={filterQuery(filter)}
        label={labels.pagination}
        page={page}
        pageSize={INBOX_PAGE_SIZE}
        total={result.total}
        previous={labels.previous}
        next={labels.next}
        pageOf={labels.pageOf}
      />
    </div>
  )
}

// aria-busy and a text for screen readers say that the conversations are loading
export function ConversationInboxFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}
