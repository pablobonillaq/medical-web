import { Fragment } from 'react'
import { appointmentDate } from '@/appointments/format'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { HISTORY_TEXT_FIELDS, type MedicalHistory } from '@/medical-records/types'

type Labels = Dictionary['medicalHistory']

// "Actualizados el viernes, 20 de noviembre de 2026 por Ana Garay.": when, at the clinic, and by
// whom (only doctors have a name to show)
export const historyUpdated = (history: MedicalHistory, locale: Locale, labels: Labels) => {
  const date = appointmentDate(history.updatedAt, locale)
  return history.updatedBy.name
    ? labels.updated.replace('{date}', date).replace('{name}', history.updatedBy.name)
    : labels.updatedNoName.replace('{date}', date)
}

// The medical history to read: the blood type and each summary, or "Sin registrar". The text
// keeps the doctor's line breaks
export function MedicalHistoryDetails({
  history,
  labels,
}: {
  history: MedicalHistory
  labels: Labels
}) {
  const value = (text: string | null) =>
    text ?? <span className="text-muted-foreground">{labels.notRecorded}</span>

  return (
    <dl className="grid gap-4 sm:grid-cols-[auto_1fr] sm:gap-x-8">
      <dt className="text-sm text-muted-foreground">{labels.bloodType}</dt>
      <dd className="font-medium">{value(history.bloodType)}</dd>
      {HISTORY_TEXT_FIELDS.map((field) => (
        <Fragment key={field}>
          <dt className="text-sm text-muted-foreground">{labels.fields[field]}</dt>
          <dd className="font-medium whitespace-pre-line">{value(history[field])}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
