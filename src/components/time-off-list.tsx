'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  removeErrorCleared,
  removeTimeOff,
  selectRemoveTimeOffError,
  selectRemovingTimeOff,
} from '@/store/time-off-slice'

// One time off as the list shows it: when, in words, decided on the server
export type TimeOffItem = { id: string; period: string; reason: string | null }

type TimeOffListProps = {
  doctorId: string
  items: TimeOffItem[]
  labels: Dictionary['doctorTimeOffPage']
}

// The doctor's upcoming time off, each with a button to remove it after confirming. After a
// removal the page reads the list again, and the focus goes to the list's heading: the button
// that opened the dialog is gone
export function TimeOffList({ doctorId, items, labels }: TimeOffListProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const removing = useAppSelector(selectRemovingTimeOff)
  const removeError = useAppSelector(selectRemoveTimeOffError)
  const [confirming, setConfirming] = useState<TimeOffItem | null>(null)
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Counts the removals: after each one, once the dialog has closed and the browser has put the
  // focus back on the button that opened it, the focus moves to the heading
  const [removals, setRemovals] = useState(0)

  useEffect(() => {
    if (removals > 0) (headingRef.current as HTMLHeadingElement).focus()
  }, [removals])

  const openConfirm = (item: TimeOffItem) => {
    dispatch(removeErrorCleared())
    setConfirming(item)
  }

  const onRemove = async (item: TimeOffItem) => {
    const result = await dispatch(removeTimeOff({ doctorId, id: item.id }))
    if (removeTimeOff.fulfilled.match(result)) {
      showToast({ title: labels.removed, variant: 'success' })
    }
    // Removed, or already gone (404): show the list the API has now
    if (removeTimeOff.fulfilled.match(result) || result.payload === 'notFound') {
      setConfirming(null)
      setRemovals((current) => current + 1)
      router.refresh()
    }
  }

  const errorAlert = removeError && (
    <Alert variant="danger" title={labels.removeErrorTitle} announce="assertive">
      {labels.removeErrors[removeError]}
    </Alert>
  )

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="text-xl font-semibold tracking-tight"
      >
        {labels.upcoming}
      </h2>
      {/* The error shows where the doctor is: in the dialog while it is open */}
      {!confirming && errorAlert}
      {items.length === 0 ? (
        <p className="text-muted-foreground">{labels.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4"
            >
              <div className="flex flex-col gap-1">
                <p className="font-medium">{item.period}</p>
                {item.reason && <p className="text-sm text-muted-foreground">{item.reason}</p>}
              </div>
              <Button variant="secondary" size="sm" onClick={() => openConfirm(item)}>
                {labels.remove}{' '}
                <VisuallyHidden>
                  {labels.removeWhich.replace('{period}', item.period)}
                </VisuallyHidden>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={labels.removeTitle}
        description={confirming && labels.removeDescription.replace('{period}', confirming.period)}
        closeLabel={labels.close}
      >
        <div className="flex flex-col gap-4">
          {confirming && errorAlert}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(null)}>
              {labels.keep}
            </Button>
            <Button
              variant="danger"
              loading={removing !== null}
              loadingLabel={labels.removing}
              onClick={() => confirming && onRemove(confirming)}
            >
              {labels.confirmRemove}
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  )
}
