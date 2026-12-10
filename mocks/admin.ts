import type { AdminUser } from '@/admin/types'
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
