import { describe, expect, it } from 'vitest'
import { validateSchedule } from './schedule-rules'

describe('validateSchedule', () => {
  it('accepts blocks in steps of 5 minutes, the same day without overlapping', () => {
    expect(
      validateSchedule([
        { dayOfWeek: 1, start: '15:00', end: '18:30' },
        { dayOfWeek: 1, start: '09:00', end: '13:00' },
        { dayOfWeek: 2, start: '09:00', end: '13:00' },
      ]),
    ).toBeNull()
    expect(validateSchedule([])).toBeNull()
  })

  it('asks for both times, in steps of 5 minutes', () => {
    expect(
      validateSchedule([
        { dayOfWeek: 1, start: '', end: '' },
        { dayOfWeek: 2, start: '09:02', end: '13:07' },
        { dayOfWeek: 3, start: '', end: '13:00' },
      ]),
    ).toEqual([
      { start: 'required', end: 'required' },
      { start: 'step', end: 'step' },
      { start: 'required' },
    ])
  })

  it('asks for the end after the start', () => {
    expect(validateSchedule([{ dayOfWeek: 1, start: '13:00', end: '13:00' }])).toEqual([
      { end: 'beforeStart' },
    ])
  })

  it('marks the block that starts before another of its day ends', () => {
    expect(
      validateSchedule([
        { dayOfWeek: 3, start: '12:00', end: '15:00' },
        { dayOfWeek: 3, start: '09:00', end: '13:00' },
        { dayOfWeek: 4, start: '12:00', end: '15:00' },
      ]),
    ).toEqual([{ start: 'overlap' }, {}, {}])
  })
})
