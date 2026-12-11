import type { Role } from '@/auth/types'
import type { AccessAction, AccessResource } from '@/patients/types'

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

// A doctor as the administrator sees it: the profile, the account (email and status, changed
// from the users page) and every service it offers, also the ones no longer offered
export type AdminDoctor = {
  id: string
  userId: string
  firstName: string
  lastName: string
  specialty: string
  licenseNumber: string
  email: string
  active: boolean
  createdAt: string
  updatedAt: string
  services: AdminService[]
}

// One entry of the audit log, as the administrator reads it: who (with their email; the name only
// for doctors), what they did to which part of whose record, when and from where. Metadata only,
// never clinical content
export type AuditLogEntry = {
  id: string
  action: AccessAction
  resource: AccessResource
  resourceId: string | null
  patientId: string
  ip: string | null
  // UTC instant
  createdAt: string
  actor: { id: string; email: string; role: Role; name: string | null }
}

export type AuditLogPage = {
  entries: AuditLogEntry[]
  page: number
  pageSize: number
  total: number
}
