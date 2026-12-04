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
