import { http, HttpResponse } from 'msw/http'
import { testDoctors, testSchedule, testServices, testTimeOff } from './catalog'
import { testAccessLog, testPatientPage, testProfile, testWalkIn } from './patients'
import { testAppointment, testAvailability } from './appointments'
import { testAdminDoctors, testAdminServices, testAdminUsers, testAuditLog } from './admin'
import { testConversation, testConversationPage, testMessages } from './chat'
import {
  testAttachmentPage,
  testAttachments,
  testMedicalHistory,
  testNotePage,
  testNotes,
} from './medical-records'

// The default answers of the fake API, shaped like the real Express API. A test that needs
// another answer replaces one with server.use(...) for that test only.
// "*/api/..." matches the path on any origin
export const handlers = [
  http.get('*/api/health', () =>
    HttpResponse.json({
      status: 'ok',
      database: 'up',
      uptime: 120,
      timestamp: '2026-11-18T10:00:00.000Z',
    }),
  ),
  http.patch('*/api/appointments/:id/reschedule', () =>
    HttpResponse.json({ appointment: testAppointment }),
  ),
  // The Next.js server reads the catalog straight from the API (API_URL), without /api
  http.get('*/services', () => HttpResponse.json({ services: testServices })),
  http.get('*/doctors', () => HttpResponse.json({ doctors: testDoctors })),
  // A doctor's weekly schedule, read on the server, and the new one the browser sends
  http.get('*/doctors/:id/schedule', () => HttpResponse.json({ blocks: testSchedule })),
  http.put('*/api/doctors/:id/schedule', async ({ request }) => {
    const { blocks } = (await request.json()) as { blocks: object[] }
    return HttpResponse.json({
      blocks: blocks.map((block, i) => ({
        id: `0190a7b2-5555-7000-8000-00000000010${i}`,
        ...block,
      })),
    })
  }),
  // A doctor's upcoming time off, read on the server, and the changes the browser sends
  http.get('*/doctors/:id/time-off', () => HttpResponse.json({ timeOff: testTimeOff })),
  http.post('*/api/doctors/:id/time-off', async ({ request, params }) =>
    HttpResponse.json(
      {
        timeOff: {
          id: '0190a7b2-6666-7000-8000-000000000012',
          doctorId: params.id,
          reason: null,
          ...((await request.json()) as object),
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201 },
    ),
  ),
  http.delete(
    '*/api/doctors/:id/time-off/:timeOffId',
    () => new HttpResponse(null, { status: 204 }),
  ),
  // The signed-in patient's profile, read on the server, and the change the browser sends
  http.get('*/patients/me', () => HttpResponse.json({ patient: testProfile })),
  http.get('*/patients/me/access-log', () => HttpResponse.json(testAccessLog)),
  // The front desk's patient search, and one patient's file
  http.get('*/patients', () => HttpResponse.json(testPatientPage)),
  http.get('*/patients/:id', () => HttpResponse.json({ patient: testWalkIn })),
  http.post('*/api/patients', () => HttpResponse.json({ patient: testWalkIn }, { status: 201 })),
  http.patch('*/api/patients/:id', async ({ request }) =>
    HttpResponse.json({
      patient: {
        ...testProfile,
        ...((await request.json()) as object),
        updatedAt: new Date().toISOString(),
      },
    }),
  ),
  // A patient's medical history, read on the server, and the new one the doctor sends
  http.get('*/patients/:id/medical-history', () =>
    HttpResponse.json({ medicalHistory: testMedicalHistory }),
  ),
  http.put('*/api/patients/:id/medical-history', async ({ request }) =>
    HttpResponse.json({
      medicalHistory: {
        ...testMedicalHistory,
        ...((await request.json()) as object),
        updatedAt: new Date().toISOString(),
      },
    }),
  ),
  // A patient's clinical notes, read on the server, and the notes and corrections the doctor
  // sends
  http.get('*/patients/:id/notes', () => HttpResponse.json(testNotePage)),
  http.post('*/api/patients/:id/notes', async ({ request }) =>
    HttpResponse.json(
      { note: { ...testNotes[0], ...((await request.json()) as object) } },
      { status: 201 },
    ),
  ),
  http.post('*/api/patients/:id/notes/:noteId/amendments', async ({ request, params }) => {
    const { reason, ...note } = (await request.json()) as { reason: string }
    return HttpResponse.json(
      {
        note: {
          ...testNotes[0],
          ...note,
          id: '0190a7b2-8888-7000-8000-000000000004',
          amendsNoteId: params.noteId,
          amendmentReason: reason,
        },
      },
      { status: 201 },
    )
  }),
  // A patient's files, read on the server, and the uploads and changes the browser sends
  http.get('*/patients/:id/attachments', () => HttpResponse.json(testAttachmentPage)),
  http.post('*/api/patients/:id/attachments', () =>
    HttpResponse.json({ attachment: testAttachments[0] }, { status: 201 }),
  ),
  http.post('*/api/patients/:id/attachments/:attachmentId/review', () =>
    HttpResponse.json({ attachment: { ...testAttachments[0], status: 'reviewed' } }),
  ),
  http.post('*/api/patients/:id/attachments/:attachmentId/void', () =>
    HttpResponse.json({ attachment: { ...testAttachments[0], status: 'voided' } }),
  ),
  // The chat with the front desk: the patient's conversation, the front desk inbox and one
  // conversation, and its messages, read on the server; and what the browser sends
  http.get('*/conversations/me', () => HttpResponse.json({ conversation: testConversation })),
  http.get('*/conversations', () => HttpResponse.json(testConversationPage)),
  http.get('*/conversations/:id', () => HttpResponse.json({ conversation: testConversation })),
  http.get('*/conversations/:id/messages', () =>
    HttpResponse.json({ messages: testMessages, nextCursor: null }),
  ),
  http.post('*/api/conversations/me/messages', async ({ request }) => {
    const { body } = (await request.json()) as { body: string }
    return HttpResponse.json(
      {
        message: { ...testMessages[0], id: '0190a7b2-bbbb-7000-8000-000000000009', body },
        conversation: { ...testConversation, unreadCount: 0 },
      },
      { status: 201 },
    )
  }),
  http.post('*/api/conversations/:id/read', () =>
    HttpResponse.json({ conversation: { ...testConversation, unreadCount: 0 } }),
  ),
  http.patch('*/api/conversations/:id/status', async ({ request }) => {
    const { status } = (await request.json()) as { status: 'open' | 'closed' }
    return HttpResponse.json({ conversation: { ...testConversation, status } })
  }),
  // The administration: the accounts, read on the server, and the changes the browser sends
  http.get('*/users', () => HttpResponse.json({ users: testAdminUsers })),
  http.post('*/api/users', async ({ request }) => {
    const { email, role } = (await request.json()) as { email: string; role: 'admin' | 'employee' }
    return HttpResponse.json(
      { user: { ...testAdminUsers[2], id: '6a7b8c9d-0e1f-4a2b-9c3d-4e5f6a7b8c9d', email, role } },
      { status: 201 },
    )
  }),
  http.patch('*/api/users/:id', async ({ request, params }) => {
    const changes = (await request.json()) as object
    const user = testAdminUsers.find(({ id }) => id === params.id) ?? testAdminUsers[2]
    return HttpResponse.json({ user: { ...user, ...changes } })
  }),
  // The services the administrator changes in the browser
  http.post('*/api/services', async ({ request }) => {
    const body = (await request.json()) as object
    return HttpResponse.json(
      {
        service: {
          ...testAdminServices[0],
          id: '0190a7b2-1111-7000-8000-000000000010',
          active: true,
          ...body,
        },
      },
      { status: 201 },
    )
  }),
  http.patch('*/api/services/:id', async ({ request, params }) => {
    const changes = (await request.json()) as object
    const service = testAdminServices.find(({ id }) => id === params.id) ?? testAdminServices[0]
    return HttpResponse.json({ service: { ...service, ...changes } })
  }),
  // The audit log, read on the server
  http.get('*/audit-logs', () =>
    HttpResponse.json({ entries: testAuditLog, page: 1, pageSize: 20, total: testAuditLog.length }),
  ),
  // The doctors the administrator adds and changes in the browser
  http.post('*/api/doctors', async ({ request }) => {
    // The answer has the profile and the email, never the password
    const { firstName, lastName, specialty, licenseNumber, email } =
      (await request.json()) as Record<string, string>
    return HttpResponse.json(
      {
        doctor: {
          ...testAdminDoctors[0],
          id: '0190a7b2-2222-7000-8000-000000000010',
          userId: '8d9e0f1a-2b3c-4d4e-9f5a-6b7c8d9e0f1a',
          firstName,
          lastName,
          specialty,
          licenseNumber,
          email,
          services: [],
        },
      },
      { status: 201 },
    )
  }),
  http.patch('*/api/doctors/:id', async ({ request, params }) => {
    const changes = (await request.json()) as object
    const doctor = testAdminDoctors.find(({ id }) => id === params.id) ?? testAdminDoctors[0]
    return HttpResponse.json({ doctor: { ...doctor, ...changes } })
  }),
  http.put('*/api/doctors/:id/services', async ({ request, params }) => {
    const { serviceIds } = (await request.json()) as { serviceIds: string[] }
    const doctor = testAdminDoctors.find(({ id }) => id === params.id) ?? testAdminDoctors[0]
    const services = testAdminServices.filter(({ id }) => serviceIds.includes(id))
    return HttpResponse.json({ doctor: { ...doctor, services } })
  }),
  // Booking: the free times and one appointment, read on the server; the booking itself is sent
  // by the browser
  http.get('*/availability', () => HttpResponse.json(testAvailability)),
  http.get('*/appointments/:id', () => HttpResponse.json({ appointment: testAppointment })),
  // The patient's appointments, one page, and the changes the browser sends
  http.get('*/appointments', () =>
    HttpResponse.json({ appointments: [testAppointment], page: 1, pageSize: 10, total: 1 }),
  ),
  http.patch('*/api/appointments/:id/status', () =>
    HttpResponse.json({ appointment: { ...testAppointment, status: 'confirmed' } }),
  ),
  http.patch('*/api/appointments/:id/cancel', () =>
    HttpResponse.json({ appointment: { ...testAppointment, status: 'cancelled' } }),
  ),
  http.post('*/api/appointments', () =>
    HttpResponse.json({ appointment: testAppointment }, { status: 201 }),
  ),
]
