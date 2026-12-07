import { appointmentDate } from '@/appointments/format'
import type { Role } from '@/auth/types'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { ALLOWED_FILE_TYPES, MAX_FILE_SIZE, type Attachment, type AttachmentStatus } from './types'

// Why a file can't be uploaded: the keys of attachments.fieldErrors
export type FileError = 'required' | 'empty' | 'tooLarge' | 'type'

// The API's rules for a file, checked before sending: one file, not empty, 10 MB at most and of
// an allowed type (the type the browser says; the API checks the content too). null when fine
export function validateFile(file: File | null): FileError | null {
  if (!file) return 'required'
  if (file.size === 0) return 'empty'
  if (file.size > MAX_FILE_SIZE) return 'tooLarge'
  return ALLOWED_FILE_TYPES.includes(file.type) ? null : 'type'
}

// "245 kB" or "1.2 MB", as each language writes them
export const fileSize = (bytes: number, locale: Locale) => {
  const megabytes = bytes / (1024 * 1024)
  return megabytes >= 1
    ? new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'megabyte',
        maximumFractionDigits: 1,
      }).format(megabytes)
    : new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilobyte' }).format(
        Math.max(1, Math.round(bytes / 1024)),
      )
}

// One file as the lists show it, in words, and what the viewer may do with it
export type AttachmentItem = {
  id: string
  name: string
  // "Resultado de laboratorio · 1.2 MB · jueves, 26 de noviembre de 2026"
  details: string
  // "Subido por Ana Garay", or by a role when it was not a doctor
  uploadedBy: string
  description: string | null
  status: AttachmentStatus
  // "Motivo de la anulación: …" for a voided file
  voided: string | null
  // Where the browser downloads it; null for the front desk, who never opens clinical files
  downloadHref: string | null
  // Only the treating doctor reviews and voids files
  canReview: boolean
  canVoid: boolean
}

type ItemsOptions = {
  locale: Locale
  labels: Dictionary['attachments']
  roles: Dictionary['account']['roles']
  // Who is looking: the doctor who treats the patient, the patient, or the front desk
  viewer: Extract<Role, 'doctor' | 'patient' | 'employee'>
}

export const attachmentItems = (
  attachments: Attachment[],
  { locale, labels, roles, viewer }: ItemsOptions,
): AttachmentItem[] =>
  attachments.map((attachment) => ({
    id: attachment.id,
    name: attachment.originalName,
    details: [
      labels.categories[attachment.category],
      fileSize(attachment.sizeBytes, locale),
      appointmentDate(attachment.createdAt, locale),
    ].join(' · '),
    uploadedBy: labels.uploadedBy.replace(
      '{who}',
      attachment.uploadedBy.name ?? roles[attachment.uploadedBy.role],
    ),
    description: attachment.description,
    status: attachment.status,
    voided:
      attachment.voidReason && labels.voidedBecause.replace('{reason}', attachment.voidReason),
    downloadHref:
      viewer === 'employee'
        ? null
        : `/api/patients/${attachment.patientId}/attachments/${attachment.id}/download`,
    canReview: viewer === 'doctor' && attachment.status === 'pending_review',
    canVoid: viewer === 'doctor' && attachment.status !== 'voided',
  }))
