import { z } from 'zod'
import { emailField, passwordField } from '@/auth/login-schema'
import { nameField } from '@/auth/register-schema'

// The rules of the API for a doctor (medical-api, doctors.schema.ts), checked before sending.
// The messages are keys of the dictionary (adminDoctorsPage.fieldErrors), not texts
export const doctorProfileSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  specialty: z
    .string()
    .trim()
    .min(1, { error: 'required' })
    .min(2, { error: 'tooShort' })
    .max(100, { error: 'tooLong' }),
  // Cédula profesional (Mexico): 7 or 8 digits
  licenseNumber: z
    .string()
    .trim()
    .min(1, { error: 'required' })
    .regex(/^\d{7,8}$/, { error: 'invalid' }),
})

// A new doctor also gets an account, with a first password
export const newDoctorSchema = doctorProfileSchema.extend({
  email: emailField,
  password: passwordField,
})

export type DoctorProfileValues = z.infer<typeof doctorProfileSchema>
export type NewDoctorValues = z.infer<typeof newDoctorSchema>

type NameError = 'required' | 'tooShort' | 'tooLong'
export type DoctorErrors = {
  email?: 'required' | 'invalid'
  password?: 'required' | 'tooShort' | 'tooLong'
  firstName?: NameError
  lastName?: NameError
  specialty?: NameError
  licenseNumber?: 'required' | 'invalid'
}

// The first problem of each field, or null when the doctor can be sent: a new one (with email
// and password) or the changes to one
export function validateDoctor(
  values: Record<string, string>,
  { isNew }: { isNew: boolean },
):
  | { values: NewDoctorValues | DoctorProfileValues; errors: null }
  | { values: null; errors: DoctorErrors } {
  const result = (isNew ? newDoctorSchema : doctorProfileSchema).safeParse(values)
  if (result.success) return { values: result.data, errors: null }

  const fieldErrors = z.flattenError(result.error).fieldErrors as Record<string, string[]>
  const errors = Object.fromEntries(
    Object.entries(fieldErrors).map(([field, [first]]) => [field, first]),
  )
  return { values: null, errors: errors as DoctorErrors }
}
