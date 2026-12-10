import type { Role } from '@/auth/types'

// The roles an administrator gives from the users page (medical-api, users.schema.ts): doctors
// are created with their profile, and patients sign up themselves
export const STAFF_ROLES = ['employee', 'admin'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

// An account as the administrator sees it: never its password
export type AdminUser = {
  id: string
  email: string
  role: Role
  active: boolean
  createdAt: string
  updatedAt: string
}

// A service as the administrator sees it: also the ones the clinic no longer offers
export type AdminService = {
  id: string
  name: string
  description: string | null
  durationMinutes: number
  active: boolean
  createdAt: string
  updatedAt: string
}
