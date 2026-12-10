'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { STAFF_ROLES } from '@/admin/types'
import { validateStaffUser, type StaffUserErrors } from '@/admin/user-rules'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { createStaffUser, selectCreateUserError, selectCreatingUser } from '@/store/users-slice'

type StaffUserFormProps = {
  labels: Dictionary['usersPage']
  roles: Dictionary['account']['roles']
}

// A new account for the front desk or the administration, with a first password the
// administrator shares with that person. After creating it the page reads the list again
export function StaffUserForm({ labels, roles }: StaffUserFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const creating = useAppSelector(selectCreatingUser)
  const createError = useAppSelector(selectCreateUserError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<StaffUserErrors>({})

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (creating) return

    const form = event.currentTarget
    const data = new FormData(form)
    const { values, errors: problems } = validateStaffUser({
      email: String(data.get('email')),
      password: String(data.get('password')),
      role: String(data.get('role')),
    })
    setErrors(problems ?? {})
    if (!values) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(createStaffUser(values))
    if (createStaffUser.fulfilled.match(result)) {
      form.reset()
      showToast({ title: labels.created.replace('{email}', values.email), variant: 'success' })
      // Renders the server components again, with the new account in the list
      router.refresh()
    }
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
      {createError && (
        <Alert variant="danger" title={labels.createErrorTitle} announce="assertive">
          {labels.createErrors[createError]}
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="email"
          type="email"
          autoComplete="off"
          label={labels.emailLabel}
          required
          error={errors.email && labels.fieldErrors.email[errors.email]}
        />
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          label={labels.passwordLabel}
          hint={labels.passwordHint}
          required
          error={errors.password && labels.fieldErrors.password[errors.password]}
        />
        <Select name="role" label={labels.roleLabel} defaultValue="employee">
          {STAFF_ROLES.map((role) => (
            <option key={role} value={role}>
              {roles[role]}
            </option>
          ))}
        </Select>
      </div>
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={creating}
        loadingLabel={labels.submitting}
      >
        {labels.submit}
      </Button>
    </form>
  )
}
