import { describe, expect, it } from 'vitest'
import { validateDoctor } from './doctor-rules'

const profile = {
  firstName: ' Iván ',
  lastName: 'Prueba',
  specialty: 'Nutriología',
  licenseNumber: ' 9876543 ',
}

describe('validateDoctor', () => {
  it('gives back a new doctor, with the account, trimmed', () => {
    expect(
      validateDoctor(
        { ...profile, email: 'dr.nuevo@clinica.test', password: '12345678' },
        { isNew: true },
      ),
    ).toEqual({
      values: {
        firstName: 'Iván',
        lastName: 'Prueba',
        specialty: 'Nutriología',
        licenseNumber: '9876543',
        email: 'dr.nuevo@clinica.test',
        password: '12345678',
      },
      errors: null,
    })
  })

  it('gives back only the profile of a doctor that already has an account', () => {
    expect(validateDoctor(profile, { isNew: false }).values).toEqual({
      firstName: 'Iván',
      lastName: 'Prueba',
      specialty: 'Nutriología',
      licenseNumber: '9876543',
    })
  })

  it('says what is wrong with each field', () => {
    expect(
      validateDoctor(
        {
          firstName: '',
          lastName: 'P',
          specialty: 'x'.repeat(101),
          licenseNumber: '12-34',
          email: 'dr',
          password: '123',
        },
        { isNew: true },
      ).errors,
    ).toEqual({
      firstName: 'required',
      lastName: 'tooShort',
      specialty: 'tooLong',
      licenseNumber: 'invalid',
      email: 'invalid',
      password: 'tooShort',
    })
    expect(validateDoctor({ ...profile, licenseNumber: '' }, { isNew: false }).errors).toEqual({
      licenseNumber: 'required',
    })
  })
})
