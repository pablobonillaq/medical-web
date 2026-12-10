import { describe, expect, it } from 'vitest'
import { validateService } from './service-rules'

describe('validateService', () => {
  it('gives back the service to send, trimmed, with an empty description as none', () => {
    expect(
      validateService({ name: ' Nutrición ', description: '  ', durationMinutes: ' 45 ' }),
    ).toEqual({
      values: { name: 'Nutrición', description: null, durationMinutes: 45 },
      errors: null,
    })
    expect(
      validateService({
        name: 'Nutrición',
        description: 'Plan de alimentación',
        durationMinutes: '30',
      }).values?.description,
    ).toBe('Plan de alimentación')
  })

  const none = { name: undefined, description: undefined, durationMinutes: undefined }

  it.each([
    [
      { name: '', durationMinutes: '' },
      { name: 'required', durationMinutes: 'required' },
    ],
    [
      { name: 'N', durationMinutes: 'media hora' },
      { name: 'tooShort', durationMinutes: 'invalid' },
    ],
    [
      { name: 'N'.repeat(101), durationMinutes: '7.5' },
      { name: 'tooLong', durationMinutes: 'invalid' },
    ],
    [
      { name: 'Nutrición', durationMinutes: '0' },
      { name: undefined, durationMinutes: 'tooShort' },
    ],
    [
      { name: 'Nutrición', durationMinutes: '485' },
      { name: undefined, durationMinutes: 'tooLong' },
    ],
    [
      { name: 'Nutrición', durationMinutes: '32' },
      { name: undefined, durationMinutes: 'step' },
    ],
  ])('says what is wrong with %j', (values, errors) => {
    expect(validateService({ description: '', ...values }).errors).toEqual({ ...none, ...errors })
  })

  it('takes a description of up to 500 characters', () => {
    expect(
      validateService({ name: 'Nutrición', description: 'x'.repeat(501), durationMinutes: '30' })
        .errors?.description,
    ).toBe('tooLong')
  })
})
