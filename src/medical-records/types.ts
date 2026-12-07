import type { Role } from '@/auth/types'
// The medical history as the API keeps it (medical-api, medical-records.constants.ts)
export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const

export type BloodType = (typeof BLOOD_TYPES)[number]

// The free-text fields, in the order the record shows them: short summaries, not notes
export const HISTORY_TEXT_FIELDS = [
  'allergies',
  'chronicConditions',
  'currentMedications',
  'surgicalHistory',
  'familyHistory',
] as const

export type HistoryTextField = (typeof HISTORY_TEXT_FIELDS)[number]

// The most each text field takes
export const MAX_HISTORY_TEXT = 2000

// What the treating doctor writes: null is "not recorded"
export type MedicalHistoryFields = { bloodType: BloodType | null } & Record<
  HistoryTextField,
  string | null
>

// GET /patients/:id/medical-history, with who changed it last (their name, if a doctor)
export type MedicalHistory = MedicalHistoryFields & {
  id: string
  patientId: string
  updatedAt: string
  updatedBy: { userId: string; name: string | null }
}

// A clinical note in SOAP format: Subjective (what the patient reports), Objective (exam
// findings, optional), Assessment (diagnosis) and Plan (treatment and follow-up)
export const SOAP_FIELDS = ['subjective', 'objective', 'assessment', 'plan'] as const

export type SoapField = (typeof SOAP_FIELDS)[number]

// The most each part of a note takes, and the reason of a correction
export const MAX_NOTE_TEXT = 5000
export const MAX_AMENDMENT_REASON = 500

export type SoapFields = {
  subjective: string
  objective: string | null
  assessment: string
  plan: string
}

// One version of a note as the API answers it: the original, or a correction of it
// (amendsNoteId and amendmentReason). Notes are never edited nor deleted
export type NoteVersion = SoapFields & {
  id: string
  patientId: string
  appointmentId: string | null
  amendsNoteId: string | null
  amendmentReason: string | null
  createdAt: string
  doctor: { id: string; name: string; specialty: string }
}

// A correction: it always says which note it corrects and why
export type NoteAmendment = NoteVersion & { amendsNoteId: string; amendmentReason: string }

// An original note with its corrections, the oldest first
export type ClinicalNote = NoteVersion & { amendments: NoteAmendment[] }

// One page of GET /patients/:id/notes: the original notes, the newest first
export type NotePage = {
  notes: ClinicalNote[]
  page: number
  pageSize: number
  total: number
}

// The files of a medical record, as the API keeps them (medical-api, attachments.constants.ts)
export const ATTACHMENT_CATEGORIES = [
  'lab_result',
  'imaging',
  'prescription',
  'referral',
  'other',
] as const

export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number]

// 10 MB at most, and only PDF, JPEG, PNG or WebP: the API checks the content, not the name
export const MAX_FILE_SIZE = 10 * 1024 * 1024
export const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const MAX_ATTACHMENT_DESCRIPTION = 500
export const MAX_VOID_REASON = 500

// A file from the patient or the front desk waits for the doctor's review; a wrong one is
// voided, never deleted
export type AttachmentStatus = 'pending_review' | 'reviewed' | 'voided'

// One file of GET /patients/:id/attachments, without the file itself (it is downloaded apart)
export type Attachment = {
  id: string
  patientId: string
  clinicalNoteId: string | null
  category: AttachmentCategory
  description: string | null
  originalName: string
  mimeType: string
  sizeBytes: number
  status: AttachmentStatus
  reviewedAt: string | null
  voidedAt: string | null
  voidReason: string | null
  createdAt: string
  uploadedBy: { id: string; role: Role; name: string | null }
}

// One page of GET /patients/:id/attachments, the newest first
export type AttachmentPage = {
  attachments: Attachment[]
  page: number
  pageSize: number
  total: number
}
