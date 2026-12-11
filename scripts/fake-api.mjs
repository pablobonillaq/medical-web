// A stand-in for the Express API in the end-to-end tests and Lighthouse CI, which run without
// the API and its database. It answers only what the pages ask for today, shaped like the real
// API; anything else is 404. Next.js forwards /api/* to it through API_URL, as it would to the
// real API. The accounts are fictitious, like the ones in medical-api/requests.http
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { Server } from 'socket.io'

const PORT = Number(process.env.FAKE_API_PORT ?? 3000)
const SESSION_COOKIE = 'access_token'

const patient = {
  id: '7d1f6c2a-4b5e-4f3a-9c8d-1a2b3c4d5e6f',
  email: 'paciente@test.com',
  role: 'patient',
}

const employee = {
  id: '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f',
  email: 'recepcion@clinica.test',
  role: 'employee',
}

// Ana Garay's account: a doctor sees and changes her own appointments only
const doctorUser = {
  id: '3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a',
  email: 'dra.garay@clinica.test',
  role: 'doctor',
}

// The administrator: manages the accounts
const adminUser = {
  id: '4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b',
  email: 'admin@clinica.test',
  role: 'admin',
}

// The accounts of the other two doctors, so the administrator sees each doctor's email and status
const moralesUser = {
  id: '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d',
  email: 'dra.morales@clinica.test',
  role: 'doctor',
}
const ruizUser = {
  id: '6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e',
  email: 'dr.ruiz@clinica.test',
  role: 'doctor',
}

// The doctor profile of each doctor's account, as the real API links them
const doctorOfAccount = new Map([
  [doctorUser.id, '0190a7b2-2222-7000-8000-000000000001'],
  [moralesUser.id, '0190a7b2-2222-7000-8000-000000000002'],
  [ruizUser.id, '0190a7b2-2222-7000-8000-000000000003'],
])

const PASSWORD = '12345678'

// The clinic's active services, as GET /services lists them (sorted by name)
const service = (id, name, description, durationMinutes) => ({
  id: `0190a7b2-1111-7000-8000-00000000000${id}`,
  name,
  description,
  durationMinutes,
  active: true,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
})
const services = [
  service(1, 'Consulta general', 'Valoración médica de primera vez o de seguimiento.', 30),
  service(2, 'Electrocardiograma', 'Registro de la actividad eléctrica del corazón.', 20),
  service(3, 'Pediatría', 'Consulta para niñas, niños y adolescentes.', 30),
  service(4, 'Ultrasonido', null, 45),
]

// The clinic's doctors, sorted by last name. Each one keeps the services it offers as the
// appointments use them; GET /doctors shows them to visitors and to the staff
const offering = (...ids) => services.filter((_, index) => ids.includes(index + 1))
const serviceOfDoctor = ({ id, name, durationMinutes }) => ({ id, name, durationMinutes })
const doctor = (id, firstName, lastName, specialty, licenseNumber, serviceIds) => ({
  id: `0190a7b2-2222-7000-8000-00000000000${id}`,
  firstName,
  lastName,
  specialty,
  licenseNumber,
  createdAt: '2026-11-03T16:00:00.000Z',
  updatedAt: '2026-11-03T16:00:00.000Z',
  services: offering(...serviceIds).map(serviceOfDoctor),
})
const doctors = [
  doctor(1, 'Ana', 'Garay', 'Medicina general', '12345678', [1, 2]),
  doctor(2, 'Sofía', 'Morales', 'Pediatría', '23456789', [1, 3]),
  doctor(3, 'Luis', 'Ruiz', 'Radiología', '7654321', [4]),
]

// The accesses to the fictitious patient's record, the latest first. Staff names are shown only
// for doctors, as in the real API
const accessLog = [
  {
    id: '0190a7b2-5555-7000-8000-000000000003',
    action: 'create',
    resource: 'clinical_note',
    resourceId: '0190a7b2-6666-7000-8000-000000000001',
    createdAt: '2026-11-20T16:20:00.000Z',
    actor: { role: 'doctor', name: 'Ana Garay' },
  },
  {
    id: '0190a7b2-5555-7000-8000-000000000002',
    action: 'read',
    resource: 'medical_history',
    resourceId: null,
    createdAt: '2026-11-20T16:05:00.000Z',
    actor: { role: 'doctor', name: 'Ana Garay' },
  },
  {
    id: '0190a7b2-5555-7000-8000-000000000001',
    action: 'denied',
    resource: 'clinical_note',
    resourceId: '0190a7b2-6666-7000-8000-000000000001',
    createdAt: '2026-11-19T21:30:00.000Z',
    actor: { role: 'employee', name: null },
  },
]

// Appointments, by id, with the account of the patient who booked them. In memory only
const appointments = new Map()

// The clinic is in Mexico City: UTC-6 all year. Every doctor works from 9:00 to 13:00, with a
// possible start every 15 minutes, as in the real API
const CLINIC_OFFSET_HOURS = 6
const clinicToday = () =>
  new Date(Date.now() - CLINIC_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10)
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000

// The free times of a doctor for a service on a date, or the reason the API would give for none
const freeSlots = (doctorId, serviceId, date) => {
  const doctor = doctors.find(({ id }) => id === doctorId)
  if (!doctor) return { status: 404, body: { error: 'Doctor not found' } }
  const service = doctor.services.find(({ id }) => id === serviceId)
  if (!service) return { status: 400, body: { error: 'The doctor does not offer this service' } }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
    return { status: 400, body: { error: 'date must use the YYYY-MM-DD format' } }
  }
  const daysAhead = daysBetween(clinicToday(), date)
  if (daysAhead < 0) return { status: 400, body: { error: 'date cannot be in the past' } }
  if (daysAhead > 90) return { status: 400, body: { error: 'date can be at most 90 days ahead' } }

  const taken = [...appointments.values()]
    // Cancelled appointments free their time, as in the real API
    .filter(({ appointment }) => appointment.doctor.id === doctorId)
    .filter(({ appointment }) => ['scheduled', 'confirmed'].includes(appointment.status))
    .map(({ appointment }) => appointment.startsAt)
  const slots = []
  for (let minute = 9 * 60; minute + service.durationMinutes <= 13 * 60; minute += 15) {
    const startsAt = new Date(
      Date.parse(`${date}T00:00:00.000Z`) + (minute + CLINIC_OFFSET_HOURS * 60) * 60_000,
    )
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000)
    if (startsAt.getTime() <= Date.now() || taken.includes(startsAt.toISOString())) continue
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    slots.push({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), time })
  }
  return {
    status: 200,
    body: {
      date,
      timeZone: 'America/Mexico_City',
      durationMinutes: service.durationMinutes,
      slots,
    },
  }
}

// The accounts, by email. Patients who sign up and staff accounts the administrator creates in
// the tests are added here, in memory only. An account turned off can't sign in
const account = (user, password, createdAt = new Date().toISOString()) => ({
  user,
  password,
  active: true,
  createdAt,
  updatedAt: createdAt,
})

const accounts = new Map([
  [adminUser.email, account(adminUser, PASSWORD, '2026-11-01T16:00:00.000Z')],
  [employee.email, account(employee, PASSWORD, '2026-11-02T16:00:00.000Z')],
  [doctorUser.email, account(doctorUser, PASSWORD, '2026-11-03T16:00:00.000Z')],
  [patient.email, account(patient, PASSWORD, '2026-11-04T16:00:00.000Z')],
  [moralesUser.email, account(moralesUser, PASSWORD, '2026-11-03T16:00:00.000Z')],
  [ruizUser.email, account(ruizUser, PASSWORD, '2026-11-03T16:00:00.000Z')],
])

// Each patient's profile, by the id of their account, as GET /patients/me answers it
const profile = (user, data) => ({
  id: randomUUID(),
  firstName: data.firstName,
  lastName: data.lastName,
  birthDate: data.birthDate,
  phone: `+52${String(data.phone).replace(/\D/g, '').slice(-10)}`,
  contactEmail: data.contactEmail ?? null,
  email: user.email,
  emailRemindersOptIn: data.emailRemindersOptIn ?? false,
  whatsappOptIn: data.whatsappOptIn ?? false,
  updatedAt: new Date().toISOString(),
})
const profiles = new Map([
  [
    patient.id,
    profile(patient, {
      firstName: 'Luz',
      lastName: 'Méndez',
      birthDate: '1990-05-21',
      phone: '5512345678',
      emailRemindersOptIn: true,
    }),
  ],
  // Patients the front desk registered, without an account: by the id of their profile
  ...[
    { firstName: 'Ramón', lastName: 'Ortega Salas', birthDate: '1958-03-14', phone: '5587654321' },
    { firstName: 'Elena', lastName: 'Quiroga', birthDate: '2015-09-02', phone: '5544332211' },
  ].map((data) => {
    const walkIn = profile({ email: null }, data)
    return [walkIn.id, walkIn]
  }),
])

// Who an appointment is for, as the API sends it with each one
const patientSummary = ({ id, firstName, lastName, phone }) => ({ id, firstName, lastName, phone })

