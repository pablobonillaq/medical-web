'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { validateSchedule, type BlockErrors } from '@/doctors/schedule-rules'
import type { ScheduleBlock } from '@/doctors/types'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { saveSchedule, selectSaveScheduleError, selectSavingSchedule } from '@/store/schedule-slice'

type ScheduleEditorProps = {
  doctorId: string
  // The schedule the API has; after saving, the page reads it again and the editor starts over
  blocks: ScheduleBlock[]
  labels: Dictionary['doctorSchedulePage']
}

// A block while it is edited, with a key of its own: blocks come and go
type Row = ScheduleBlock & { key: number }

const DAYS = [1, 2, 3, 4, 5, 6, 7]

// The doctor's week, a day at a time: the hours of each day, to change, add or remove, and the
// whole week saved at once. The API replaces the schedule with what it gets
export function ScheduleEditor({ doctorId, blocks, labels }: ScheduleEditorProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const saving = useAppSelector(selectSavingSchedule)
  const saveError = useAppSelector(selectSaveScheduleError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const ids = useId()
  const [rows, setRows] = useState<Row[]>(() => blocks.map((block, key) => ({ ...block, key })))
  const nextKey = useRef(blocks.length)
  const [errors, setErrors] = useState<Record<number, BlockErrors>>({})
  // The element to focus after adding or removing hours, so the keyboard stays where it was
  const [focusId, setFocusId] = useState<string | null>(null)

  useEffect(() => {
    if (focusId) (document.getElementById(focusId) as HTMLElement).focus()
  }, [focusId])

  const startId = (key: number) => `${ids}-start-${key}`
  const addId = (day: number) => `${ids}-add-${day}`

  const add = (dayOfWeek: number) => {
    const key = nextKey.current++
    setRows((current) => [...current, { key, dayOfWeek, start: '', end: '' }])
    setFocusId(startId(key))
  }

  const remove = ({ key, dayOfWeek }: Row) => {
    setRows((current) => current.filter((row) => row.key !== key))
    setFocusId(addId(dayOfWeek))
  }

  const change = (key: number, field: 'start' | 'end', value: string) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)))

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const week = rows.map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end }))
    const problems = validateSchedule(week)
    setErrors(problems ? Object.fromEntries(rows.map(({ key }, i) => [key, problems[i]])) : {})
    if (problems) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(saveSchedule({ doctorId, blocks: week }))
    if (saveSchedule.fulfilled.match(result)) {
      showToast({ title: labels.saved, variant: 'success' })
      // Renders the server components again, with the saved schedule
      router.refresh()
    }
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
    >
      {saveError && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[saveError]}
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">{labels.timeZoneNote}</p>
      {DAYS.map((dayOfWeek) => {
        const day = labels.days[dayOfWeek - 1]
        const ofDay = rows.filter((row) => row.dayOfWeek === dayOfWeek)
        return (
          <fieldset
            key={dayOfWeek}
            className="flex flex-col gap-3 rounded-lg border border-border p-4"
          >
            <legend className="px-1 font-semibold">{day}</legend>
            {ofDay.length === 0 && (
              <p className="text-sm text-muted-foreground">{labels.noBlocks}</p>
            )}
            {ofDay.map((row, index) => {
              const number = String(index + 1)
              // "(Lunes, horario 1)": which hours each field and button belongs to
              const which = labels.which.replace('{day}', day).replace('{number}', number)
              const error = (field: 'start' | 'end') => {
                const key = errors[row.key]?.[field]
                return key && labels.fieldErrors[key]
              }
              return (
                <div key={row.key} className="flex flex-wrap items-start gap-3">
                  <div className="w-36">
                    <Input
                      id={startId(row.key)}
                      type="time"
                      step={300}
                      label={
                        <>
                          {labels.from} <VisuallyHidden>({which})</VisuallyHidden>
                        </>
                      }
                      value={row.start}
                      onChange={(event) => change(row.key, 'start', event.target.value)}
                      error={error('start')}
                    />
                  </div>
                  <div className="w-36">
                    <Input
                      type="time"
                      step={300}
                      label={
                        <>
                          {labels.to} <VisuallyHidden>({which})</VisuallyHidden>
                        </>
                      }
                      value={row.end}
                      onChange={(event) => change(row.key, 'end', event.target.value)}
                      error={error('end')}
                    />
                  </div>
                  <Button variant="ghost" size="sm" className="mt-7" onClick={() => remove(row)}>
                    {labels.remove}{' '}
                    <VisuallyHidden>
                      {labels.removeWhich.replace('{number}', number).replace('{day}', day)}
                    </VisuallyHidden>
                  </Button>
                </div>
              )
            })}
            <Button
              id={addId(dayOfWeek)}
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => add(dayOfWeek)}
            >
              {labels.add} <VisuallyHidden>{labels.addTo.replace('{day}', day)}</VisuallyHidden>
            </Button>
          </fieldset>
        )
      })}
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={saving}
        loadingLabel={labels.submitting}
      >
        {labels.submit}
      </Button>
    </form>
  )
}
