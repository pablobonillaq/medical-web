import type { SoapField } from './types'

// The parts a note can't go without: the objective findings are optional
const REQUIRED_PARTS: SoapField[] = ['subjective', 'assessment', 'plan']

export type NoteValues = Record<SoapField, string> & { reason?: string }

// What is missing from a note, or from its correction (which also needs its reason). null when
// nothing is. The API trims the text, so spaces alone count as empty
export type NoteErrors = Partial<Record<SoapField | 'reason', 'required'>>

export function validateNote(values: NoteValues): NoteErrors | null {
  const missing = [
    ...REQUIRED_PARTS,
    ...(values.reason === undefined ? [] : ['reason' as const]),
  ].filter((field) => !values[field]?.trim())
  return missing.length > 0
    ? Object.fromEntries(missing.map((field) => [field, 'required' as const]))
    : null
}

// Whether a part of the note is required, for the star next to its label
export const isRequiredPart = (field: SoapField) => REQUIRED_PARTS.includes(field)