// Ramón Ortega Salas, registered by the front desk, had a consultation with Ana Garay a month ago
// and has another in 5 days. Ana Garay sees no one in the booking tests
const walkIn = [...profiles.values()].find(({ lastName }) => lastName === 'Ortega Salas')
for (const [days, status] of [
  [-30, 'completed'],
  [5, 'scheduled'],
]) {
  const [doctor] = doctors
  const [service] = doctor.services
  const startsAt = new Date(
    Date.parse(`${clinicToday()}T00:00:00.000Z`) +
      days * 86_400_000 +
      (10 + CLINIC_OFFSET_HOURS) * 3_600_000,
  )
  const appointment = {
    id: randomUUID(),
    status,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(startsAt.getTime() + service.durationMinutes * 60_000).toISOString(),
    notes: null,
    service,
    doctor: {
      id: doctor.id,
      firstName: doctor.firstName,
      lastName: doctor.lastName,
      specialty: doctor.specialty,
    },
    patient: patientSummary(walkIn),
  }
  appointments.set(appointment.id, { appointment, userId: null, patientId: walkIn.id })
}

// The administration (medical-api, users.service.ts)
const STAFF_ROLES = ['admin', 'employee']

const adminAccess = (request) => {
  const user = sessionUser(request)
  if (!user) return { denied: { status: 401, body: { error: 'Authentication required' } } }
  if (user.role !== 'admin') {
    return { denied: { status: 403, body: { error: 'Insufficient permissions' } } }
  }
  return { user }
}

// The API's rules for a service (medical-api, services.schema.ts): the first problem, if any
const serviceProblem = (data, { create }) => {
  const { name, description, durationMinutes, active } = data
  if (
    (create || name !== undefined) &&
    !(typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 100)
  ) {
    return 'Name must be between 2 and 100 characters'
  }
  if (
    description !== undefined &&
    description !== null &&
    !(typeof description === 'string' && description.trim().length <= 500)
  ) {
    return 'Description must be at most 500 characters'
  }
  if (
    (create || durationMinutes !== undefined) &&
    !(
      Number.isInteger(durationMinutes) &&
      durationMinutes >= 5 &&
      durationMinutes <= 480 &&
      durationMinutes % 5 === 0
    )
  ) {
    return 'durationMinutes must be a multiple of 5 from 5 to 480'
  }
  if (active !== undefined && typeof active !== 'boolean') return 'active must be true or false'
  return null
}

// The API's rules for a doctor's profile (medical-api, doctors.schema.ts): the first problem
const doctorProblem = (data, { create }) => {
  const text = (value, min, max) =>
    typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
  for (const field of ['firstName', 'lastName']) {
    if ((create || data[field] !== undefined) && !text(data[field], 2, 80)) {
      return `${field} must have 2 to 80 characters`
    }
  }
  if ((create || data.specialty !== undefined) && !text(data.specialty, 2, 100)) {
    return 'specialty must have 2 to 100 characters'
  }
  if (
    (create || data.licenseNumber !== undefined) &&
    !(typeof data.licenseNumber === 'string' && /^\d{7,8}$/.test(data.licenseNumber.trim()))
  ) {
    return 'licenseNumber must have 7 or 8 digits'
  }
  return null
}

// The account of a doctor's profile
const accountOfDoctor = (doctorId) => {
  const [userId] = [...doctorOfAccount].find(([, id]) => id === doctorId) ?? []
  return [...accounts.values()].find(({ user }) => user.id === userId)
}
// What visitors see: no account data, and only the services the clinic still offers
const publicDoctor = ({
  id,
  firstName,
  lastName,
  specialty,
  licenseNumber,
  services: offered,
}) => ({
  id,
  firstName,
  lastName,
  specialty,
  licenseNumber,
  services: offered.filter(({ id: serviceId }) =>
    services.some((service) => service.id === serviceId && service.active),
  ),
})
// What the staff see: the account too, and every service with its status
const staffDoctor = ({ services: offered, ...doctor }) => {
  const owner = accountOfDoctor(doctor.id)
  return {
    ...doctor,
    userId: owner.user.id,
    email: owner.user.email,
    active: owner.active,
    services: offered.map(({ id }) => services.find((service) => service.id === id)),
  }
}

// An account as the administrator sees it: never its password
const adminView = ({ user, active, createdAt, updatedAt }) => ({
  ...user,
  active,
  createdAt,
  updatedAt,
})

// A token shaped like the API's, valid for an hour. The signature is fake: nothing checks it
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
const fakeToken = (user) =>
  `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.fake`

