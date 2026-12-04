// The clinic's catalog in the tests, as GET /services answers it. Fictitious, like the
// services in medical-api/requests.http
export const testServices = [
  {
    id: '0190a7b2-1111-7000-8000-000000000001',
    name: 'Consulta general',
    description: 'Valoración médica de primera vez o de seguimiento.',
    durationMinutes: 30,
    active: true,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  },
  {
    id: '0190a7b2-1111-7000-8000-000000000002',
    name: 'Ultrasonido',
    description: null,
    durationMinutes: 45,
    active: true,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  },
]

// GET /doctors as a visitor sees it: the public profile, sorted by last name
export const testDoctors = [
  {
    id: '0190a7b2-2222-7000-8000-000000000001',
    firstName: 'Ana',
    lastName: 'Garay',
    specialty: 'Medicina general',
    licenseNumber: '12345678',
    services: [{ id: testServices[0].id, name: 'Consulta general', durationMinutes: 30 }],
  },
  {
    id: '0190a7b2-2222-7000-8000-000000000002',
    firstName: 'Luis',
    lastName: 'Ruiz',
    specialty: 'Radiología',
    licenseNumber: '7654321',
    services: [
      { id: testServices[0].id, name: 'Consulta general', durationMinutes: 30 },
      { id: testServices[1].id, name: 'Ultrasonido', durationMinutes: 45 },
    ],
  },
]

// GET /doctors/:id/schedule: Ana Garay sees patients on Monday mornings and Wednesday
// afternoons, in the clinic's time
export const testSchedule = [
  { id: '0190a7b2-5555-7000-8000-000000000001', dayOfWeek: 1, start: '09:00', end: '13:00' },
  { id: '0190a7b2-5555-7000-8000-000000000002', dayOfWeek: 3, start: '16:00', end: '19:30' },
]

// GET /doctors/:id/time-off: Ana Garay's upcoming time off, whole days at the clinic (UTC-6)
export const testTimeOff = [
  {
    id: '0190a7b2-6666-7000-8000-000000000011',
    doctorId: '0190a7b2-2222-7000-8000-000000000001',
    startsAt: '2026-12-21T06:00:00.000Z',
    endsAt: '2026-12-26T06:00:00.000Z',
    reason: 'Vacaciones',
    createdAt: '2026-11-20T10:00:00.000Z',
  },
]
