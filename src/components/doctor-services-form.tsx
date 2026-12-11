'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent } from 'react'
import type { AdminDoctor } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useHydrated } from '@/lib/use-hydrated'
import {
  selectUpdateDoctorError,
  selectUpdatingDoctorId,
  setDoctorServices,
} from '@/store/admin-doctors-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type DoctorServicesFormProps = {
  doctor: AdminDoctor
  // The services the clinic offers: only those can be chosen (the API refuses the others)
  services: { id: string; name: string }[]
  // The catalog's language, when the page is in another one
  lang?: string
  labels: Dictionary['adminDoctorsPage']
  onSaved?: () => void
}

// The services a doctor offers, as checkboxes, saved all at once. After saving, the public
// catalog is refreshed and the page reads the list again
export function DoctorServicesForm({
  doctor,
  services,
  lang,
  labels,
  onSaved,
}: DoctorServicesFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const updatingId = useAppSelector(selectUpdatingDoctorId)
  const updateError = useAppSelector(selectUpdateDoctorError)
  const hydrated = useHydrated()
  const saving = updatingId === doctor.id
  const offered = new Set(doctor.services.map(({ id }) => id))
  const name = `${doctor.firstName} ${doctor.lastName}`

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const serviceIds = new FormData(event.currentTarget).getAll('serviceIds').map(String)
    const result = await dispatch(setDoctorServices({ id: doctor.id, serviceIds }))
    if (!setDoctorServices.fulfilled.match(result)) return

    showToast({ title: labels.servicesSaved.replace('{name}', name), variant: 'success' })
    await refreshCatalog('doctors')
    router.refresh()
    onSaved?.()
  }

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {updateError?.id === doctor.id && (
        <Alert variant="danger" title={labels.errorTitle} announce="assertive">
          {labels.errors[updateError.reason]}
        </Alert>
      )}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">
          {labels.servicesLegend.replace('{name}', name)}
        </legend>
        {services.map((service) => (
          <Checkbox
            key={service.id}
            name="serviceIds"
            value={service.id}
            defaultChecked={offered.has(service.id)}
            label={<span lang={lang}>{service.name}</span>}
          />
        ))}
      </fieldset>
      <p className="text-sm text-muted-foreground">{labels.servicesHint}</p>
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={saving}
        loadingLabel={labels.saving}
      >
        {labels.saveServices}
      </Button>
    </form>
  )
}