const readJson = async (request) => {
  let text = ''
  for await (const chunk of request) text += chunk
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

// The account of the session cookie, if any
const sessionUser = (request) => {
  const cookie = (request.headers.cookie ?? '')
    .split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${SESSION_COOKIE}=`))
  if (!cookie) return null
  try {
    const { sub } = decode(cookie.slice(SESSION_COOKIE.length + 1).split('.')[1])
    const found = [...accounts.values()].find(({ user }) => user.id === sub)
    return found?.active ? found.user : null
  } catch {
    return null
  }
}

const routes = {
  'GET /health': () => ({
    status: 200,
    body: {
      status: 'ok',
      database: 'up',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  }),

  'POST /auth/register': async (request) => {
    const data = await readJson(request)
    const { email, password } = data
    if (accounts.has(email)) return { status: 409, body: { error: 'Email is already registered' } }

    const user = { id: randomUUID(), email, role: 'patient' }
    accounts.set(email, account(user, password))
    profiles.set(user.id, profile(user, data))
    return { status: 201, body: { patient: profiles.get(user.id) } }
  },

  'POST /auth/login': async (request) => {
    const { email, password } = await readJson(request)
    const account = accounts.get(email)
    if (!account || account.password !== password) {
      return { status: 401, body: { error: 'Invalid email or password' } }
    }
    if (!account.active) return { status: 403, body: { error: 'Account is disabled' } }
    return {
      status: 200,
      body: { user: account.user },
      headers: {
        'Set-Cookie': `${SESSION_COOKIE}=${fakeToken(account.user)}; Max-Age=3600; Path=/; HttpOnly; SameSite=Strict`,
      },
    }
  },

  'POST /auth/logout': () => ({
    status: 204,
    headers: { 'Set-Cookie': `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict` },
  }),

  // Public: anyone can see the services and doctors, as in the real API
  // The administrator also sees the ones the clinic no longer offers (?includeInactive=true)
  'GET /services': (request) => {
    const withInactive =
      new URL(request.url, 'http://localhost').searchParams.get('includeInactive') === 'true' &&
      sessionUser(request)?.role === 'admin'
    const listed = services
      .filter(({ active }) => withInactive || active)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    return { status: 200, body: { services: listed } }
  },

  // A new service, for the administrator only, with the API's rules
  'POST /services': async (request) => {
    const { denied } = adminAccess(request)
    if (denied) return denied
    const data = await readJson(request)
    const problem = serviceProblem(data, { create: true })
    if (problem) return { status: 400, body: { error: problem } }
    const name = data.name.trim()
    if (services.some((other) => other.name === name)) {
      return { status: 409, body: { error: 'A record with that value already exists' } }
    }
    const now = new Date().toISOString()
    const created = {
      id: randomUUID(),
      name,
      description: data.description?.trim() || null,
      durationMinutes: data.durationMinutes,
      active: true,
      createdAt: now,
      updatedAt: now,
    }
    services.push(created)
    return { status: 201, body: { service: created } }
  },

  // Visitors and patients get the public profile of the doctors whose account is active; the
  // staff (doctors included) the whole record, and the administrator also the inactive ones
  // (?includeInactive=true), as in the real API
  'GET /doctors': (request) => {
    const user = sessionUser(request)
    const staff = user && user.role !== 'patient'
    const withInactive =
      new URL(request.url, 'http://localhost').searchParams.get('includeInactive') === 'true' &&
      user?.role === 'admin'
    const listed = doctors
      .filter((doctor) => withInactive || accountOfDoctor(doctor.id)?.active)
      .sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'es'),
      )
      .map((doctor) => (staff ? staffDoctor(doctor) : publicDoctor(doctor)))
    return { status: 200, body: { doctors: listed } }
  },

  // A doctor's account and profile at once, for the administrator only, with the API's rules
  'POST /doctors': async (request) => {
    const { denied } = adminAccess(request)
    if (denied) return denied
    const data = await readJson(request)
    const email = String(data.email ?? '')
      .trim()
      .toLowerCase()
    const problem =
      (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && 'Email must be valid') ||
      (!(String(data.password ?? '').length >= 8 && String(data.password).length <= 72) &&
        'Password must have 8 to 72 characters') ||
      doctorProblem(data, { create: true })
    if (problem) return { status: 400, body: { error: problem } }
    if (accounts.has(email)) return { status: 409, body: { error: 'Email is already registered' } }
    if (doctors.some(({ licenseNumber }) => licenseNumber === data.licenseNumber.trim())) {
      return { status: 409, body: { error: 'License number is already registered' } }
    }
    const created = account({ id: randomUUID(), email, role: 'doctor' }, data.password)
    accounts.set(email, created)
    const now = created.createdAt
    const profile = {
      id: randomUUID(),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      specialty: data.specialty.trim(),
      licenseNumber: data.licenseNumber.trim(),
      createdAt: now,
      updatedAt: now,
      services: [],
    }
    doctors.push(profile)
    doctorOfAccount.set(created.user.id, profile.id)
    schedules.set(profile.id, [])
    return { status: 201, body: { doctor: staffDoctor(profile) } }
  },

  // Only the signed-in patient's own profile
  'GET /patients/me': (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    if (user.role !== 'patient') return { status: 403, body: { error: 'Forbidden' } }
    return { status: 200, body: { patient: profiles.get(user.id) } }
  },

  // The front desk looks patients up by name or phone, as the real API does: every word in the
  // first name or the last name (ignoring case), or at least 4 digits of the phone. Sorted by
  // last name
  'GET /patients': (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    if (!['employee', 'admin'].includes(user.role)) {
      return { status: 403, body: { error: 'Forbidden' } }
    }
    const query = new URL(request.url, 'http://localhost').searchParams
    const search = query.get('search')?.trim() ?? ''
    if (search.length === 1) {
      return { status: 400, body: { error: 'search must be at least 2 characters' } }
    }
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const words = search.toLowerCase().split(/\s+/).filter(Boolean)
    const digits = search.replace(/\D/g, '')
    const found = [...profiles.values()]
      .filter(
        ({ firstName, lastName, phone }) =>
          words.every((word) =>
            [firstName, lastName].some((name) => name.toLowerCase().includes(word)),
          ) ||
          (digits.length >= 4 && phone.includes(digits)),
      )
      .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`))
      .map((match) => ({ ...match, hasAccount: match.email !== null }))
    return {
      status: 200,
      body: {
        patients: found.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: found.length,
      },
    }
  },

  // The front desk registers a patient without an account. Only the main rules of the real API
  'POST /patients': async (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    if (!['employee', 'admin'].includes(user.role)) {
      return { status: 403, body: { error: 'Forbidden' } }
    }
    const data = await readJson(request)
    const valid =
      [data.firstName, data.lastName].every((name) => String(name ?? '').trim().length >= 2) &&
      /^\d{4}-\d{2}-\d{2}$/.test(data.birthDate ?? '') &&
      /^(\+?52)?\d{10}$/.test(String(data.phone ?? '').replace(/[\s()-]/g, ''))
    if (!valid) return { status: 400, body: { error: 'Validation failed' } }
    const walkIn = profile({ email: null }, data)
    profiles.set(walkIn.id, walkIn)
    return { status: 201, body: { patient: { ...walkIn, hasAccount: false } } }
  },

  // Who opened the record: a few accesses for the fictitious account, none for the patients
  // the tests sign up. The latest first, paginated as in the real API
  'GET /patients/me/access-log': (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    if (user.role !== 'patient') return { status: 403, body: { error: 'Forbidden' } }
    const query = new URL(request.url, 'http://localhost').searchParams
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const entries = user.id === patient.id ? accessLog : []
    return {
      status: 200,
      body: {
        entries: entries.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: entries.length,
      },
    }
  },

  'GET /availability': (request) => {
    if (!sessionUser(request)) return { status: 401, body: { error: 'Authentication required' } }
    const query = new URL(request.url, 'http://localhost').searchParams
    return freeSlots(query.get('doctorId'), query.get('serviceId'), query.get('date'))
  },

  // Patients book for themselves, only one of the free times
  'POST /appointments': async (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    const { doctorId, serviceId, startsAt, notes, patientId } = await readJson(request)
    // Patients book for themselves; the front desk, for the patient it names. The profiles of
    // patients with an account are kept by the id of the account, the others by their own id
    const [ownerId, owner] = ['employee', 'admin'].includes(user.role)
      ? ([...profiles.entries()].find(([, candidate]) => candidate.id === patientId) ?? [])
      : [user.id, profiles.get(user.id)]
    if (!owner) return { status: 404, body: { error: 'Patient not found' } }
    const date = new Date(Date.parse(startsAt) - CLINIC_OFFSET_HOURS * 3_600_000)
      .toISOString()
      .slice(0, 10)
    const free = freeSlots(doctorId, serviceId, date)
    if (free.status !== 200) return free
    const slot = free.body.slots.find((candidate) => candidate.startsAt === startsAt)
    if (!slot) return { status: 409, body: { error: 'The requested time is not available' } }

    const doctor = doctors.find(({ id }) => id === doctorId)
    const service = doctor.services.find(({ id }) => id === serviceId)
    const appointment = {
      id: randomUUID(),
      status: 'scheduled',
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      notes: notes ?? null,
      service,
      doctor: {
        id: doctor.id,
        firstName: doctor.firstName,
        lastName: doctor.lastName,
        specialty: doctor.specialty,
      },
      patient: patientSummary(owner),
    }
    appointments.set(appointment.id, {
      appointment,
      // The account that can see it, if the patient has one
      userId: owner.email === null ? null : ownerId,
      patientId: owner.id,
    })
    return { status: 201, body: { appointment } }
  },

  // Filtered and paginated as in the real API
  'GET /appointments': (request) => {
    const user = sessionUser(request)
    if (!user) return { status: 401, body: { error: 'Authentication required' } }
    const query = new URL(request.url, 'http://localhost').searchParams
    const from = query.get('from')
    const to = query.get('to')
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const direction = query.get('order') === 'desc' ? -1 : 1
    // The staff see anyone's; doctors and patients, their own. The staff and doctors can ask for
    // one patient's with ?patientId=; a patient only has their own
    const staff = ['employee', 'admin'].includes(user.role)
    const patientId = user.role === 'patient' ? null : query.get('patientId')
    const doctorId = query.get('doctorId')
    const mine = [...appointments.values()]
      .filter((booked) => staff || owns(user, booked))
      .filter((booked) => !patientId || booked.patientId === patientId)
      .map(({ appointment }) => appointment)
      .filter(({ doctor }) => !doctorId || doctor.id === doctorId)
      .filter(({ startsAt }) => (!from || startsAt >= from) && (!to || startsAt < to))
      .sort((a, b) => direction * a.startsAt.localeCompare(b.startsAt))
    return {
      status: 200,
      body: {
        appointments: mine.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: mine.length,
      },
    }
  },

  // The accounts, for the administrator only: all of them or those of one role, the newest first
  'GET /users': (request) => {
    const { denied } = adminAccess(request)
    if (denied) return denied
    const role = new URL(request.url, 'http://localhost').searchParams.get('role')
    const users = [...accounts.values()]
      .filter(({ user }) => !role || user.role === role)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(adminView)
    return { status: 200, body: { users } }
  },

  // Who opened or changed which record, the newest first, for the administrator only: by
  // patient, person, action, resource and time, page by page, as in the real API
  'GET /audit-logs': (request) => {
    const { denied } = adminAccess(request)
    if (denied) return denied
    const query = new URL(request.url, 'http://localhost').searchParams
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const [patientId, actorId, action, resource, from, to] = [
      'patientId',
      'actorId',
      'action',
      'resource',
      'from',
      'to',
    ].map((name) => query.get(name) ?? undefined)
    const problem =
      !Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize)
        ? 'Invalid page'
        : pageSize < 1 || pageSize > 100
          ? 'pageSize must be between 1 and 100'
          : [patientId, actorId].some((id) => id !== undefined && !UUID.test(id))
            ? 'Invalid id'
            : action !== undefined && !AUDIT_ACTIONS.includes(action)
              ? 'Invalid action'
              : resource !== undefined && !AUDIT_RESOURCES.includes(resource)
                ? 'Invalid resource'
                : [from, to].some((time) => time !== undefined && !ISO_WITH_OFFSET.test(time))
                  ? 'Use an ISO 8601 date with time zone'
                  : from && to && Date.parse(from) >= Date.parse(to)
                    ? 'from must be before to'
                    : null
    if (problem) return { status: 400, body: { error: problem } }
    const found = auditLog.filter(
      (entry) =>
        (!patientId || entry.patientId === patientId) &&
        (!actorId || entry.actor.id === actorId) &&
        (!action || entry.action === action) &&
        (!resource || entry.resource === resource) &&
        (!from || Date.parse(entry.createdAt) >= Date.parse(from)) &&
        (!to || Date.parse(entry.createdAt) < Date.parse(to)),
    )
    return {
      status: 200,
      body: {
        entries: found.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: found.length,
      },
    }
  },

  // A front desk or administration account; doctors come with their profile, patients sign up
  'POST /users': async (request) => {
    const { denied } = adminAccess(request)
    if (denied) return denied
    const { email = '', password = '', role } = await readJson(request)
    const normalized = String(email).trim().toLowerCase()
    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized) ||
      String(password).length < 8 ||
      String(password).length > 72 ||
      !STAFF_ROLES.includes(role)
    ) {
      return { status: 400, body: { error: 'Validation failed' } }
    }
    if (accounts.has(normalized)) {
      return { status: 409, body: { error: 'Email is already registered' } }
    }
    const created = account({ id: randomUUID(), email: normalized, role }, password)
    accounts.set(normalized, created)
    return { status: 201, body: { user: adminView(created) } }
  },

  'GET /auth/me': (request) => {
    const user = sessionUser(request)
    return user
      ? { status: 200, body: { user } }
      : { status: 401, body: { error: 'Authentication required' } }
  },

  // Chat with the front desk, only for patients and the front desk. A patient has one
  // conversation, created with their first message (until then it is null)
  'GET /conversations/me': (request) => {
    const { denied, user } = chatAccess(request, ['patient'])
    if (denied) return denied
    const conversation = conversationOfPatient(profiles.get(user.id).id)
    return {
      status: 200,
      body: { conversation: conversation ? conversationResponse(conversation, 'patient') : null },
    }
  },

  'POST /conversations/me/messages': async (request) => {
    const { denied, user } = chatAccess(request, ['patient'])
    if (denied) return denied
    const body = messageBody(await readJson(request))
    if (!body) return invalidMessage
    const patientId = profiles.get(user.id).id
    const conversation = conversationOfPatient(patientId) ?? newConversation(patientId)
    return { status: 201, body: sendMessage(conversation, user, body) }
  },

  // The front desk inbox: the most recent conversations first, those without messages last
  'GET /conversations': (request) => {
    const { denied } = chatAccess(request, ['employee'])
    if (denied) return denied
    const query = new URL(request.url, 'http://localhost').searchParams
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const status = query.get('status')
    const found = [...conversations.values()]
      .filter((conversation) => !status || conversation.status === status)
      .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
    return {
      status: 200,
      body: {
        conversations: found
          .slice((page - 1) * pageSize, page * pageSize)
          .map((conversation) => conversationResponse(conversation, 'clinic')),
        page,
        pageSize,
        total: found.length,
      },
    }
  },
}

