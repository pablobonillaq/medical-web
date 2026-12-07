import type { Attachment, AttachmentPage, ClinicalNote, NotePage } from '@/medical-records/types'
import { testAppointment } from './appointments'
import { testDoctors } from './catalog'

// The medical history of the fictitious patient (Luz Méndez, see ./patients), as GET
// /patients/:id/medical-history answers it. Recorded by Ana Garay
export const testMedicalHistory = {
  id: '0190a7b2-7777-7000-8000-000000000001',
  patientId: '0190a7b2-3333-7000-8000-000000000001',
  bloodType: 'O+' as const,
  allergies: 'Polen',
  chronicConditions: null,
  currentMedications: 'Loratadina en primavera',
  surgicalHistory: null,
  familyHistory: 'Diabetes tipo 2 (madre)',
  createdAt: '2026-11-20T16:20:00.000Z',
  updatedAt: '2026-11-20T16:20:00.000Z',
  updatedBy: { userId: '3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a', name: 'Ana Garay' },
}

const patientId = testAppointment.patient.id
const ana = { id: testDoctors[0].id, name: 'Ana Garay', specialty: 'Medicina general' }
const ruiz = { id: testDoctors[1].id, name: 'Luis Ruiz', specialty: 'Radiología' }

// The clinical notes of the fictitious patient, the newest first, as GET /patients/:id/notes
// answers them: Ana Garay's, without an appointment, and Luis Ruiz's of the test appointment,
// corrected the next day
export const testNotes: ClinicalNote[] = [
  {
    id: '0190a7b2-8888-7000-8000-000000000003',
    patientId,
    appointmentId: null,
    amendsNoteId: null,
    amendmentReason: null,
    subjective: 'Llama por tos seca de tres días, sin fiebre.',
    objective: null,
    assessment: 'Probable rinitis alérgica.',
    plan: 'Loratadina 10 mg cada 24 horas por 7 días.',
    createdAt: '2026-12-01T17:10:00.000Z',
    doctor: ana,
    amendments: [],
  },
  {
    id: '0190a7b2-8888-7000-8000-000000000001',
    patientId,
    appointmentId: testAppointment.id,
    amendsNoteId: null,
    amendmentReason: null,
    subjective: 'Dolor abdominal leve.',
    objective: 'Ultrasonido abdominal sin hallazgos.',
    assessment: 'Estudio normal.',
    plan: 'Control en 6 meses.',
    createdAt: '2026-11-26T15:40:00.000Z',
    doctor: ruiz,
    amendments: [
      {
        id: '0190a7b2-8888-7000-8000-000000000002',
        patientId,
        appointmentId: null,
        amendsNoteId: '0190a7b2-8888-7000-8000-000000000001',
        amendmentReason: 'El control es en 12 meses',
        subjective: 'Dolor abdominal leve.',
        objective: 'Ultrasonido abdominal sin hallazgos.',
        assessment: 'Estudio normal.',
        plan: 'Control en 12 meses.',
        createdAt: '2026-11-27T16:00:00.000Z',
        doctor: ruiz,
      },
    ],
  },
]

export const testNotePage: NotePage = { notes: testNotes, page: 1, pageSize: 10, total: 2 }

// The files of the fictitious patient, the newest first, as GET /patients/:id/attachments answers
// them: a lab result she uploaded, still to review, and an ultrasound Luis Ruiz uploaded
export const testAttachments: Attachment[] = [
  {
    id: '0190a7b2-9999-7000-8000-000000000002',
    patientId,
    clinicalNoteId: null,
    category: 'lab_result',
    description: 'Biometría hemática de noviembre',
    originalName: 'biometria.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 250_880,
    status: 'pending_review',
    reviewedAt: null,
    voidedAt: null,
    voidReason: null,
    createdAt: '2026-12-02T18:30:00.000Z',
    uploadedBy: { id: '7d1f6c2a-4b5e-4f3a-9c8d-1a2b3c4d5e6f', role: 'patient', name: null },
  },
  {
    id: '0190a7b2-9999-7000-8000-000000000001',
    patientId,
    clinicalNoteId: '0190a7b2-8888-7000-8000-000000000001',
    category: 'imaging',
    description: null,
    originalName: 'ultrasonido-abdominal.png',
    mimeType: 'image/png',
    sizeBytes: 1_887_437,
    status: 'reviewed',
    reviewedAt: '2026-11-26T15:45:00.000Z',
    voidedAt: null,
    voidReason: null,
    createdAt: '2026-11-26T15:45:00.000Z',
    uploadedBy: { id: 'user-ruiz', role: 'doctor', name: 'Luis Ruiz' },
  },
]

export const testAttachmentPage: AttachmentPage = {
  attachments: testAttachments,
  page: 1,
  pageSize: 10,
  total: 2,
}
