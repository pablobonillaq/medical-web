'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { validateNote, type NoteErrors } from '@/medical-records/note-rules'
import { createNote, selectCreateNoteError, selectCreatingNote } from '@/store/clinical-notes-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { SoapFields, soapFrom } from './soap-fields'

type NewNoteFormProps = {
  patientId: string
  // The doctor's appointments with the patient a note can be for, decided on the server
  appointments: { id: string; label: string }[]
  labels: Dictionary['clinicalNotes']
}

// A new clinical note, for one of the doctor's appointments with the patient or for none.
// After saving it the page reads the notes again
export function NewNoteForm({ patientId, appointments, labels }: NewNoteFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const creating = useAppSelector(selectCreatingNote)
  const createError = useAppSelector(selectCreateNoteError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<NoteErrors>({})

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (creating) return

    const form = event.currentTarget
    const data = new FormData(form)
    const note = soapFrom(data)
    const problems = validateNote(note)
    setErrors(problems ?? {})
    if (problems) {
      focusFirstInvalid()
      return
    }

    const appointmentId = String(data.get('appointmentId')) || undefined
    const result = await dispatch(
      createNote({
        patientId,
        appointmentId,
        note: { ...note, objective: note.objective || null },
      }),
    )
    if (createNote.fulfilled.match(result)) {
      form.reset()
      showToast({ title: labels.created, variant: 'success' })
      // Renders the server components again, with the new note first in the list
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
      className="flex flex-col gap-4"
    >
      {createError && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[createError]}
        </Alert>
      )}
      <Select name="appointmentId" label={labels.appointment} hint={labels.appointmentHint}>
        <option value="">{labels.noAppointment}</option>
        {appointments.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
      <SoapFields labels={labels} errors={errors} />
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={creating}
        loadingLabel={labels.submitting}
      >
        {labels.submit}
      </Button>
    </form>
  )
}