// A doctor's appointments are the ones with them; a patient's, the ones of their account
const owns = (user, booked) =>
  user.role === 'doctor'
    ? booked.appointment.doctor.id === doctorOfAccount.get(user.id)
    : booked.userId === user.id

// An appointment that can still change, or the answer the API would give
const changeable = (request, id) => {
  const user = sessionUser(request)
  if (!user) return { error: { status: 401, body: { error: 'Authentication required' } } }
  const booked = appointments.get(id)
  // The staff change anyone's appointment; doctors and patients, only their own
  const staff = ['employee', 'admin'].includes(user.role)
  if (!booked || (!staff && !owns(user, booked))) {
    return { error: { status: 404, body: { error: 'Appointment not found' } } }
  }
  const { appointment } = booked
  if (!['scheduled', 'confirmed'].includes(appointment.status)) {
    return {
      error: {
        status: 409,
        body: { error: 'Only scheduled or confirmed appointments can change' },
      },
    }
  }
  return { appointment }
}

// The weekly schedule of each doctor: Monday to Friday, 9:00 to 13:00. In memory only, and the
// free times don't read it: they keep the same hours, so the other tests don't depend on it
const schedules = new Map(
  doctors.map(({ id }) => [
    id,
    [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, start: '09:00', end: '13:00' })),
  ]),
)
const withIds = (doctorId, blocks) =>
  blocks.map((block, index) => ({ id: `${doctorId}-block-${index + 1}`, ...block }))

// The rules of the real API: HH:mm in steps of 5 minutes, the end after the start, no overlap
// within a day and at most 50 blocks
const validSchedule = (blocks) => {
  const time = /^([01]\d|2[0-3]):[0-5][05]$/
  if (!Array.isArray(blocks) || blocks.length > 50) return false
  const valid = blocks.every(
    ({ dayOfWeek, start, end }) =>
      Number.isInteger(dayOfWeek) &&
      dayOfWeek >= 1 &&
      dayOfWeek <= 7 &&
      time.test(start) &&
      time.test(end) &&
      end > start,
  )
  if (!valid) return false
  const sorted = [...blocks].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start),
  )
  return sorted.every(
    (block, i) =>
      i === 0 || sorted[i - 1].dayOfWeek !== block.dayOfWeek || sorted[i - 1].end <= block.start,
  )
}

// The time off of each doctor, by id. In memory only, and the free times don't read it either
const timeOff = new Map()

// Who may see a doctor's time off (the admin, the front desk and the doctor themselves) and who
// may change it (the admin and the doctor themselves), as in the real API
const managesDoctor = (user, doctorId) =>
  user.role === 'admin' || doctorOfAccount.get(user.id) === doctorId
const timeOffAccess = (request, doctorId, change) => {
  const user = sessionUser(request)
  if (!user) return { status: 401, body: { error: 'Authentication required' } }
  if (!doctors.some(({ id }) => id === doctorId)) {
    return { status: 404, body: { error: 'Doctor not found' } }
  }
  const allowed = managesDoctor(user, doctorId) || (!change && user.role === 'employee')
  return allowed ? null : { status: 403, body: { error: 'Forbidden' } }
}

// The medical history of each patient, by the id of their profile. In memory only. Luz Méndez's
// was recorded by Ana Garay
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const HISTORY_TEXT_FIELDS = [
  'allergies',
  'chronicConditions',
  'currentMedications',
  'surgicalHistory',
  'familyHistory',
]
const doctorName = (userId) => {
  const doctor = doctors.find(({ id }) => id === doctorOfAccount.get(userId))
  return doctor ? `${doctor.firstName} ${doctor.lastName}` : null
}

// The audit log, the newest first, as the administrator reads it (GET /audit-logs): three
// earlier accesses to the fictitious patient's record, then every access to a record that the
// tests make, recorded as the real API does. Metadata only, never clinical content
const auditEntry = (
  user,
  { action, resource, patientId, resourceId = null, details = null },
  createdAt = new Date().toISOString(),
) => ({
  id: randomUUID(),
  actorRole: user.role,
  action,
  resource,
  resourceId,
  patientId,
  ip: '127.0.0.1',
  userAgent: 'Mozilla/5.0',
  details,
  createdAt,
  actor: { id: user.id, email: user.email, role: user.role, name: doctorName(user.id) },
})
const FIRST_NOTE = '0190a7b2-6666-7000-8000-000000000001'
const auditLog = [
  auditEntry(
    doctorUser,
    {
      action: 'create',
      resource: 'clinical_note',
      patientId: profiles.get(patient.id).id,
      resourceId: FIRST_NOTE,
    },
    '2026-11-20T16:20:00.000Z',
  ),
  auditEntry(
    doctorUser,
    { action: 'read', resource: 'medical_history', patientId: profiles.get(patient.id).id },
    '2026-11-20T16:05:00.000Z',
  ),
  auditEntry(
    employee,
    {
      action: 'denied',
      resource: 'clinical_note',
      patientId: profiles.get(patient.id).id,
      resourceId: FIRST_NOTE,
      details: { reason: 'not_treating_doctor' },
    },
    '2026-11-19T21:30:00.000Z',
  ),
]
const audit = (user, entry) => auditLog.unshift(auditEntry(user, entry))
const AUDIT_ACTIONS = ['read', 'create', 'update', 'denied']
const AUDIT_RESOURCES = ['medical_history', 'clinical_note', 'attachment']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

const historyOf = (patientId, fields, user, updatedAt) => ({
  id: `history-of-${patientId}`,
  patientId,
  ...fields,
  createdAt: updatedAt,
  updatedAt,
  updatedBy: { userId: user.id, name: doctorName(user.id) },
})
const luz = profiles.get(patient.id)
const medicalHistories = new Map([
  [
    luz.id,
    historyOf(
      luz.id,
      {
        bloodType: 'O+',
        allergies: 'Polen',
        chronicConditions: null,
        currentMedications: 'Loratadina en primavera',
        surgicalHistory: null,
        familyHistory: 'Diabetes tipo 2 (madre)',
      },
      doctorUser,
      '2026-11-20T16:20:00.000Z',
    ),
  ],
])

// Who may open a medical record, as in the real API: the patient themselves, or a doctor with an
// appointment with them that is not cancelled. Anyone else gets a 404, as if there were no patient
const recordAccess = (request, patientId) => {
  const user = sessionUser(request)
  if (!user) return { denied: { status: 401, body: { error: 'Authentication required' } } }
  if (user.role === 'patient' && profiles.get(user.id)?.id === patientId) {
    return { user, kind: 'patient' }
  }
  const doctorId = doctorOfAccount.get(user.id)
  const treats = [...appointments.values()].some(
    ({ appointment, patientId: bookedFor }) =>
      bookedFor === patientId &&
      appointment.doctor.id === doctorId &&
      appointment.status !== 'cancelled',
  )
  if (user.role === 'doctor' && treats) return { user, kind: 'doctor' }
  return { denied: { status: 404, body: { error: 'Patient not found' } } }
}

// The clinical notes, originals and corrections, by id. In memory only
const clinicalNotes = new Map()
// The appointments a note can be for: not cancelled nor missed
const NOTE_STATUSES = ['scheduled', 'confirmed', 'completed']

