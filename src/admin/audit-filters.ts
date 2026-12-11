import { addDays, clinicDayStart } from '@/config/clinic'
import type { AccessAction, AccessResource } from '@/patients/types'

export const AUDIT_ACTIONS = [
  'read',
  'create',
  'update',
  'denied',
] as const satisfies AccessAction[]
export const AUDIT_RESOURCES = [
  'medical_history',
  'clinical_note',
  'attachment',
] as const satisfies AccessResource[]

// The filters of the audit log, from the URL: what was done, to which part of the record, the
// days at the clinic (both included), and one person of the staff or one patient
export type AuditFilters = {
  action?: AccessAction
  resource?: AccessResource
  // "2026-12-03", a day at the clinic
  from?: string
  to?: string
  actorId?: string
  patientId?: string
}

type Query = Record<string, string | string[] | undefined>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// "2026-12-03", a day that exists (not "2026-02-30")
const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
  new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value)

const pick = <T extends string>(value: Query[string], valid: (text: string) => boolean) =>
  typeof value === 'string' && valid(value) ? (value as T) : undefined

// What the URL asks for; anything else (an unknown action, a date that is not one, a repeated
// value) is no filter
export function auditFilters(query: Query): AuditFilters {
  const filters: AuditFilters = {
    action: pick<AccessAction>(query.action, (text) =>
      (AUDIT_ACTIONS as readonly string[]).includes(text),
    ),
    resource: pick<AccessResource>(query.resource, (text) =>
      (AUDIT_RESOURCES as readonly string[]).includes(text),
    ),
    from: pick(query.from, isDate),
    to: pick(query.to, isDate),
    actorId: pick(query.actorId, (text) => UUID.test(text)),
    patientId: pick(query.patientId, (text) => UUID.test(text)),
  }
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  ) as AuditFilters
}

// "Hasta" before "Desde": the page says so, and asks for no dates
export const invalidRange = ({ from, to }: AuditFilters) => Boolean(from && to && from > to)

// The filters as the API takes them: the days as instants at the clinic, the last one included
// (until the next day starts)
export function auditApiQuery(filters: AuditFilters) {
  const { from, to, ...rest } = filters
  const dates = invalidRange(filters)
    ? {}
    : {
        ...(from && { from: clinicDayStart(from) }),
        ...(to && { to: clinicDayStart(addDays(to, 1)) }),
      }
  return { ...rest, ...dates }
}

// The filters for the links of the page (pagination, "only this person"), as they are in the URL
export const auditUrlQuery = (filters: AuditFilters): Record<string, string> => ({ ...filters })
