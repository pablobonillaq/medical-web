import type { AdminDoctor, AdminService, AdminUser } from '@/admin/types'
import { testDoctors, testServices } from './catalog'
import { testUsers } from './session'

const account = (user: (typeof testUsers)[keyof typeof testUsers], createdAt: string) => ({
  ...user,
  active: true,
  createdAt,
  updatedAt: createdAt,
})

// The clinic's accounts as the administrator sees them, the newest first: the signed-in
// administrator, the front desk, a doctor, a patient, and a front desk account turned off
export const testAdminUsers: AdminUser[] = [
  account(testUsers.admin, '2026-12-01T16:00:00.000Z'),
  {
    id: '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c',
    email: 'antes@clinica.test',
    role: 'employee',
    active: false,
    createdAt: '2026-11-20T16:00:00.000Z',
    updatedAt: '2026-11-28T16:00:00.000Z',
  },
  account(testUsers.employee, '2026-11-15T16:00:00.000Z'),
  account(testUsers.doctor, '2026-11-10T16:00:00.000Z'),
  account(testUsers.patient, '2026-11-05T16:00:00.000Z'),
]

// The clinic's services as the administrator sees them, sorted by name: the active ones of the
// catalog, and one the clinic no longer offers
export const testAdminServices: AdminService[] = [
  ...testServices.map((service) => ({
    ...service,
    active: true,
    createdAt: '2026-11-01T16:00:00.000Z',
    updatedAt: '2026-11-01T16:00:00.000Z',
  })),
  {
    id: '0190a7b2-1111-7000-8000-000000000009',
    name: 'Rayos X',
    description: null,
    durationMinutes: 15,
    active: false,
    createdAt: '2026-11-01T16:00:00.000Z',
    updatedAt: '2026-11-20T16:00:00.000Z',
  },
]

const since = '2026-11-01T16:00:00.000Z'
const serviceOf = (id: string) => testAdminServices.find((service) => service.id === id)!

// The clinic's doctors as the administrator sees them, sorted by last name: the two of the
// public catalog, with their accounts, and one whose account is turned off
export const testAdminDoctors: AdminDoctor[] = [
  ...testDoctors.map(({ services, ...doctor }, index) => ({
    ...doctor,
    userId: index === 0 ? testUsers.doctor.id : '6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e',
    email: index === 0 ? testUsers.doctor.email : 'dr.ruiz@clinica.test',
    active: true,
    createdAt: since,
    updatedAt: since,
    services: services.map(({ id }) => serviceOf(id)),
  })),
  {
    id: '0190a7b2-2222-7000-8000-000000000009',
    userId: '7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f',
    firstName: 'Sara',
    lastName: 'Vela',
    specialty: 'Pediatría',
    licenseNumber: '2468135',
    email: 'dra.vela@clinica.test',
    active: false,
    createdAt: since,
    updatedAt: '2026-11-25T16:00:00.000Z',
    services: [],
  },
]
