'use client'

import { useRouter } from 'next/navigation'
import type { ConversationStatus } from '@/chat/types'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { selectChangingStatus, selectStatusError, setConversationStatus } from '@/store/chat-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type ConversationStatusActionProps = {
  conversationId: string
  status: ConversationStatus
  // "Luz Méndez", for the message after the change
  patientName: string
  labels: Dictionary['frontDeskChatPage']
}

// Closes an open conversation, or reopens a closed one. After the change, router.refresh()
// reads the conversation again, so its status and this button show what the API has
export function ConversationStatusAction({
  conversationId,
  status,
  patientName,
  labels,
}: ConversationStatusActionProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const changing = useAppSelector(selectChangingStatus)
  const statusError = useAppSelector(selectStatusError)
  const closing = status === 'open'

  const change = async () => {
    const result = await dispatch(
      setConversationStatus({ conversationId, status: closing ? 'closed' : 'open' }),
    )
    if (setConversationStatus.fulfilled.match(result)) {
      const message = closing ? labels.closedToast : labels.reopenedToast
      showToast({ title: message.replace('{name}', patientName), variant: 'success' })
      router.refresh()
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        size="sm"
        variant="secondary"
        onClick={change}
        loading={changing}
        loadingLabel={closing ? labels.closing : labels.reopening}
      >
        {closing ? labels.close : labels.reopen}
      </Button>
      {statusError && (
        <p role="alert" className="text-sm font-medium text-danger">
          {labels.statusErrors[statusError]}
        </p>
      )}
    </div>
  )
}