// A note as the API answers it: who wrote it, and its corrections, the oldest first
const noteFields = ({ doctorId, ...note }) => {
  const doctor = doctors.find(({ id }) => id === doctorId)
  return {
    ...note,
    doctor: {
      id: doctor.id,
      name: `${doctor.firstName} ${doctor.lastName}`,
      specialty: doctor.specialty,
    },
  }
}
const noteResponse = (note) => ({
  ...noteFields(note),
  amendments: [...clinicalNotes.values()]
    .filter(({ amendsNoteId }) => amendsNoteId === note.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(noteFields),
})

// The four parts of a note, trimmed, as the real API checks them: subjective, assessment and
// plan are required; the objective findings are optional (null when empty). null if invalid
const soapFrom = ({ subjective, objective, assessment, plan }) => {
  const text = (value) => (typeof value === 'string' ? value.trim() : null)
  const soap = {
    subjective: text(subjective),
    objective: text(objective ?? '') || null,
    assessment: text(assessment),
    plan: text(plan),
  }
  const valid =
    [soap.subjective, soap.assessment, soap.plan].every((value) => value && value.length <= 5000) &&
    (soap.objective?.length ?? 0) <= 5000
  return valid ? soap : null
}

// The files of the medical records, by id, and their content apart. In memory only
const attachments = new Map()
const attachmentFiles = new Map()
const ATTACHMENT_CATEGORIES = ['lab_result', 'imaging', 'prescription', 'referral', 'other']
const MAX_FILE_SIZE = 10 * 1024 * 1024

// The type of a file by its first bytes, as the real API checks it: PDF, JPEG, PNG or WebP
const fileType = (data) => {
  const starts = (bytes, offset = 0) => bytes.every((byte, i) => data[offset + i] === byte)
  if (starts([0x25, 0x50, 0x44, 0x46])) return 'application/pdf'
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts([0x89, 0x50, 0x4e, 0x47])) return 'image/png'
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  return null
}

// A multipart/form-data body, read with the FormData parser of fetch. null if it isn't one
const readForm = async (request) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  try {
    return await new Response(Buffer.concat(chunks), {
      headers: { 'Content-Type': request.headers['content-type'] ?? '' },
    }).formData()
  } catch {
    return null
  }
}

// Who may reach the files: like the rest of the record, and also the front desk, which uploads
// files but never opens them
const fileAccess = (request, patientId) => {
  const user = sessionUser(request)
  const patientExists = [...profiles.values()].some(({ id }) => id === patientId)
  if (user?.role === 'employee' && patientExists) return { user, kind: 'employee' }
  return recordAccess(request, patientId)
}

