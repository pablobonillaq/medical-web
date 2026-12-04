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
