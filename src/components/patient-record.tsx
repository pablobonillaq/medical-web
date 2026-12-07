import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ApiError } from '@/api/client'
import { appointmentDate, appointmentTime } from '@/appointments/format'
import { getMyPatientAppointments } from '@/appointments/server'
import type { Appointment } from '@/appointments/types'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { getMyDoctorId } from '@/doctors/schedule'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { attachmentItems } from '@/medical-records/attachment-rules'
import { getAttachments } from '@/medical-records/attachments'
import { getClinicalNotes } from '@/medical-records/clinical-notes'
import { getMedicalHistory } from '@/medical-records/medical-history'
import type {
  AttachmentPage,
  ClinicalNote,
  MedicalHistory,
  NotePage,
  NoteVersion,
} from '@/medical-records/types'
import { AttachmentList } from './attachment-list'
import { AttachmentUploadForm } from './attachment-upload-form'
import { ClinicalNoteList, type NoteItem } from './clinical-note-list'
import { historyUpdated } from './medical-history-details'
import { MedicalHistoryForm } from './medical-history-form'
import { NewNoteForm } from './new-note-form'
import { Pagination, pageParam } from './pagination'

type PatientRecordProps = {
  locale: Locale
  labels: Dictionary['patientRecordPage']
  fields: Dictionary['medicalHistory']
  notesLabels: Dictionary['clinicalNotes']
  filesLabels: Dictionary['attachments']
  roles: Dictionary['account']['roles']
  params: Promise<{ id: string }>
  // ?page= is the page of the clinical notes, and ?files= the page of the files
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const NOTES_PAGE_SIZE = 10
export const FILES_PAGE_SIZE = 10

// The appointments a note can be for: one that already started and was not cancelled nor
// missed, as the API asks
const NOTE_STATUSES = ['scheduled', 'confirmed', 'completed']

// The medical record of a patient, for a doctor who treats them: who they are, their medical
// history ready to change, the clinical notes, to write, read page by page and correct, and the
// files, to upload, download, review and void. A patient the doctor has never seen is a 404, as
// in the API. It reads the URL and the session, so the page puts it behind <Suspense>
export async function PatientRecord({
  locale,
  labels,
  fields,
  notesLabels,
  filesLabels,
  roles,
  params,
  searchParams,
}: PatientRecordProps) {
  const { id } = await params
  const { user } = await requireSession({ path: `/doctor/patients/${id}`, roles: ['doctor'] })
  const query = await searchParams
  const notesPage = pageParam(query.page)
  const filesPage = pageParam(query.files)

  const unavailable = (
    <Alert variant="warning" title={labels.unavailableTitle}>
      {labels.unavailable}
    </Alert>
  )
  let appointments: Appointment[]
  try {
    appointments = await getMyPatientAppointments(id)
  } catch {
    return unavailable
  }
  if (appointments.length === 0) notFound()
  const { patient } = appointments[0]

  let history: MedicalHistory | null
  let notes: NotePage
  let files: AttachmentPage
  let doctorId: string | null
  try {
    ;[history, notes, files, doctorId] = await Promise.all([
      getMedicalHistory(id),
      getClinicalNotes(id, { page: notesPage, pageSize: NOTES_PAGE_SIZE }),
      // The doctor also sees the voided files, with the reason
      getAttachments(id, { page: filesPage, pageSize: FILES_PAGE_SIZE, includeVoided: true }),
      getMyDoctorId(user.id),
    ])
  } catch (error) {
    // Only cancelled appointments: the API no longer counts the doctor as theirs
    if (error instanceof ApiError && error.status === 404) notFound()
    return unavailable
  }

  // "jueves, 26 de noviembre de 2026, 9:40", at the clinic
  const moment = (instant: string) =>
    `${appointmentDate(instant, locale)}, ${appointmentTime(instant, locale)}`
  const soapOf = ({ subjective, objective, assessment, plan }: NoteVersion) => ({
    subjective,
    objective,
    assessment,
    plan,
  })
  const toItem = (note: ClinicalNote): NoteItem => {
    const latest = note.amendments.at(-1)
    const appointment = appointments.find(({ id }) => id === note.appointmentId)
    return {
      id: note.id,
      date: moment(note.createdAt),
      author: notesLabels.by
        .replace('{name}', note.doctor.name)
        .replace('{specialty}', note.doctor.specialty),
      appointment:
        note.appointmentId === null
          ? null
          : appointment
            ? notesLabels.forAppointment.replace('{date}', moment(appointment.startsAt))
            : notesLabels.forOtherAppointment,
      // The latest correction, if there is one, is what the note says now
      current: soapOf(latest ?? note),
      corrected: latest
        ? notesLabels.corrected
            .replace('{date}', moment(latest.createdAt))
            .replace('{reason}', latest.amendmentReason)
        : null,
      // The earlier corrections, the newest first, and the original
      earlier: latest
        ? [
            ...note.amendments
              .slice(0, -1)
              .reverse()
              .map((amendment) => ({
                id: amendment.id,
                heading: notesLabels.correction
                  .replace('{date}', moment(amendment.createdAt))
                  .replace('{reason}', amendment.amendmentReason),
                soap: soapOf(amendment),
              })),
            {
              id: note.id,
              heading: notesLabels.original.replace('{date}', moment(note.createdAt)),
              soap: soapOf(note),
            },
          ]
        : [],
      canAmend: note.doctor.id === doctorId,
    }
  }

  // The appointments that already started, without a note among the ones on this page (the API
  // says so with a 409 for the rest)
  const now = new Date().toISOString()
  const noted = new Set(notes.notes.map(({ appointmentId }) => appointmentId))
  const noteAppointments = appointments
    .filter(
      ({ id, status, startsAt }) =>
        NOTE_STATUSES.includes(status) && startsAt <= now && !noted.has(id),
    )
    .map(({ id, startsAt }) => ({ id, label: moment(startsAt) }))
  const heading = 'text-xl font-semibold tracking-tight'
  // Each list keeps the page of the other one in the URL
  const path = `/${locale}/doctor/patients/${id}`
  const keep = (param: string, page: number) => (page > 1 ? { [param]: String(page) } : undefined)

  return (
    <div className="flex flex-col gap-10">
      <h2 className="text-2xl font-semibold tracking-tight">
        {patient.firstName} {patient.lastName}
      </h2>
      <section aria-labelledby="record-history" className="flex flex-col gap-4">
        <h2 id="record-history" className={heading}>
          {labels.history}
        </h2>
        <p className="text-muted-foreground">
          {history ? historyUpdated(history, locale, fields) : fields.none}
        </p>
        {/* The key starts the form over when the saved history comes back from the server */}
        <MedicalHistoryForm
          key={history?.updatedAt ?? 'none'}
          patientId={id}
          history={history}
          labels={labels}
          fields={fields}
        />
      </section>
      <section aria-labelledby="record-notes" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 id="record-notes" className={heading}>
            {notesLabels.title}
          </h2>
          <p className="text-muted-foreground">{notesLabels.intro}</p>
        </div>
        <section aria-labelledby="record-new-note" className="flex flex-col gap-4">
          <h3 id="record-new-note" className="text-lg font-semibold">
            {notesLabels.new}
          </h3>
          <NewNoteForm patientId={id} appointments={noteAppointments} labels={notesLabels} />
        </section>
        <section aria-labelledby="record-note-list" className="flex flex-col gap-4">
          <h3 id="record-note-list" className="text-lg font-semibold">
            {notesLabels.list}
          </h3>
          <ClinicalNoteList patientId={id} notes={notes.notes.map(toItem)} labels={notesLabels} />
          <Pagination
            path={path}
            query={keep('files', filesPage)}
            label={notesLabels.pagination}
            page={notesPage}
            pageSize={NOTES_PAGE_SIZE}
            total={notes.total}
            previous={notesLabels.newer}
            next={notesLabels.older}
            pageOf={notesLabels.pageOf}
          />
        </section>
      </section>
      <section aria-labelledby="record-files" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 id="record-files" className={heading}>
            {filesLabels.title}
          </h2>
          <p className="text-muted-foreground">{filesLabels.introDoctor}</p>
        </div>
        <section aria-labelledby="record-upload" className="flex flex-col gap-4">
          <h3 id="record-upload" className="text-lg font-semibold">
            {filesLabels.upload}
          </h3>
          <AttachmentUploadForm patientId={id} labels={filesLabels} />
        </section>
        <section aria-labelledby="record-file-list" className="flex flex-col gap-4">
          <h3 id="record-file-list" className="text-lg font-semibold">
            {filesLabels.list}
          </h3>
          <AttachmentList
            patientId={id}
            items={attachmentItems(files.attachments, {
              locale,
              labels: filesLabels,
              roles,
              viewer: 'doctor',
            })}
            none={filesLabels.none}
            labels={filesLabels}
          />
          <Pagination
            path={path}
            query={keep('page', notesPage)}
            param="files"
            label={filesLabels.pagination}
            page={filesPage}
            pageSize={FILES_PAGE_SIZE}
            total={files.total}
            previous={filesLabels.newer}
            next={filesLabels.older}
            pageOf={filesLabels.pageOf}
          />
        </section>
      </section>
      <Link
        href={`/${locale}/doctor/agenda`}
        className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
      >
        {labels.back}
      </Link>
    </div>
  )
}

// aria-busy and a text for screen readers say that the record is loading
export function PatientRecordFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
