import { z } from 'zod'

// The rules of the API for a service (medical-api, services.schema.ts), checked before sending.
// The messages are keys of the dictionary (adminServicesPage.fieldErrors), not texts
export const MAX_SERVICE_DESCRIPTION = 500

export const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'required' })
    .min(2, { error: 'tooShort' })
    .max(100, { error: 'tooLong' }),
  description: z.string().trim().max(MAX_SERVICE_DESCRIPTION, { error: 'tooLong' }),
  // Minutes, from a number field: whole, from 5 to 480, in steps of 5
  durationMinutes: z
    .string()
    .trim()
    .min(1, { error: 'required' })
    .regex(/^\d+$/, { error: 'invalid' })
    .transform(Number)
    .pipe(
      z
        .number()
        .min(5, { error: 'tooShort' })
        .max(480, { error: 'tooLong' })
        .multipleOf(5, { error: 'step' }),
    ),
})

// What the form sends: an empty description is none
export type ServiceValues = { name: string; description: string | null; durationMinutes: number }

export type ServiceErrors = {
  name?: 'required' | 'tooShort' | 'tooLong'
  description?: 'tooLong'
  durationMinutes?: 'required' | 'invalid' | 'tooShort' | 'tooLong' | 'step'
}

// The first problem of each field, or null when the service can be sent
export function validateService(
  values: Record<keyof ServiceValues, string>,
): { values: ServiceValues; errors: null } | { values: null; errors: ServiceErrors } {
  const result = serviceSchema.safeParse(values)
  if (result.success) {
    const { description, ...rest } = result.data
    return { values: { ...rest, description: description || null }, errors: null }
  }

  const { fieldErrors } = z.flattenError(result.error)
  return {
    values: null,
    errors: {
      name: fieldErrors.name?.[0],
      description: fieldErrors.description?.[0],
      durationMinutes: fieldErrors.durationMinutes?.[0],
    } as ServiceErrors,
  }
}
