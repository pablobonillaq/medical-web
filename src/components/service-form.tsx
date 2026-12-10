'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { MAX_SERVICE_DESCRIPTION, validateService, type ServiceErrors } from '@/admin/service-rules'
import type { AdminService } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import {
  createService,
  selectCreateServiceError,
  selectCreatingService,
  selectUpdateServiceError,
  selectUpdatingServiceId,
  updateService,
} from '@/store/admin-services-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type ServiceFormProps = {
  // The service to change; without one, the form creates a new service
  service?: AdminService
  labels: Dictionary['adminServicesPage']
  // After saving a change (the dialog that holds the form closes)
  onSaved?: () => void
}

// A service's name, description and duration: a new one, or the changes to one. After saving,
// the public catalog is refreshed and the page reads the list again
export function ServiceForm({ service, labels, onSaved }: ServiceFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const creating = useAppSelector(selectCreatingService)
  const createError = useAppSelector(selectCreateServiceError)
  const updatingId = useAppSelector(selectUpdatingServiceId)
  const updateError = useAppSelector(selectUpdateServiceError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [errors, setErrors] = useState<ServiceErrors>({})
  const saving = service ? updatingId === service.id : creating
  const error = service ? updateError?.id === service.id && updateError.reason : createError

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    const data = new FormData(form)
    const { values, errors: problems } = validateService({
      name: String(data.get('name')),
      description: String(data.get('description')),
      durationMinutes: String(data.get('durationMinutes')),
    })
    setErrors(problems ?? {})
    if (!values) {
      focusFirstInvalid()
      return
    }

    const result = await (service
      ? dispatch(updateService({ id: service.id, changes: values }))
      : dispatch(createService(values)))
    // Not saved: the form says why (see error)
    if (result.meta.requestStatus !== 'fulfilled') return

    if (!service) form.reset()
    const message = service ? labels.saved : labels.created
    showToast({ title: message.replace('{name}', values.name), variant: 'success' })
    // The public pages show the change at once, and this page reads the list again
    await refreshCatalog('services')
    router.refresh()
    onSaved?.()
  }

  const fieldError = <Field extends keyof ServiceErrors>(field: Field) => {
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
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Input
          name="name"
          label={labels.nameLabel}
          required
          maxLength={100}
          defaultValue={service?.name}
          error={fieldError('name')}
        />
        <Input
          name="durationMinutes"
          type="number"
          inputMode="numeric"
          min={5}
          max={480}
          step={5}
          label={labels.durationLabel}
          hint={labels.durationHint}
          required
          defaultValue={service?.durationMinutes}
          error={fieldError('durationMinutes')}
        />
      </div>
      <Textarea
        name="description"
        label={labels.descriptionLabel}
        hint={labels.descriptionHint}
        maxLength={MAX_SERVICE_DESCRIPTION}
        rows={3}
        defaultValue={service?.description ?? ''}
        error={fieldError('description')}
      />
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={saving}
        loadingLabel={labels.saving}
      >
        {service ? labels.save : labels.create}
      </Button>
    </form>
  )
}
