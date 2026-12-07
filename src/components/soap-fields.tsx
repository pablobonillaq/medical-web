import { Textarea } from '@/components/ui/textarea'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { isRequiredPart, type NoteErrors } from '@/medical-records/note-rules'
import { MAX_NOTE_TEXT, SOAP_FIELDS, type SoapFields as Soap } from '@/medical-records/types'

type SoapFieldsProps = {
  labels: Dictionary['clinicalNotes']
  errors: NoteErrors
  // The text to start with, when correcting a note
  values?: Soap
}

// The four parts of a note in SOAP order, each with what goes in it: for a new note and for a
// correction
export function SoapFields({ labels, errors, values }: SoapFieldsProps) {
  return SOAP_FIELDS.map((field) => (
    <Textarea
      key={field}
      name={field}
      label={labels.fields[field]}
      hint={labels.hints[field]}
      required={isRequiredPart(field)}
      defaultValue={values?.[field] ?? ''}
      maxLength={MAX_NOTE_TEXT}
      rows={4}
      error={errors[field] && labels.fieldErrors.required}
    />
  ))
}

// The four parts as the form has them, for validateNote and the API: the empty objective is null
export const soapFrom = (data: FormData) => {
  const text = (field: string) => String(data.get(field))
  return {
    subjective: text('subjective'),
    objective: text('objective'),
    assessment: text('assessment'),
    plan: text('plan'),
  }
}
