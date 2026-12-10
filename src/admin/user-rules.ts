import { z } from 'zod'
import { emailField, passwordField } from '@/auth/login-schema'
import { STAFF_ROLES } from './types'

// The rules of the API for a new staff account (medical-api, users.schema.ts), checked before
// sending
export const staffUserSchema = z.object({
  email: emailField,
  password: passwordField,
  role: z.enum(STAFF_ROLES),
})

export type StaffUserValues = z.infer<typeof staffUserSchema>

export type StaffUserErrors = {
  email?: 'required' | 'invalid'
  password?: 'required' | 'tooShort' | 'tooLong'
}

// The first problem of each field, or null when the account can be sent. The role comes from a
// list with one chosen, so only the email and the password can be wrong
export function validateStaffUser(
  values: Record<keyof StaffUserValues, string>,
): { values: StaffUserValues; errors: null } | { values: null; errors: StaffUserErrors } {
  const result = staffUserSchema.safeParse(values)
  if (result.success) return { values: result.data, errors: null }

  const { fieldErrors } = z.flattenError(result.error)
  return {
    values: null,
    errors: {
      email: fieldErrors.email?.[0],
      password: fieldErrors.password?.[0],
    } as StaffUserErrors,
  }
}
