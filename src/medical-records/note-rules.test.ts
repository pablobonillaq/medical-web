import { describe, expect, it } from 'vitest'
import { isRequiredPart, validateNote } from './note-rules'
import { SOAP_FIELDS } from './types'

const note = { subjective: 'Tos seca', objective: '', assessment: 'Rinitis', plan: 'Loratadina' }

describe('validateNote', () => {
  it('accepts a note without the objective findings', () => {
    expect(validateNote(note)).toBeNull()
    expect(validateNote({ ...note, reason: 'Dosis equivocada' })).toBeNull()
  })

  it('asks for the subjective, the assessment and the plan, spaces alone counting as empty', () => {
    expect(
      validateNote({ subjective: '  ', objective: '', assessment: '', plan: 'Reposo' }),
    ).toEqual({ subjective: 'required', assessment: 'required' })
  })

  it('asks for the reason of a correction', () => {
    expect(validateNote({ ...note, reason: ' ' })).toEqual({ reason: 'required' })
  })
})

describe('isRequiredPart', () => {
  it('leaves only the objective findings optional', () => {
    expect(SOAP_FIELDS.map(isRequiredPart)).toEqual([true, false, true, true])
  })
})
