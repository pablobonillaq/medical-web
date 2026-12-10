'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { AdminService } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import {
  selectUpdateServiceError,
  selectUpdatingServiceId,
  serviceErrorCleared,
  updateService,
} from '@/store/admin-services-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { ServiceForm } from './service-form'

type ServiceActionsProps = {
  service: AdminService
  labels: Dictionary['adminServicesPage']
}

// The buttons of one service: change it in a dialog, and stop offering it or offer it again.
// After a change the public catalog is refreshed and the page reads the list again
export function ServiceActions({ service, labels }: ServiceActionsProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const updatingId = useAppSelector(selectUpdatingServiceId)
  const updateError = useAppSelector(selectUpdateServiceError)
  const [editing, setEditing] = useState(false)
  // One change at a time: only this row shows it, the others wait
  const updating = updatingId === service.id
  const busy = updatingId !== null

  const openEdit = () => {
    dispatch(serviceErrorCleared())
    setEditing(true)
  }

  const toggle = async () => {
    const active = !service.active
    const result = await dispatch(updateService({ id: service.id, changes: { active } }))
    if (updateService.fulfilled.match(result)) {
      const message = active ? labels.activated : labels.deactivated
      showToast({ title: message.replace('{name}', service.name), variant: 'success' })
      await refreshCatalog('services')
      router.refresh()
    }
  }

  // "Editar Pediatría": the visible text stays short, the name is for screen readers, which may
  // hear the buttons out of their row
  const which = <VisuallyHidden>{service.name}</VisuallyHidden>

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={openEdit} disabled={busy && !updating}>
          {labels.edit} {which}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={toggle}
          disabled={busy && !updating}
          loading={updating && !editing}
          loadingLabel={labels.saving}
        >
          {service.active ? labels.deactivate : labels.activate} {which}
        </Button>
      </div>
      {/* The error of a change made from the row; the dialog shows its own */}
      {updateError?.id === service.id && !editing && (
        <p role="alert" className="text-sm font-medium text-danger">
          {labels.errors[updateError.reason]}
        </p>
      )}

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title={labels.editTitle.replace('{name}', service.name)}
        closeLabel={labels.close}
      >
        <ServiceForm service={service} labels={labels} onSaved={() => setEditing(false)} />
      </Dialog>
    </div>
  )
}
