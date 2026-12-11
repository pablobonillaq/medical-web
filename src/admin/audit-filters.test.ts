import { describe, expect, it } from 'vitest'
import { auditApiQuery, auditFilters, auditUrlQuery, invalidRange } from './audit-filters'

const actorId = '3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
const patientId = '6e3a59db-6cd1-4d61-9a23-ebe2fb416374'

describe('auditFilters', () => {
  it('reads every filter from the URL', () => {
    expect(
      auditFilters({
        action: 'denied',
        resource: 'attachment',
        from: '2026-12-01',
        to: '2026-12-03',
        actorId,
        patientId,
        page: '2',
      }),
    ).toEqual({
      action: 'denied',
      resource: 'attachment',
      from: '2026-12-01',
      to: '2026-12-03',
      actorId,
      patientId,
    })
  })

  it('leaves out what is not a filter', () => {
    expect(
      auditFilters({
        action: 'delete',
        resource: ['attachment', 'clinical_note'],
        from: '2026-02-30',
        to: '3 de diciembre',
        actorId: 'ana',
        patientId: '',
      }),
    ).toEqual({})
    expect(auditFilters({ from: '2026-13-01' })).toEqual({})
  })
})

describe('auditApiQuery', () => {
  it('asks for whole days at the clinic, the last one included', () => {
    expect(auditApiQuery({ action: 'read', from: '2026-12-01', to: '2026-12-03' })).toEqual({
      action: 'read',
      from: '2026-12-01T06:00:00.000Z',
      to: '2026-12-04T06:00:00.000Z',
    })
    expect(auditApiQuery({ to: '2026-12-03' })).toEqual({ to: '2026-12-04T06:00:00.000Z' })
  })

  it('asks for no dates when the last day is before the first', () => {
    const filters = { from: '2026-12-03', to: '2026-12-01', patientId }

    expect(invalidRange(filters)).toBe(true)
    expect(auditApiQuery(filters)).toEqual({ patientId })
    expect(invalidRange({ from: '2026-12-03', to: '2026-12-03' })).toBe(false)
  })
})

describe('auditUrlQuery', () => {
  it('keeps the filters as they are in the URL', () => {
    expect(auditUrlQuery({ from: '2026-12-03', actorId })).toEqual({ from: '2026-12-03', actorId })
  })
})
