'use client'

import { useState } from 'react'
import type { AdminDoctor } from '@/admin/types'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { doctorErrorCleared, selectUpdatingDoctorId } from '@/store/admin-doctors-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { DoctorForm } from './doctor-form'
import { DoctorServicesForm } from './doctor-services-form'

type DoctorActionsProps = {
  doctor: AdminDoctor
  services: { id: string; name: string }[]
  lang?: string
  labels: Dictionary['adminDoctorsPage']
}

// The buttons of one doctor: their profile and the services they offer, each in a dialog. The
// account is turned off or on from the users page
export function DoctorActions({ doctor, services, lang, labels }: DoctorActionsProps) {
  const dispatch = useAppDispatch()
  const updatingId = useAppSelector(selectUpdatingDoctorId)
  const [open, setOpen] = useState<'profile' | 'services' | null>(null)
  // One change at a time: the other rows wait
  const busy = updatingId !== null && updatingId !== doctor.id
  const name = `${doctor.firstName} ${doctor.lastName}`

  const openDialog = (which: 'profile' | 'services') => {
    dispatch(doctorErrorCleared())
    setOpen(which)
  }
  const close = () => setOpen(null)

  // "Editar perfil de Ana Garay": the visible text stays short, the name is for screen readers
  const whose = <VisuallyHidden>{labels.ofDoctor.replace('{name}', name)}</VisuallyHidden>

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => openDialog('profile')} disabled={busy}>
        {labels.editProfile} {whose}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => openDialog('services')} disabled={busy}>
        {labels.editServices} {whose}
      </Button>

      <Dialog
        open={open === 'profile'}
        onClose={close}
        title={labels.profileTitle.replace('{name}', name)}
        closeLabel={labels.close}
      >
        {/* Only while open: each time from the doctor as they are now, and one error at a time */}
        {open === 'profile' && <DoctorForm doctor={doctor} labels={labels} onSaved={close} />}
      </Dialog>
      <Dialog
        open={open === 'services'}
        onClose={close}
        title={labels.servicesTitle.replace('{name}', name)}
        closeLabel={labels.close}
      >
        {open === 'services' && (
          <DoctorServicesForm
            doctor={doctor}
            services={services}
            lang={lang}
            labels={labels}
            onSaved={close}
          />
        )}
      </Dialog>
    </div>
  )
}
