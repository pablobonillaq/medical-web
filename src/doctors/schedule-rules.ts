import type { ScheduleBlock } from './types'

// Why a time of a block cannot be saved: the keys of doctorSchedulePage.fieldErrors
export type TimeError = 'required' | 'step' | 'beforeStart' | 'overlap'

export type BlockErrors = { start?: TimeError; end?: TimeError }

// "09:05" → 545
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

// The API's rules for a weekly schedule (medical-api, schedules.schema.ts), checked before
// sending: both times, in steps of 5 minutes, the end after the start, and no two blocks of the
// same day overlapping. The problems of each block, in the same order; null when all are fine
export function validateSchedule(blocks: ScheduleBlock[]): BlockErrors[] | null {
  const errors: BlockErrors[] = blocks.map(({ start, end }) => {
    const problems: BlockErrors = {}
    if (!start) problems.start = 'required'
    else if (minutesOf(start) % 5 !== 0) problems.start = 'step'
    if (!end) problems.end = 'required'
    else if (minutesOf(end) % 5 !== 0) problems.end = 'step'
    else if (start && end <= start) problems.end = 'beforeStart'
    return problems
  })

  // A block that starts before the previous one of its day ends overlaps it
  const order = blocks
    .map((block, index) => ({ ...block, index }))
    .filter((block, index) => Object.keys(errors[index]).length === 0)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start))
  order.forEach((block, i) => {
    const previous = order[i - 1]
    if (previous?.dayOfWeek === block.dayOfWeek && block.start < previous.end) {
      errors[block.index].start = 'overlap'
    }
  })

  return errors.some((problems) => Object.keys(problems).length > 0) ? errors : null
}
