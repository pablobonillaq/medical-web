'use client'

import { useRouter } from 'next/navigation'
import type { FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useHydrated } from '@/lib/use-hydrated'
import {
  BLOOD_TYPES,
  HISTORY_TEXT_FIELDS,
  MAX_HISTORY_TEXT,
  type BloodType,
  type HistoryTextField,
  type MedicalHistory,
  type MedicalHistoryFields,
} from '@/medical-records/types'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  saveMedicalHistory,
  selectSaveHistoryError,
  selectSavingHistory,
} from '@/store/medical-history-slice'

type MedicalHistoryFormProps = {
  patientId: string
  // The history the API has, or null if nothing has been recorded yet. After saving, the page
  // reads it again and the form starts over with it
  history: MedicalHistory | null
  labels: Dictionary['patientRecordPage']
  fields: Dictionary['medicalHistory']
}

// The treating doctor's form for the medical history: the blood type and a summary of each
// part. The whole history is saved at once; an empty field is "not recorded"
export function MedicalHistoryForm({
  patientId,
  history,
  labels,
  fields,
}: MedicalHistoryFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const saving = useAppSelector(selectSavingHistory)
  const saveError = useAppSelector(selectSaveHistoryError)
  const hydrated = useHydrated()

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const data = new FormData(event.currentTarget)
    const text = Object.fromEntries(
      HISTORY_TEXT_FIELDS.map((field) => [field, String(data.get(field))]),
    ) as Record<HistoryTextField, string>
    const updated: MedicalHistoryFields = {
      bloodType: (String(data.get('bloodType')) || null) as BloodType | null,
      ...text,
    }

    const result = await dispatch(saveMedicalHistory({ patientId, history: updated }))
    if (saveMedicalHistory.fulfilled.match(result)) {
      showToast({ title: labels.saved, variant: 'success' })
      // Renders the server components again, with the saved history
      router.refresh()
    }
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {saveError && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[saveError]}
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">{labels.historyHint}</p>
      <div className="w-48">
        <Select name="bloodType" label={fields.bloodType} defaultValue={history?.bloodType ?? ''}>
          <option value="">{fields.notRecorded}</option>
          {BLOOD_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
      </div>
      {HISTORY_TEXT_FIELDS.map((field) => (
        <Textarea
          key={field}
          name={field}
          label={fields.fields[field]}
          defaultValue={history?.[field] ?? ''}
          maxLength={MAX_HISTORY_TEXT}
          rows={3}
        />
      ))}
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
