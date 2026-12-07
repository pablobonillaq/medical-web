'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import type { AttachmentItem } from '@/medical-records/attachment-rules'
import { MAX_VOID_REASON, type AttachmentStatus } from '@/medical-records/types'
import {
  changeErrorCleared,
  reviewAttachment,
  selectAttachmentChangeError,
  selectChangingAttachment,
  voidAttachment,
} from '@/store/attachments-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type Labels = Dictionary['attachments']

// The color only helps: the badge always says the status in words
const STATUS_VARIANTS = {
  pending_review: 'warning',
  reviewed: 'success',
  voided: 'danger',
} as const satisfies Record<AttachmentStatus, string>

// The API asks for a reason of at least 3 characters
const MIN_REASON = 3

type AttachmentListProps = {
  patientId: string
  items: AttachmentItem[]
  // What to say when there are none: the front desk only sees what it uploaded
  none: string
  labels: Labels
}

// The files of a record, the newest first: what each one is, who uploaded it and its status.
// Those who may open them download them; the treating doctor reviews them, or voids a wrong one
// after a dialog. After a change the page reads the files again
export function AttachmentList({ patientId, items, none, labels }: AttachmentListProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const changing = useAppSelector(selectChangingAttachment)
  const changeError = useAppSelector(selectAttachmentChangeError)
  const [voiding, setVoiding] = useState<AttachmentItem | null>(null)
  const [reasonError, setReasonError] = useState(false)

  // Done, or someone else already did it (409): show the files the API has now
  const settle = (done: boolean, payload: unknown, message: string) => {
    if (done) showToast({ title: message, variant: 'success' })
    if (done || payload === 'alreadyChanged') {
      setVoiding(null)
      router.refresh()
    }
  }

  const onReview = async (item: AttachmentItem) => {
    const result = await dispatch(reviewAttachment({ patientId, id: item.id }))
    settle(reviewAttachment.fulfilled.match(result), result.payload, labels.reviewed)
  }

  const openVoid = (item: AttachmentItem) => {
    dispatch(changeErrorCleared())
    setReasonError(false)
    setVoiding(item)
  }

  const onVoid = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const item = voiding as AttachmentItem
    if (changing) return

    const reason = String(new FormData(event.currentTarget).get('reason')).trim()
    setReasonError(reason.length < MIN_REASON)
    if (reason.length < MIN_REASON) {
      ;(event.currentTarget.elements.namedItem('reason') as HTMLTextAreaElement).focus()
      return
    }

    const result = await dispatch(voidAttachment({ patientId, id: item.id, reason }))
    settle(voidAttachment.fulfilled.match(result), result.payload, labels.voided)
  }

  const errorAlert = changeError && (
    <Alert variant="danger" title={labels.changeErrorTitle} announce="assertive">
      {labels.changeErrors[changeError]}
    </Alert>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* The error shows where the doctor is: in the dialog while it is open */}
      {!voiding && errorAlert}
      {items.length === 0 ? (
        <p className="text-muted-foreground">{none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium break-all">{item.name}</p>
                <Badge variant={STATUS_VARIANTS[item.status]}>{labels.statuses[item.status]}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{item.details}</p>
              <p className="text-sm text-muted-foreground">{item.uploadedBy}</p>
              {item.description && <p className="whitespace-pre-line">{item.description}</p>}
              {item.voided && <p className="text-sm">{item.voided}</p>}
              <div className="flex flex-wrap gap-2">
                {item.downloadHref && (
                  // The API sends it as a download, with the session cookie: no page opens
                  <a
                    href={item.downloadHref}
                    download
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    {labels.download} <VisuallyHidden>{item.name}</VisuallyHidden>
                  </a>
                )}
                {item.canReview && (
                  <Button
                    size="sm"
                    onClick={() => onReview(item)}
                    loading={changing === item.id}
                    loadingLabel={labels.reviewing}
                    disabled={changing !== null}
                  >
                    {labels.review} <VisuallyHidden>{item.name}</VisuallyHidden>
                  </Button>
                )}
                {item.canVoid && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openVoid(item)}
                    disabled={changing !== null}
                  >
                    {labels.void} <VisuallyHidden>{item.name}</VisuallyHidden>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={voiding !== null}
        onClose={() => setVoiding(null)}
        title={labels.voidTitle}
        description={voiding && labels.voidDescription.replace('{name}', voiding.name)}
        closeLabel={labels.close}
      >
        {/* A new form for each file: the reason of the last one doesn't stay */}
        <form
          key={voiding?.id}
          method="post"
          noValidate
          onSubmit={onVoid}
          className="flex flex-col gap-4"
        >
          {voiding && errorAlert}
          <Textarea
            name="reason"
            label={labels.reason}
            hint={labels.reasonHint}
            required
            maxLength={MAX_VOID_REASON}
            rows={2}
            error={reasonError ? labels.reasonError : undefined}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setVoiding(null)}>
              {labels.keep}
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={changing !== null}
              loadingLabel={labels.voiding}
            >
              {labels.confirmVoid}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
