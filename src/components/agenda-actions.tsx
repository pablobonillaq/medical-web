'use client'

import { useRouter } from 'next/navigation'
import type { StaffActions } from '@/appointments/rules'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import {
  selectAgendaChangeError,
  selectChangingId,
  setAppointmentStatus,
  type AgendaStatus,
} from '@/store/agenda-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type AgendaActionsProps = {
  appointmentId: string
  // "Elena Quiroga": every button says whose appointment it changes
  patientName: string
  // What the front desk may do now (see staffActions), decided on the server
  actions: StaffActions
  labels: Dictionary['agendaPage']
}

// The buttons of one row of the agenda. After a change, router.refresh() reads the agenda again,
// so the status and the buttons show what the API has
export function AgendaActions({ appointmentId, patientName, actions, labels }: AgendaActionsProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const changingId = useAppSelector(selectChangingId)
  const changeError = useAppSelector(selectAgendaChangeError)
  // One change at a time: only this row shows it, the others wait
  const changing = changingId === appointmentId
  const busy = changingId !== null

  const change = async (status: AgendaStatus) => {
    const result = await dispatch(setAppointmentStatus({ id: appointmentId, status }))
    if (setAppointmentStatus.fulfilled.match(result)) {
      const message = status === 'confirmed' ? labels.confirmed : labels.recorded
      showToast({ title: message.replace('{name}', patientName), variant: 'success' })
    }
    // On success, and also when the appointment changed elsewhere (409): show what the API has
    if (setAppointmentStatus.fulfilled.match(result) || result.payload === 'alreadyChanged') {
      router.refresh()
    }
  }

  // "Confirmar la cita de Elena Quiroga": the visible text stays short, the name is for screen
  // readers, which may hear the buttons out of their row
  const whose = (
    <VisuallyHidden>{labels.appointmentOf.replace('{name}', patientName)}</VisuallyHidden>
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {actions.canConfirm && (
          <Button
            size="sm"
            onClick={() => change('confirmed')}
            disabled={busy && !changing}
            loading={changing}
            loadingLabel={labels.confirming}
          >
            {labels.confirm} {whose}
          </Button>
        )}
        {actions.canRecordAttendance && (
          <>
            <Button
              size="sm"
              onClick={() => change('completed')}
              disabled={busy && !changing}
              loading={changing}
              loadingLabel={labels.saving}
            >
              {labels.attended} {whose}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => change('no_show')}
              disabled={busy && !changing}
              loading={changing}
              loadingLabel={labels.saving}
            >
              {labels.missed} {whose}
            </Button>
          </>
        )}
      </div>
      {changeError?.id === appointmentId && (
        <p role="alert" className="text-sm font-medium text-danger">
          {labels.errors[changeError.reason]}
        </p>
      )}
    </div>
  )
}
