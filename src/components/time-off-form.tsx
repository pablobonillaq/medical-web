'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import {
  MAX_TIME_OFF_REASON,
  timeOffRange,
  validateTimeOff,
  type TimeOffErrors,
} from '@/doctors/time-off-rules'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { addTimeOff, selectAddingTimeOff, selectAddTimeOffError } from '@/store/time-off-slice'

type TimeOffFormProps = {
  doctorId: string
  // "2026-12-04": today at the clinic, decided on the server
  today: string
  labels: Dictionary['doctorTimeOffPage']
}

// Whole days off, from one date to another, with an optional reason. After adding them the
// page reads the list again
export function TimeOffForm({ doctorId, today, labels }: TimeOffFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const adding = useAppSelector(selectAddingTimeOff)
  const addError = useAppSelector(selectAddTimeOffError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<TimeOffErrors>({})

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (adding) return

    const form = event.currentTarget
    const data = new FormData(form)
    const from = String(data.get('from'))
    const to = String(data.get('to'))
    const reason = String(data.get('reason')).trim()
    const problems = validateTimeOff({ from, to }, today)
    setErrors(problems ?? {})
    if (problems) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(
      addTimeOff({ doctorId, ...timeOffRange(from, to), ...(reason && { reason }) }),
    )
    if (addTimeOff.fulfilled.match(result)) {
      form.reset()
      showToast({ title: labels.added, variant: 'success' })
      // Renders the server components again, with the new time off in the list
      router.refresh()
    }
  }

  const error = (field: keyof TimeOffErrors) => {
    const key = errors[field]
    return key && labels.fieldErrors[key]
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
    >
      {addError && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[addError]}
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">{labels.addNote}</p>
      <div className="flex flex-wrap gap-4">
        <div className="w-48">
          <Input name="from" type="date" min={today} label={labels.from} error={error('from')} />
        </div>
        <div className="w-48">
          <Input name="to" type="date" min={today} label={labels.to} error={error('to')} />
        </div>
      </div>
      <Textarea
        name="reason"
        label={labels.reason}
        hint={labels.reasonHint}
        maxLength={MAX_TIME_OFF_REASON}
        rows={2}
      />
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={adding}
        loadingLabel={labels.submitting}
      >
        {labels.submit}
      </Button>
    </form>
  )
}
