'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { messageTime } from '@/chat/format'
import { MAX_MESSAGE_LENGTH, type ChatMessage, type Conversation } from '@/chat/types'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useHydrated } from '@/lib/use-hydrated'
import { cn } from '@/lib/cn'
import {
  loadOlderMessages,
  markConversationRead,
  selectLoadingOlder,
  selectOlderError,
  selectSendError,
  selectSending,
  sendChatMessage,
  selectIncomingMessages,
} from '@/store/chat-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type ChatThreadProps = {
  // null until the patient writes their first message
  conversation: Conversation | null
  // The latest messages, the oldest first, and the cursor to the ones before them
  messages: ChatMessage[]
  nextCursor: string | null
  // Who is writing: the patient, or the front desk on the patient's conversation
  side: 'patient' | 'clinic'
  locale: Locale
  labels: Dictionary['chat']
}

// A conversation between a patient and the front desk: the messages, the oldest first, the
// earlier ones on demand, and a box to write. The messages that arrive live join them (see
// chatRealtimeSaga). What is shown counts as read
export function ChatThread({
  conversation,
  messages: latest,
  nextCursor: initialCursor,
  side,
  locale,
  labels,
}: ChatThreadProps) {
  const dispatch = useAppDispatch()
  const sending = useAppSelector(selectSending)
  const sendError = useAppSelector(selectSendError)
  const loadingOlder = useAppSelector(selectLoadingOlder)
  const olderError = useAppSelector(selectOlderError)
  const incoming = useAppSelector(selectIncomingMessages)
  const hydrated = useHydrated()
  const [conversationId, setConversationId] = useState(conversation?.id ?? null)
  const [messages, setMessages] = useState(latest)
  const [nextCursor, setNextCursor] = useState(initialCursor)
  // What is being written, until it is sent
  const [draft, setDraft] = useState('')
  const [missingBody, setMissingBody] = useState(false)

  // Whose message it is, from the side of who reads it
  const isMine = (message: ChatMessage) =>
    side === 'patient' ? message.senderRole === 'patient' : message.senderRole !== 'patient'

  // The ones read on the server or sent from here, and those of this conversation that arrived
  // live and are not among them yet, in the order they were written
  const live = useMemo(
    () =>
      incoming.filter(
        (message) =>
          message.conversationId === conversationId &&
          !messages.some(({ id }) => id === message.id),
      ),
    [incoming, conversationId, messages],
  )
  const shown = useMemo(
    () =>
      live.length === 0
        ? messages
        : [...messages, ...live].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [live, messages],
  )

  // The messages of the other side that were waiting are read now
  const unread = conversation?.unreadCount ?? 0
  useEffect(() => {
    if (conversation && unread > 0) void dispatch(markConversationRead(conversation.id))
  }, [conversation, unread, dispatch])

  // And so is one that arrives while the conversation is open
  const lastLiveFromOther = live.filter((message) => !isMine(message)).at(-1)?.id
  useEffect(() => {
    if (conversationId && lastLiveFromOther) void dispatch(markConversationRead(conversationId))
  }, [conversationId, lastLiveFromOther, dispatch])

  const onOlder = async () => {
    const result = await dispatch(
      loadOlderMessages({
        conversationId: conversationId as string,
        before: nextCursor as string,
      }),
    )
    if (loadOlderMessages.fulfilled.match(result)) {
      setMessages((current) => [...result.payload.messages, ...current])
      setNextCursor(result.payload.nextCursor)
    }
  }

  const onSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (sending) return

    const body = draft.trim()
    setMissingBody(!body)
    if (!body) {
      ;(event.currentTarget.elements.namedItem('body') as HTMLTextAreaElement).focus()
      return
    }

    const result = await dispatch(sendChatMessage({ conversationId, body }))
    if (sendChatMessage.fulfilled.match(result)) {
      // The first message starts the conversation
      setConversationId(result.payload.conversation.id)
      setMessages((current) => [...current, result.payload.message])
      setDraft('')
    }
  }

  const author = (message: ChatMessage) => {
    if (isMine(message)) return labels.you
    if (side === 'patient') return labels.frontDesk
    const { firstName, lastName } = (conversation as Conversation).patient
    return `${firstName} ${lastName}`
  }

  return (
    <div className="flex flex-col gap-6">
      {side === 'patient' && conversation?.status === 'closed' && (
        <p className="text-sm text-muted-foreground">{labels.closed}</p>
      )}
      {olderError && (
        <Alert variant="danger" title={labels.olderErrorTitle} announce="assertive">
          {labels.olderErrors[olderError]}
        </Alert>
      )}
      {nextCursor && (
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          onClick={onOlder}
          loading={loadingOlder}
          loadingLabel={labels.loadingOlder}
        >
          {labels.older}
        </Button>
      )}
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{labels.empty}</p>
      ) : (
        // A log: screen readers announce the messages added at the end. The role goes on a
        // wrapper: on the <ol> itself it would no longer be a list, and its items would be orphans
        <div role="log" aria-label={labels.thread}>
          <ol className="flex flex-col gap-3">
            {shown.map((message) => (
              <li
                key={message.id}
                className={cn(
                  'flex max-w-[85%] flex-col gap-1 rounded-lg border p-3',
                  isMine(message)
                    ? 'self-end border-primary/40 bg-primary/5'
                    : 'self-start border-border bg-surface',
                )}
              >
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{author(message)}</span> ·{' '}
                  <time dateTime={message.createdAt} suppressHydrationWarning>
                    {messageTime(message.createdAt, locale)}
                  </time>
                </p>
                <p className="break-words whitespace-pre-line">{message.body}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
      <form method="post" noValidate onSubmit={onSend} className="flex flex-col gap-3">
        {sendError && (
          <Alert variant="danger" title={labels.sendErrorTitle} announce="assertive">
            {labels.sendErrors[sendError]}
          </Alert>
        )}
        <Textarea
          name="body"
          label={labels.message}
          hint={labels.messageHint}
          required
          maxLength={MAX_MESSAGE_LENGTH}
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          error={missingBody ? labels.required : undefined}
        />
        {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
        <Button
          type="submit"
          className="self-end"
          disabled={!hydrated}
          loading={sending}
          loadingLabel={labels.sending}
        >
          {labels.send}
        </Button>
      </form>
    </div>
  )
}
