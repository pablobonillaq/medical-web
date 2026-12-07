'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { validateNote, type NoteErrors } from '@/medical-records/note-rules'
import { MAX_AMENDMENT_REASON, SOAP_FIELDS, type SoapFields as Soap } from '@/medical-records/types'
import {
  amendErrorCleared,
  amendNote,
  selectAmendingNote,
  selectAmendNoteError,
} from '@/store/clinical-notes-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { SoapFields, soapFrom } from './soap-fields'

type Labels = Dictionary['clinicalNotes']

// One note as the list shows it, its dates and names already in words (decided on the server)
export type NoteItem = {
  id: string
  // "jueves, 26 de noviembre de 2026, 9:40": when the original was written
  date: string
  // "Ana Garay, Medicina general"
  author: string
  // "De la cita del…", or null when the note is for no appointment
  appointment: string | null
  // The latest version: the original, or its latest correction
  current: Soap
  // "Corregida el… Motivo: …", or null if it was never corrected
  corrected: string | null
  // The versions before the current one, the newest first
  earlier: { id: string; heading: string; soap: Soap }[]
  // Only who wrote it corrects it
  canAmend: boolean
}

type ClinicalNoteListProps = {
  patientId: string
  notes: NoteItem[]
  labels: Labels
}

// The four parts of a version of a note; the objective findings only when there are some. The
// text keeps the doctor's line breaks
function SoapDetails({ soap, labels }: { soap: Soap; labels: Labels }) {
  return (
    <dl className="flex flex-col gap-2">
      {SOAP_FIELDS.filter((field) => soap[field] !== null).map((field) => (
        <div key={field}>
          <dt className="text-sm font-semibold">{labels.fields[field]}</dt>
          <dd className="whitespace-pre-line">{soap[field]}</dd>
        </div>
      ))}
    </dl>
  )
}

// The correction of a note: the whole note, starting from its current version, and the reason
function AmendForm({
  patientId,
  note,
  labels,
  onCancel,
  onAmended,
}: {
  patientId: string
  note: NoteItem
  labels: Labels
  onCancel: () => void
  onAmended: () => void
}) {
  const dispatch = useAppDispatch()
  const amending = useAppSelector(selectAmendingNote)
  const amendError = useAppSelector(selectAmendNoteError)
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<NoteErrors>({})

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (amending) return

    const data = new FormData(event.currentTarget)
    const soap = soapFrom(data)
    const reason = String(data.get('reason'))
    const problems = validateNote({ ...soap, reason })
    setErrors(problems ?? {})
    if (problems) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(
      amendNote({
        patientId,
        noteId: note.id,
        note: { ...soap, objective: soap.objective || null },
        reason,
      }),
    )
    if (amendNote.fulfilled.match(result)) onAmended()
  }

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
    >
      {amendError && (
        <Alert variant="danger" title={labels.amendErrorTitle} announce="assertive">
          {labels.amendErrors[amendError]}
        </Alert>
      )}
      <SoapFields labels={labels} errors={errors} values={note.current} />
      <Textarea
        name="reason"
        label={labels.reason}
        hint={labels.reasonHint}
        required
        maxLength={MAX_AMENDMENT_REASON}
        rows={2}
        error={errors.reason && labels.fieldErrors.reason}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {labels.cancel}
        </Button>
        <Button type="submit" loading={amending} loadingLabel={labels.amending}>
          {labels.confirmAmend}
        </Button>
      </div>
    </form>
  )
}

// A patient's clinical notes, the newest first: the current version of each, when it was
// corrected and why, and its earlier versions. Who wrote a note corrects it in a dialog; after
// that the page reads the notes again
export function ClinicalNoteList({ patientId, notes, labels }: ClinicalNoteListProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const [amending, setAmending] = useState<NoteItem | null>(null)

  const openAmend = (note: NoteItem) => {
    dispatch(amendErrorCleared())
    setAmending(note)
  }

  const onAmended = () => {
    setAmending(null)
    showToast({ title: labels.amended, variant: 'success' })
    router.refresh()
  }

  if (notes.length === 0) return <p className="text-muted-foreground">{labels.none}</p>

  return (
    <>
      <ol className="flex flex-col gap-4">
        {notes.map((note) => (
          <li key={note.id}>
            <article
              aria-labelledby={`note-${note.id}`}
              className="flex flex-col gap-3 rounded-lg border border-border p-4"
            >
              <div className="flex flex-col gap-1">
                <h4 id={`note-${note.id}`} className="font-semibold">
                  {note.date}
                </h4>
                <p className="text-sm text-muted-foreground">{note.author}</p>
                {note.appointment && (
                  <p className="text-sm text-muted-foreground">{note.appointment}</p>
                )}
                {note.corrected && <p className="text-sm">{note.corrected}</p>}
              </div>
              <SoapDetails soap={note.current} labels={labels} />
              {note.earlier.length > 0 && (
                <details className="rounded-md bg-background p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {labels.earlier.replace('{count}', String(note.earlier.length))}
                  </summary>
                  <div className="mt-3 flex flex-col gap-4">
                    {note.earlier.map((version) => (
                      <section key={version.id} className="flex flex-col gap-2">
                        <h5 className="text-sm text-muted-foreground">{version.heading}</h5>
                        <SoapDetails soap={version.soap} labels={labels} />
                      </section>
                    ))}
                  </div>
                </details>
              )}
              {note.canAmend && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start"
                  onClick={() => openAmend(note)}
                >
                  {labels.amend}{' '}
                  <VisuallyHidden>{labels.amendWhich.replace('{date}', note.date)}</VisuallyHidden>
                </Button>
              )}
            </article>
          </li>
        ))}
      </ol>

      <Dialog
        open={amending !== null}
        onClose={() => setAmending(null)}
        title={labels.amendTitle}
        description={amending && labels.amendDescription.replace('{date}', amending.date)}
        closeLabel={labels.close}
        className="max-w-2xl"
      >
        {/* A new form for each correction, starting from that note's current version */}
        {amending && (
          <AmendForm
            key={amending.id}
            patientId={patientId}
            note={amending}
            labels={labels}
            onCancel={() => setAmending(null)}
            onAmended={onAmended}
          />
        )}
      </Dialog>
    </>
  )
}
