import { describe, expect, it } from 'vitest'
import { timeOffPeriod, timeOffRange, validateTimeOff } from './time-off-rules'

describe('validateTimeOff', () => {
  const today = '2026-12-04'

  it('accepts days from today on, the last one on or after the first', () => {
    expect(validateTimeOff({ from: '2026-12-10', to: '2026-12-11' }, today)).toBeNull()
    expect(validateTimeOff({ from: '2026-12-04', to: '2026-12-04' }, today)).toBeNull()
    // It can have started already: the API only asks that it ends in the future
    expect(validateTimeOff({ from: '2026-12-01', to: '2026-12-04' }, today)).toBeNull()
  })

  it('asks for both dates', () => {
    expect(validateTimeOff({ from: '', to: '' }, today)).toEqual({
      from: 'required',
      to: 'required',
    })
    expect(validateTimeOff({ from: '', to: '2026-12-10' }, today)).toEqual({ from: 'required' })
  })

  it('asks for a last day that is not over yet', () => {
    expect(validateTimeOff({ from: '2026-12-01', to: '2026-12-03' }, today)).toEqual({
      to: 'past',
    })
  })

  it('asks for the last day on or after the first', () => {
    expect(validateTimeOff({ from: '2026-12-11', to: '2026-12-10' }, today)).toEqual({
      to: 'beforeStart',
    })
  })
})

describe('timeOffRange', () => {
  it('goes from the start of the first day to the start of the day after the last one', () => {
    expect(timeOffRange('2026-12-10', '2026-12-11')).toEqual({
      startsAt: '2026-12-10T06:00:00.000Z',
      endsAt: '2026-12-12T06:00:00.000Z',
    })
  })
})

describe('timeOffPeriod', () => {
  const range = 'Del {from} al {to}'

  it('says the days of a range of whole days', () => {
    expect(timeOffPeriod(timeOffRange('2026-12-10', '2026-12-11'), 'es', range)).toBe(
      'Del jueves, 10 de diciembre de 2026 al viernes, 11 de diciembre de 2026',
    )
  })

  it('says one date for a single day', () => {
    expect(
      timeOffPeriod(timeOffRange('2026-12-10', '2026-12-10'), 'en', 'From {from} to {to}'),
    ).toBe('Thursday, December 10, 2026')
  })

  it('also says the times of a range that is not whole days', () => {
    expect(
      timeOffPeriod(
        { startsAt: '2026-12-10T15:00:00.000Z', endsAt: '2026-12-10T19:00:00.000Z' },
        'es',
        range,
      ),
    ).toBe('Del jueves, 10 de diciembre de 2026, 9:00 al jueves, 10 de diciembre de 2026, 13:00')
    expect(
      timeOffPeriod(
        { startsAt: '2026-12-10T06:00:00.000Z', endsAt: '2026-12-10T19:00:00.000Z' },
        'es',
        range,
      ),
    ).toBe('Del jueves, 10 de diciembre de 2026, 0:00 al jueves, 10 de diciembre de 2026, 13:00')
  })
})
