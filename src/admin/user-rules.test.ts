import { describe, expect, it } from 'vitest'
import { validateStaffUser } from './user-rules'

describe('validateStaffUser', () => {
  it('gives back the account to send, with the email trimmed', () => {
    expect(
      validateStaffUser({ email: ' ana@clinica.test ', password: '12345678', role: 'admin' }),
    ).toEqual({
      values: { email: 'ana@clinica.test', password: '12345678', role: 'admin' },
      errors: null,
    })
  })

  it.each([
    [
      { email: '', password: '' },
      { email: 'required', password: 'required' },
    ],
    [
      { email: 'ana', password: '1234' },
      { email: 'invalid', password: 'tooShort' },
    ],
    [
      { email: 'ana@clinica.test', password: 'x'.repeat(73) },
      { email: undefined, password: 'tooLong' },
    ],
  ])('says what is wrong with %j', (values, errors) => {
    expect(validateStaffUser({ ...values, role: 'employee' })).toEqual({
      values: null,
      errors,
    })
  })
})
