import type { AdminService, AdminUser } from '@/admin/types'
import { testServices } from './catalog'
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