// The Content-Disposition of a download, as Express's res.attachment() writes it: the name
// always as filename="…" (non-ASCII characters as ?), and also as filename*= in UTF-8 when it
// has any. Some browsers, like WebKit, only read the first one
const downloadDisposition = (name) => {
  const ascii = name.replace(/[^\x20-\x7e]/g, '?').replace(/["\\]/g, '\\$&')
  const utf8 = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return ascii === name
    ? `attachment; filename="${ascii}"`
    : `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`
}

const attachmentResponse = (attachment) => ({
  ...attachment,
  status: attachment.voidedAt ? 'voided' : attachment.reviewedAt ? 'reviewed' : 'pending_review',
})

const onlyTheDoctor = {
  status: 403,
  body: { error: 'Only the treating doctor can change the medical record' },
}

const conversations = new Map()
const chatMessages = []
const MAX_MESSAGE_LENGTH = 2000

// Only patients and the front desk chat; the doctors don't
const chatAccess = (request, roles = ['patient', 'employee']) => {
  const user = sessionUser(request)
  if (!user) return { denied: { status: 401, body: { error: 'Authentication required' } } }
  if (!roles.includes(user.role)) {
    return { denied: { status: 403, body: { error: 'Insufficient permissions' } } }
  }
  return { user }
}

const conversationOfPatient = (patientId) =>
  [...conversations.values()].find((conversation) => conversation.patientId === patientId)

// The front desk sees every conversation; a patient only their own. Anyone else's is a 404,
// as in the real API, so it doesn't reveal that it exists
const conversationAccess = (request, id) => {
  const { denied, user } = chatAccess(request)
  if (denied) return { denied }
  const conversation = conversations.get(id)
  if (conversation && user.role === 'employee') return { user, conversation, side: 'clinic' }
  if (conversation && conversation.patientId === profiles.get(user.id)?.id) {
    return { user, conversation, side: 'patient' }
  }
  return { denied: { status: 404, body: { error: 'Conversation not found' } } }
}

const newConversation = (patientId) => {
  const now = new Date().toISOString()
  const conversation = {
    id: randomUUID(),
    patientId,
    status: 'open',
    lastMessageAt: null,
    patientLastReadAt: null,
    clinicLastReadAt: null,
    createdAt: now,
    updatedAt: now,
  }
  conversations.set(conversation.id, conversation)
  return conversation
}

// Each side counts the other side's messages after the last time it read
const unreadCount = (conversation, side) => {
  const readAt = side === 'patient' ? conversation.patientLastReadAt : conversation.clinicLastReadAt
  return chatMessages.filter(
    (message) =>
      message.conversationId === conversation.id &&
      (message.senderRole === 'patient') === (side === 'clinic') &&
      (!readAt || message.createdAt > readAt),
  ).length
}

const conversationResponse = ({ patientId, ...conversation }, side) => {
  const { id, firstName, lastName } = [...profiles.values()].find(
    (profile) => profile.id === patientId,
  )
  return {
    ...conversation,
    patient: { id, firstName, lastName },
    unreadCount: unreadCount({ ...conversation, patientId }, side),
  }
}

const messageBody = ({ body }) => {
  const trimmed = typeof body === 'string' ? body.trim() : ''
  return trimmed.length > 0 && trimmed.length <= MAX_MESSAGE_LENGTH ? trimmed : null
}

const invalidMessage = {
  status: 400,
  body: { error: `body must be between 1 and ${MAX_MESSAGE_LENGTH} characters` },
}

// Writing also means having read everything before; a patient's message reopens a closed
// conversation
const sendMessage = (conversation, user, body) => {
  const createdAt = new Date().toISOString()
  const message = {
    id: randomUUID(),
    conversationId: conversation.id,
    senderId: user.id,
    senderRole: user.role,
    body,
    createdAt,
  }
  chatMessages.push(message)
  Object.assign(
    conversation,
    { lastMessageAt: createdAt, updatedAt: createdAt },
    user.role === 'patient'
      ? { patientLastReadAt: createdAt, status: 'open' }
      : { clinicLastReadAt: createdAt },
  )
  broadcast('message:new', conversation, { message })
  const side = user.role === 'patient' ? 'patient' : 'clinic'
  return { message, conversation: conversationResponse(conversation, side) }
}

// Live, as the API does (medical-api, realtime/chat-broadcast.ts): every front desk socket, and
// the patient's own sockets, each side with its own unread count
const STAFF_ROOM = 'staff'
const userRoom = (userId) => `user:${userId}`
const broadcast = (event, conversation, extra = {}) => {
  io.to(STAFF_ROOM).emit(event, {
    ...extra,
    conversation: conversationResponse(conversation, 'clinic'),
  })
  const [patientUserId] =
    [...profiles.entries()].find(([, { id }]) => id === conversation.patientId) ?? []
  if (patientUserId) {
    io.to(userRoom(patientUserId)).emit(event, {
      ...extra,
      conversation: conversationResponse(conversation, 'patient'),
    })
  }
}

// Routes with an id in the path: the handler gets it after the request
const routesWithId = [
  {
    method: 'PATCH',
    path: /^\/doctors\/([^/]+)$/,
    // Another name, specialty or license number. The account is turned off or on from /users
    handler: async (request, id) => {
      const { denied } = adminAccess(request)
      if (denied) return denied
      const found = doctors.find((doctor) => doctor.id === id)
      if (!found) return { status: 404, body: { error: 'Doctor not found' } }
      const data = await readJson(request)
      const problem = doctorProblem(data, { create: false })
      if (problem) return { status: 400, body: { error: problem } }
      const licenseNumber = data.licenseNumber?.trim()
      if (
        licenseNumber &&
        doctors.some((other) => other.id !== id && other.licenseNumber === licenseNumber)
      ) {
        return { status: 409, body: { error: 'A record with that value already exists' } }
      }
      for (const field of ['firstName', 'lastName', 'specialty', 'licenseNumber']) {
        if (data[field] !== undefined) found[field] = data[field].trim()
      }
      found.updatedAt = new Date().toISOString()
      return { status: 200, body: { doctor: staffDoctor(found) } }
    },
  },
  {
    method: 'PUT',
    path: /^\/doctors\/([^/]+)\/services$/,
    // The services a doctor offers, all at once: only services the clinic offers
    handler: async (request, id) => {
      const { denied } = adminAccess(request)
      if (denied) return denied
      const found = doctors.find((doctor) => doctor.id === id)
      if (!found) return { status: 404, body: { error: 'Doctor not found' } }
      const { serviceIds } = await readJson(request)
      if (!Array.isArray(serviceIds) || serviceIds.length > 50) {
        return { status: 400, body: { error: 'serviceIds must be an array' } }
      }
      const chosen = [...new Set(serviceIds)].map((serviceId) =>
        services.find((service) => service.id === serviceId && service.active),
      )
      if (chosen.some((service) => !service)) {
        return { status: 400, body: { error: 'Some services do not exist or are inactive' } }
      }
      found.services = chosen.map(serviceOfDoctor)
      found.updatedAt = new Date().toISOString()
      return { status: 200, body: { doctor: staffDoctor(found) } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/services\/([^/]+)$/,
    // Another name, description or duration, or the service offered or not anymore. Doctors and
    // appointments keep it
    handler: async (request, id) => {
      const { denied } = adminAccess(request)
      if (denied) return denied
      const found = services.find((service) => service.id === id)
      if (!found) return { status: 404, body: { error: 'Service not found' } }
      const data = await readJson(request)
      const problem = serviceProblem(data, { create: false })
      if (problem) return { status: 400, body: { error: problem } }
      const name = data.name?.trim()
      if (name && services.some((other) => other.id !== id && other.name === name)) {
        return { status: 409, body: { error: 'A record with that value already exists' } }
      }
      Object.assign(found, {
        ...(name && { name }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
        ...(data.durationMinutes !== undefined && { durationMinutes: data.durationMinutes }),
        ...(data.active !== undefined && { active: data.active }),
        updatedAt: new Date().toISOString(),
      })
      return { status: 200, body: { service: found } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/users\/([^/]+)$/,
    // Another role for a staff account, or an account turned off or on. Not one's own account,
    // and not the role of patients and doctors, as in the real API
    handler: async (request, id) => {
      const { denied, user } = adminAccess(request)
      if (denied) return denied
      if (user.id === id) {
        return { status: 403, body: { error: 'You cannot modify your own account' } }
      }
      const found = [...accounts.values()].find((entry) => entry.user.id === id)
      if (!found) return { status: 404, body: { error: 'User not found' } }
      const { role, active } = await readJson(request)
      if (
        role !== undefined &&
        (!STAFF_ROLES.includes(role) || !STAFF_ROLES.includes(found.user.role))
      ) {
        return {
          status: 400,
          body: { error: 'The role of patient and doctor accounts cannot be changed' },
        }
      }
      if (role === undefined && typeof active !== 'boolean') {
        return { status: 400, body: { error: 'Send at least one field: role or active' } }
      }
      if (role !== undefined) found.user.role = role
      if (typeof active === 'boolean') found.active = active
      found.updatedAt = new Date().toISOString()
      return { status: 200, body: { user: adminView(found) } }
    },
  },
  {
    method: 'GET',
    path: /^\/conversations\/([^/]+)$/,
    handler: (request, id) => {
      const { denied, conversation, side } = conversationAccess(request, id)
      if (denied) return denied
      return { status: 200, body: { conversation: conversationResponse(conversation, side) } }
    },
  },
  {
    method: 'GET',
    path: /^\/conversations\/([^/]+)\/messages$/,
    // The latest messages, oldest first; nextCursor is the id to ask for the ones before them
    handler: (request, id) => {
      const { denied } = conversationAccess(request, id)
      if (denied) return denied
      const query = new URL(request.url, 'http://localhost').searchParams
      const limit = Number(query.get('limit') ?? 30)
      const before = query.get('before')
      const all = chatMessages.filter((message) => message.conversationId === id)
      const end = before ? all.findIndex((message) => message.id === before) : all.length
      const upTo = end === -1 ? all.length : end
      const messages = all.slice(Math.max(0, upTo - limit), upTo)
      return {
        status: 200,
        body: { messages, nextCursor: upTo > limit ? messages[0].id : null },
      }
    },
  },
  {
    method: 'POST',
    path: /^\/conversations\/([^/]+)\/messages$/,
    handler: async (request, id) => {
      const { denied, user, conversation } = conversationAccess(request, id)
      if (denied) return denied
      const body = messageBody(await readJson(request))
      if (!body) return invalidMessage
      return { status: 201, body: sendMessage(conversation, user, body) }
    },
  },
  {
    method: 'POST',
    path: /^\/conversations\/([^/]+)\/read$/,
    handler: (request, id) => {
      const { denied, conversation, side } = conversationAccess(request, id)
      if (denied) return denied
      const readAt = conversation.lastMessageAt ?? new Date().toISOString()
      conversation[side === 'patient' ? 'patientLastReadAt' : 'clinicLastReadAt'] = readAt
      broadcast('conversation:updated', conversation)
      return { status: 200, body: { conversation: conversationResponse(conversation, side) } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/conversations\/([^/]+)\/status$/,
    // Only the front desk closes or reopens a conversation
    handler: async (request, id) => {
      const { denied: notStaff } = chatAccess(request, ['employee'])
      if (notStaff) return notStaff
      const { denied, conversation } = conversationAccess(request, id)
      if (denied) return denied
      const { status } = await readJson(request)
      if (!['open', 'closed'].includes(status)) {
        return { status: 400, body: { error: 'status must be open or closed' } }
      }
      conversation.status = status
      conversation.updatedAt = new Date().toISOString()
      broadcast('conversation:updated', conversation)
      return { status: 200, body: { conversation: conversationResponse(conversation, 'clinic') } }
    },
  },
  {
    method: 'GET',
    path: /^\/patients\/([^/]+)\/attachments$/,
    // The newest first. The front desk only sees what it uploaded; the voided files only the
    // doctor, and only when asking for them
    handler: (request, patientId) => {
      const { denied, user, kind } = fileAccess(request, patientId)
      if (denied) return denied
      const query = new URL(request.url, 'http://localhost').searchParams
      const page = Number(query.get('page') ?? 1)
      const pageSize = Number(query.get('pageSize') ?? 20)
      const withVoided = kind === 'doctor' && query.get('includeVoided') === 'true'
      const found = [...attachments.values()]
        .filter(
          (attachment) =>
            attachment.patientId === patientId &&
            (kind !== 'employee' || attachment.uploadedBy.id === user.id) &&
            (withVoided || attachment.voidedAt === null),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      const shown = found.slice((page - 1) * pageSize, page * pageSize)
      audit(user, {
        action: 'read',
        resource: 'attachment',
        patientId,
        details: { attachmentIds: shown.map(({ id }) => id) },
      })
      return {
        status: 200,
        body: {
          attachments: shown.map(attachmentResponse),
          page,
          pageSize,
          total: found.length,
        },
      }
    },
  },
  {
    method: 'POST',
    path: /^\/patients\/([^/]+)\/attachments$/,
    // One file of up to 10 MB whose content is a PDF or an image. A doctor's own needs no review
    handler: async (request, patientId) => {
      const { denied, user, kind } = fileAccess(request, patientId)
      if (denied) return denied
      const form = await readForm(request)
      const file = form?.get('file')
      if (!(file instanceof File) || file.size === 0) {
        return { status: 400, body: { error: 'Send the file in the "file" field' } }
      }
      if (file.size > MAX_FILE_SIZE) {
        return { status: 413, body: { error: 'The file must be at most 10 MB' } }
      }
      const data = Buffer.from(await file.arrayBuffer())
      const mimeType = fileType(data)
      if (!mimeType) {
        return { status: 415, body: { error: 'Only PDF, JPEG, PNG and WebP files are allowed' } }
      }
      const category = form.get('category') ?? 'other'
      const description = String(form.get('description') ?? '').trim()
      if (!ATTACHMENT_CATEGORIES.includes(category) || description.length > 500) {
        return { status: 400, body: { error: 'Invalid data' } }
      }
      const now = new Date().toISOString()
      const attachment = {
        id: randomUUID(),
        patientId,
        clinicalNoteId: null,
        category,
        description: description || null,
        originalName: file.name.split(/[\\/]/).pop().slice(0, 255),
        mimeType,
        sizeBytes: file.size,
        reviewedAt: kind === 'doctor' ? now : null,
        voidedAt: null,
        voidReason: null,
        createdAt: now,
        uploadedBy: { id: user.id, role: user.role, name: doctorName(user.id) },
      }
      attachments.set(attachment.id, attachment)
      attachmentFiles.set(attachment.id, data)
      audit(user, {
        action: 'create',
        resource: 'attachment',
        patientId,
        resourceId: attachment.id,
      })
      return { status: 201, body: { attachment: attachmentResponse(attachment) } }
    },
  },
  {
    method: 'GET',
    path: /^\/patients\/([^/]+\/attachments\/[^/]+)\/download$/,
    // The path has both ids: "patientId/attachments/attachmentId". Always a download, never
    // cached; the front desk can't open clinical files, and only the doctor a voided one
    handler: (request, ids) => {
      const [patientId, , id] = ids.split('/')
      const { denied, user, kind } = fileAccess(request, patientId)
      if (denied) return denied
      const attachment = attachments.get(id)
      if (attachment?.patientId !== patientId) {
        return { status: 404, body: { error: 'Attachment not found' } }
      }
      const entry = { resource: 'attachment', patientId, resourceId: id }
      if (kind === 'employee') {
        audit(user, {
          ...entry,
          action: 'denied',
          details: { reason: 'front_desk_cannot_download' },
        })
        return { status: 403, body: { error: 'Front desk staff cannot open clinical files' } }
      }
      if (attachment.voidedAt && kind !== 'doctor') {
        return { status: 404, body: { error: 'Attachment not found' } }
      }
      audit(user, { ...entry, action: 'read', details: { download: true } })
      return {
        status: 200,
        file: attachmentFiles.get(attachment.id),
        headers: {
          'Content-Type': attachment.mimeType,
          'Content-Length': String(attachment.sizeBytes),
          'Content-Disposition': downloadDisposition(attachment.originalName),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        },
      }
    },
  },
  {
    method: 'POST',
    path: /^\/patients\/([^/]+\/attachments\/[^/]+)\/(review|void)$/,
    // Only the treating doctor reviews a file from the patient or the front desk, or voids a
    // wrong one with its reason. A file already reviewed or voided is a 409
    handler: async (request, ids) => {
      const [patientId, , id] = ids.split('/')
      const action = new URL(request.url, 'http://localhost').pathname.split('/').pop()
      const { denied, user, kind } = fileAccess(request, patientId)
      if (denied) return denied
      if (kind !== 'doctor') return onlyTheDoctor
      const attachment = attachments.get(id)
      if (attachment?.patientId !== patientId) {
        return { status: 404, body: { error: 'Attachment not found' } }
      }
      if (action === 'review') {
        if (attachment.reviewedAt || attachment.voidedAt) {
          return {
            status: 409,
            body: { error: 'The attachment was already reviewed or is voided' },
          }
        }
        attachment.reviewedAt = new Date().toISOString()
      } else {
        const { reason } = await readJson(request)
        const trimmed = typeof reason === 'string' ? reason.trim() : ''
        if (trimmed.length < 3 || trimmed.length > 500) {
          return { status: 400, body: { error: 'Invalid data' } }
        }
        if (attachment.voidedAt) {
          return { status: 409, body: { error: 'The attachment is already voided' } }
        }
        attachment.voidedAt = new Date().toISOString()
        attachment.voidReason = trimmed
      }
      audit(user, {
        action: 'update',
        resource: 'attachment',
        patientId,
        resourceId: id,
        details: action === 'review' ? { reviewed: true } : { voided: true },
      })
      return { status: 200, body: { attachment: attachmentResponse(attachment) } }
    },
  },
  {
    method: 'GET',
    path: /^\/patients\/([^/]+)\/notes$/,
    // Only the treating doctor reads them: the patient gets a 403, anyone else a 404
    handler: (request, patientId) => {
      const { denied, user, kind } = recordAccess(request, patientId)
      if (denied) return denied
      if (kind !== 'doctor') {
        audit(user, {
          action: 'denied',
          resource: 'clinical_note',
          patientId,
          details: { reason: 'not_treating_doctor' },
        })
        return { status: 403, body: { error: 'Only the treating doctor can read clinical notes' } }
      }
      const query = new URL(request.url, 'http://localhost').searchParams
      const page = Number(query.get('page') ?? 1)
      const pageSize = Number(query.get('pageSize') ?? 20)
      const originals = [...clinicalNotes.values()]
        .filter((note) => note.patientId === patientId && note.amendsNoteId === null)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      const shown = originals.slice((page - 1) * pageSize, page * pageSize)
      audit(user, {
        action: 'read',
        resource: 'clinical_note',
        patientId,
        details: { noteIds: shown.map(({ id }) => id) },
      })
      return {
        status: 200,
        body: {
          notes: shown.map(noteResponse),
          page,
          pageSize,
          total: originals.length,
        },
      }
    },
  },
  {
    method: 'POST',
    path: /^\/patients\/([^/]+)\/notes$/,
    // By the treating doctor, for one of their appointments with the patient or for none. An
    // appointment has one note at most (409)
    handler: async (request, patientId) => {
      const { denied, user, kind } = recordAccess(request, patientId)
      if (denied) return denied
      if (kind !== 'doctor') {
        return {
          status: 403,
          body: { error: 'Only the treating doctor can change the medical record' },
        }
      }
      const data = await readJson(request)
      const soap = soapFrom(data)
      if (!soap) return { status: 400, body: { error: 'Invalid data' } }
      const doctorId = doctorOfAccount.get(user.id)
      const appointmentId = data.appointmentId ?? null
      if (appointmentId !== null) {
        const booked = appointments.get(appointmentId)
        const valid =
          booked?.patientId === patientId &&
          booked.appointment.doctor.id === doctorId &&
          NOTE_STATUSES.includes(booked.appointment.status)
        if (!valid) return { status: 400, body: { error: 'Invalid appointment' } }
        const taken = [...clinicalNotes.values()].some(
          (note) => note.appointmentId === appointmentId,
        )
        if (taken) {
          return { status: 409, body: { error: 'This appointment already has a clinical note' } }
        }
      }
      const note = {
        id: randomUUID(),
        patientId,
        doctorId,
        appointmentId,
        amendsNoteId: null,
        amendmentReason: null,
        ...soap,
        createdAt: new Date().toISOString(),
      }
      clinicalNotes.set(note.id, note)
      audit(user, {
        action: 'create',
        resource: 'clinical_note',
        patientId,
        resourceId: note.id,
        details: { appointmentId },
      })
      return { status: 201, body: { note: noteResponse(note) } }
    },
  },
  {
    method: 'POST',
    path: /^\/patients\/([^/]+\/notes\/[^/]+)\/amendments$/,
    // The path has both ids: "patientId/notes/noteId". Only who wrote the original corrects it
    handler: async (request, ids) => {
      const [patientId, , noteId] = ids.split('/')
      const { denied, user, kind } = recordAccess(request, patientId)
      if (denied) return denied
      if (kind !== 'doctor') {
        return {
          status: 403,
          body: { error: 'Only the treating doctor can change the medical record' },
        }
      }
      const original = clinicalNotes.get(noteId)
      if (original?.patientId !== patientId) {
        return { status: 404, body: { error: 'Clinical note not found' } }
      }
      if (original.amendsNoteId !== null) {
        return { status: 400, body: { error: 'Amend the original note, not an amendment' } }
      }
      const doctorId = doctorOfAccount.get(user.id)
      if (original.doctorId !== doctorId) {
        return { status: 403, body: { error: 'Only the author of a note can amend it' } }
      }
      const data = await readJson(request)
      const soap = soapFrom(data)
      const reason = typeof data.reason === 'string' ? data.reason.trim() : ''
      if (!soap || !reason || reason.length > 500) {
        return { status: 400, body: { error: 'Invalid data' } }
      }
      const amendment = {
        id: randomUUID(),
        patientId,
        doctorId,
        appointmentId: null,
        amendsNoteId: original.id,
        amendmentReason: reason,
        ...soap,
        createdAt: new Date().toISOString(),
      }
      clinicalNotes.set(amendment.id, amendment)
      audit(user, {
        action: 'create',
        resource: 'clinical_note',
        patientId,
        resourceId: amendment.id,
        details: { amendsNoteId: original.id },
      })
      return { status: 201, body: { note: noteResponse(amendment) } }
    },
  },
  {
    method: 'GET',
    path: /^\/patients\/([^/]+)\/medical-history$/,
    handler: (request, patientId) => {
      const { denied, user } = recordAccess(request, patientId)
      if (denied) return denied
      audit(user, { action: 'read', resource: 'medical_history', patientId })
      return { status: 200, body: { medicalHistory: medicalHistories.get(patientId) ?? null } }
    },
  },
  {
    method: 'PUT',
    path: /^\/patients\/([^/]+)\/medical-history$/,
    // Only the treating doctor changes it. The whole history is replaced; an empty text is null
    handler: async (request, patientId) => {
      const { denied, user, kind } = recordAccess(request, patientId)
      if (denied) return denied
      if (kind !== 'doctor') {
        return {
          status: 403,
          body: { error: 'Only the treating doctor can change the medical record' },
        }
      }
      const data = await readJson(request)
      const bloodType = data.bloodType ?? null
      const texts = HISTORY_TEXT_FIELDS.map((field) => [field, data[field] ?? null])
      const valid =
        (bloodType === null || BLOOD_TYPES.includes(bloodType)) &&
        texts.every(
          ([, value]) =>
            value === null || (typeof value === 'string' && value.trim().length <= 2000),
        )
      if (!valid) return { status: 400, body: { error: 'Invalid data' } }
      const fields = {
        bloodType,
        ...Object.fromEntries(texts.map(([field, value]) => [field, value?.trim() || null])),
      }
      const saved = historyOf(patientId, fields, user, new Date().toISOString())
      medicalHistories.set(patientId, saved)
      audit(user, {
        action: 'update',
        resource: 'medical_history',
        patientId,
        details: { fields: Object.keys(fields) },
      })
      return { status: 200, body: { medicalHistory: saved } }
    },
  },
  {
    method: 'GET',
    path: /^\/doctors\/([^/]+)\/time-off$/,
    // The time off that has not ended yet, the earliest first
    handler: (request, doctorId) => {
      const denied = timeOffAccess(request, doctorId, false)
      if (denied) return denied
      const upcoming = [...timeOff.values()]
        .filter((item) => item.doctorId === doctorId && Date.parse(item.endsAt) > Date.now())
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      return { status: 200, body: { timeOff: upcoming } }
    },
  },
  {
    method: 'POST',
    path: /^\/doctors\/([^/]+)\/time-off$/,
    // The real API's rules: the end after the start and in the future, a reason of up to 200
    // characters, and no overlap with other time off of the doctor (409)
    handler: async (request, doctorId) => {
      const denied = timeOffAccess(request, doctorId, true)
      if (denied) return denied
      const { startsAt, endsAt, reason } = await readJson(request)
      const start = Date.parse(startsAt)
      const end = Date.parse(endsAt)
      const trimmed = typeof reason === 'string' ? reason.trim() : undefined
      if (!(start < end) || end <= Date.now() || (trimmed?.length ?? 0) > 200) {
        return { status: 400, body: { error: 'Invalid data' } }
      }
      const overlaps = [...timeOff.values()].some(
        (item) =>
          item.doctorId === doctorId &&
          Date.parse(item.startsAt) < end &&
          Date.parse(item.endsAt) > start,
      )
      if (overlaps) {
        return { status: 409, body: { error: 'It overlaps with another time off of this doctor' } }
      }
      const created = {
        id: randomUUID(),
        doctorId,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
        reason: trimmed || null,
        createdAt: new Date().toISOString(),
      }
      timeOff.set(created.id, created)
      return { status: 201, body: { timeOff: created } }
    },
  },
  {
    method: 'DELETE',
    path: /^\/doctors\/([^/]+\/time-off\/[^/]+)$/,
    // The path has both ids: "doctorId/time-off/timeOffId"
    handler: (request, ids) => {
      const [doctorId, , id] = ids.split('/')
      const denied = timeOffAccess(request, doctorId, true)
      if (denied) return denied
      if (timeOff.get(id)?.doctorId !== doctorId) {
        return { status: 404, body: { error: 'Time off not found' } }
      }
      timeOff.delete(id)
      return { status: 204 }
    },
  },
  {
    method: 'GET',
    path: /^\/doctors\/([^/]+)\/schedule$/,
    // Public, as in the real API: the hours a doctor sees patients
    handler: (_request, id) => {
      const blocks = schedules.get(id)
      if (!blocks) return { status: 404, body: { error: 'Doctor not found' } }
      return { status: 200, body: { blocks: withIds(id, blocks) } }
    },
  },
  {
    method: 'PUT',
    path: /^\/doctors\/([^/]+)\/schedule$/,
    // The whole week at once, replaced: by the admin or by the doctor themselves
    handler: async (request, id) => {
      const user = sessionUser(request)
      if (!user) return { status: 401, body: { error: 'Authentication required' } }
      if (!schedules.has(id)) return { status: 404, body: { error: 'Doctor not found' } }
      if (user.role !== 'admin' && doctorOfAccount.get(user.id) !== id) {
        return { status: 403, body: { error: 'Forbidden' } }
      }
      const { blocks } = await readJson(request)
      if (!validSchedule(blocks)) return { status: 400, body: { error: 'Invalid data' } }
      const week = blocks.map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end }))
      schedules.set(id, week)
      return { status: 200, body: { blocks: withIds(id, week) } }
    },
  },
  {
    method: 'GET',
    path: /^\/patients\/([^/]+)$/,
    // The staff open any patient's file; an id that is no patient's is a 404
    handler: (request, id) => {
      const user = sessionUser(request)
      if (!user) return { status: 401, body: { error: 'Authentication required' } }
      if (!['employee', 'admin'].includes(user.role)) {
        return { status: 404, body: { error: 'Patient not found' } }
      }
      const found = [...profiles.values()].find((candidate) => candidate.id === id)
      if (!found) return { status: 404, body: { error: 'Patient not found' } }
      return { status: 200, body: { patient: { ...found, hasAccount: found.email !== null } } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/appointments\/([^/]+)\/status$/,
    // Patients only confirm, before the appointment starts
    // Confirming, before the appointment starts: patients and the staff. The attendance, once
    // it started: the staff and the appointment's doctor
    handler: async (request, id) => {
      const { appointment, error } = changeable(request, id)
      if (error) return error
      const { status } = await readJson(request)
      const started = Date.parse(appointment.startsAt) <= Date.now()
      const { role } = sessionUser(request)
      if (status === 'confirmed' && role !== 'doctor') {
        if (appointment.status !== 'scheduled') {
          return { status: 409, body: { error: `Cannot change status to ${status}` } }
        }
        if (started) {
          return { status: 400, body: { error: 'Only upcoming appointments can be confirmed' } }
        }
      } else if (role !== 'patient' && ['completed', 'no_show'].includes(status)) {
        if (!started) {
          return { status: 400, body: { error: `Can be marked as ${status} once it has started` } }
        }
      } else {
        return { status: 403, body: { error: 'Forbidden' } }
      }
      appointment.status = status
      return { status: 200, body: { appointment } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/appointments\/([^/]+)\/reschedule$/,
    // Another of the free times of the same doctor, with 2 hours of notice; booked again
    handler: async (request, id) => {
      const { appointment, error } = changeable(request, id)
      if (error) return error
      if (Date.parse(appointment.startsAt) - Date.now() < 2 * 3_600_000) {
        return {
          status: 400,
          body: { error: 'Patients can reschedule at least 2 hours in advance' },
        }
      }
      const { startsAt } = await readJson(request)
      if (startsAt === appointment.startsAt) {
        return { status: 400, body: { error: 'The new time is the same as the current one' } }
      }
      const date = new Date(Date.parse(startsAt) - CLINIC_OFFSET_HOURS * 3_600_000)
        .toISOString()
        .slice(0, 10)
      const free = freeSlots(appointment.doctor.id, appointment.service.id, date)
      if (free.status !== 200) return free
      const slot = free.body.slots.find((candidate) => candidate.startsAt === startsAt)
      if (!slot) return { status: 409, body: { error: 'The requested time is not available' } }
      Object.assign(appointment, {
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        status: 'scheduled',
      })
      return { status: 200, body: { appointment } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/appointments\/([^/]+)\/cancel$/,
    // Patients need at least 2 hours of notice; the reason is optional
    handler: async (request, id) => {
      const { appointment, error } = changeable(request, id)
      if (error) return error
      if (Date.parse(appointment.startsAt) - Date.now() < 2 * 3_600_000) {
        return { status: 400, body: { error: 'Patients can cancel at least 2 hours in advance' } }
      }
      const { reason } = await readJson(request)
      if (reason !== undefined && String(reason).trim().length < 3) {
        return { status: 400, body: { error: 'reason must be at least 3 characters' } }
      }
      appointment.status = 'cancelled'
      return { status: 200, body: { appointment } }
    },
  },
  {
    method: 'GET',
    path: /^\/appointments\/([^/]+)$/,
    // Only the patient's own appointments; anyone else's is a 404, as in the real API
    handler: (request, id) => {
      const user = sessionUser(request)
      if (!user) return { status: 401, body: { error: 'Authentication required' } }
      const booked = appointments.get(id)
      if (booked?.userId !== user.id)
        return { status: 404, body: { error: 'Appointment not found' } }
      return { status: 200, body: { appointment: booked.appointment } }
    },
  },
  {
    method: 'PATCH',
    path: /^\/patients\/([^/]+)$/,
    // A patient changes only their own profile; anyone else's id is a 404, as in the real API
    handler: async (request, id) => {
      const user = sessionUser(request)
      if (!user) return { status: 401, body: { error: 'Authentication required' } }
      const current = profiles.get(user.id)
      if (current?.id !== id) return { status: 404, body: { error: 'Patient not found' } }

      const changes = await readJson(request)
      const updated = { ...profile(user, { ...current, ...changes }), id }
      profiles.set(user.id, updated)
      return { status: 200, body: { patient: updated } }
    },
  },
]

const findRoute = (method, pathname) => {
  const route = routes[`${method} ${pathname}`]
  if (route) return route
  for (const { method: routeMethod, path, handler } of routesWithId) {
    const match = routeMethod === method && path.exec(pathname)
    if (match) return (request) => handler(request, match[1])
  }
  return undefined
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost')
  const route = findRoute(request.method, pathname)
  const {
    status,
    body,
    file,
    headers = {},
  } = route ? await route(request) : { status: 404, body: { error: 'Not found' } }

  response.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  // A download sends the file as it is; 204 No Content has no body
  response.end(file ?? (body === undefined ? undefined : JSON.stringify(body)))
})

// The chat's live connection, on /socket.io/ as in the API. It reads the same session cookie,
// which Next.js forwards with the handshake; only patients and the front desk connect
const io = new Server(server)
io.use((socket, next) => {
  const user = sessionUser(socket.request)
  if (!user) return next(new Error('Authentication required'))
  if (!['patient', 'employee'].includes(user.role)) {
    return next(new Error('The chat is only available to patients and front desk staff'))
  }
  socket.data.user = user
  next()
})
io.on('connection', (socket) => {
  const { user } = socket.data
  void socket.join(userRoom(user.id))
  if (user.role === 'employee') void socket.join(STAFF_ROOM)
})

// Next.js forwards /api/* through a pool of open connections. Node closes an idle connection
// after 5 seconds, so under load the proxy could reuse one just as it closed ("read
// ECONNRESET" and a failed request). Keeping them open longer than the proxy does avoids it
server.keepAliveTimeout = 65_000
server.headersTimeout = 66_000

server.listen(PORT, () => {
  console.log(`Fake API ready on http://localhost:${PORT}`)
})
