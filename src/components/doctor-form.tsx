'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { validateDoctor, type DoctorErrors, type NewDoctorValues } from '@/admin/doctor-rules'
import type { AdminDoctor } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import {
  createDoctor,
  selectCreateDoctorError,
  selectCreatingDoctor,
  selectUpdateDoctorError,
  selectUpdatingDoctorId,
  updateDoctor,
} from '@/store/admin-doctors-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type DoctorFormProps = {
  // The doctor to change; without one, the form creates a doctor and their account
  doctor?: AdminDoctor
  labels: Dictionary['adminDoctorsPage']
  // After saving a change (the dialog that holds the form closes)
  onSaved?: () => void
}

const PROFILE_FIELDS = ['firstName', 'lastName', 'specialty', 'licenseNumber'] as const

// A doctor's profile: a new doctor, with the account they sign in with, or the changes to one.
// After saving, the public catalog is refreshed and the page reads the list again
export function DoctorForm({ doctor, labels, onSaved }: DoctorFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const creating = useAppSelector(selectCreatingDoctor)
  const createError = useAppSelector(selectCreateDoctorError)
  const updatingId = useAppSelector(selectUpdatingDoctorId)
  const updateError = useAppSelector(selectUpdateDoctorError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<DoctorErrors>({})
  const saving = doctor ? updatingId === doctor.id : creating
  const error = doctor ? updateError?.id === doctor.id && updateError.reason : createError

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    const data = new FormData(form)
    const fields = doctor ? PROFILE_FIELDS : [...PROFILE_FIELDS, 'email', 'password']
    const { values, errors: problems } = validateDoctor(
      Object.fromEntries(fields.map((field) => [field, String(data.get(field))])),
      { isNew: !doctor },
    )
    setErrors(problems ?? {})
    if (!values) {
      focusFirstInvalid()
      return
    }

    const result = await (doctor
      ? dispatch(updateDoctor({ id: doctor.id, changes: values }))
      : dispatch(createDoctor(values as NewDoctorValues)))
    // Not saved: the form says why (see error)
    if (result.meta.requestStatus !== 'fulfilled') return

    if (!doctor) form.reset()
    const name = `${values.firstName} ${values.lastName}`
    showToast({
      title: (doctor ? labels.saved : labels.created).replace('{name}', name),
      variant: 'success',
    })
    // The public pages show the change at once, and this page reads the list again
    await refreshCatalog('doctors')
    router.refresh()
    onSaved?.()
  }

  const fieldError = (field: keyof DoctorErrors) => {
    const key = errors[field]
    return key && (labels.fieldErrors[field] as Record<string, string>)[key]
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
    >
      {error && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[error]}
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="firstName"
          label={labels.firstName}
          autoComplete="off"
          required
          maxLength={80}
          defaultValue={doctor?.firstName}
          error={fieldError('firstName')}
        />
        <Input
          name="lastName"
          label={labels.lastName}
          autoComplete="off"
          required
          maxLength={80}
          defaultValue={doctor?.lastName}
          error={fieldError('lastName')}
        />
        <Input
          name="specialty"
          label={labels.specialty}
          required
          maxLength={100}
          defaultValue={doctor?.specialty}
          error={fieldError('specialty')}
        />
        <Input
          name="licenseNumber"
          inputMode="numeric"
          label={labels.licenseNumber}
          hint={labels.licenseHint}
          required
          maxLength={8}
          defaultValue={doctor?.licenseNumber}
          error={fieldError('licenseNumber')}
        />
        {/* The account they sign in with: only for a new doctor */}
        {!doctor && (
          <>
            <Input
              name="email"
              type="email"
              autoComplete="off"
              label={labels.email}
              required
              error={fieldError('email')}
            />
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              label={labels.password}
              hint={labels.passwordHint}
              required
              error={fieldError('password')}
            />
          </>
        )}
      </div>
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={saving}
        loadingLabel={labels.saving}
      >
        {doctor ? labels.save : labels.create}
      </Button>
    </form>
  )
}
