'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { validateProfile, type ProfileFieldErrors } from '@/patients/profile-schema'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  registerPatient,
  selectRegisteringPatient,
  selectRegisterPatientError,
} from '@/store/patient-registration-slice'

type NewPatientFormProps = {
  locale: Locale
  labels: Dictionary['newPatientPage']
}

type TextField = keyof ProfileFieldErrors

// The visitor's date, "2026-11-19", to compare with the birth date (en-CA writes YYYY-MM-DD)
const localToday = () => new Date().toLocaleDateString('en-CA')

// A patient without an account, registered by the front desk: the same details and rules as a
// profile. Then the new patient's file opens
export function NewPatientForm({ locale, labels }: NewPatientFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const registering = useAppSelector(selectRegisteringPatient)
  const registerError = useAppSelector(selectRegisterPatientError)
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({})
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const hydrated = useHydrated()

  // The message of a field's error, in the language of the page
  const errorOf = (field: TextField) => {
    const key = fieldErrors[field]
    return key && (labels.fieldErrors[field] as Record<string, string>)[key]
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (registering) return

    const form = new FormData(event.currentTarget)
    const text = (name: TextField) => String(form.get(name))
    const { values, errors } = validateProfile(
      {
        firstName: text('firstName'),
        lastName: text('lastName'),
        birthDate: text('birthDate'),
        phone: text('phone'),
        contactEmail: text('contactEmail'),
        emailRemindersOptIn: form.has('emailRemindersOptIn'),
        whatsappOptIn: form.has('whatsappOptIn'),
      },
      localToday(),
    )
    setFieldErrors(errors ?? {})
    if (!values) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(registerPatient(values))
    if (registerPatient.fulfilled.match(result)) {
      const { id, firstName, lastName } = result.payload
      showToast({
        title: labels.registered.replace('{name}', `${firstName} ${lastName}`),
        variant: 'success',
      })
      router.push(`/${locale}/front-desk/patients/${id}`)
    }
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
    >
      {registerError && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[registerError]}
        </Alert>
      )}
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-1 text-lg font-semibold">{labels.personal}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            name="firstName"
            label={labels.firstName}
            autoComplete="off"
            required
            error={errorOf('firstName')}
          />
          <Input
            name="lastName"
            label={labels.lastName}
            autoComplete="off"
            required
            error={errorOf('lastName')}
          />
        </div>
        <Input
          name="birthDate"
          type="date"
          label={labels.birthDate}
          required
          error={errorOf('birthDate')}
        />
        <Input
          name="phone"
          type="tel"
          label={labels.phone}
          hint={labels.phoneHint}
          autoComplete="off"
          required
          error={errorOf('phone')}
        />
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-1 text-lg font-semibold">{labels.reminders}</legend>
        <Input
          name="contactEmail"
          type="email"
          label={labels.contactEmail}
          hint={labels.contactEmailHint}
          autoComplete="off"
          error={errorOf('contactEmail')}
        />
        <Checkbox name="emailRemindersOptIn" label={labels.emailReminders} />
        <Checkbox name="whatsappOptIn" label={labels.whatsappReminders} />
      </fieldset>
      <div className="flex flex-wrap gap-3">
        {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
        <Button
          type="submit"
          disabled={!hydrated}
          loading={registering}
          loadingLabel={labels.submitting}
        >
          {labels.submit}
        </Button>
        <Link
          href={`/${locale}/front-desk/patients`}
          className={buttonVariants({ variant: 'secondary' })}
        >
          {labels.cancel}
        </Link>
      </div>
    </form>
  )
}
