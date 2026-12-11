'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { AdminUser } from '@/admin/types'
import { refreshCatalog } from '@/catalog/actions'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  selectUpdateUserError,
  selectUpdatingUserId,
  updateErrorCleared,
  updateUser,
} from '@/store/users-slice'

type UserActionsProps = {
  user: AdminUser
  labels: Dictionary['usersPage']
  roles: Dictionary['account']['roles']
}

// The buttons of one account: another role for a staff account, and turning it off (after
// confirming) or on again. After a change, router.refresh() reads the list again; a doctor's
// account also refreshes the public catalog, which lists only active doctors. Each button
// keeps its place while its text changes, so the focus stays on it
export function UserActions({ user, labels, roles }: UserActionsProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const updatingId = useAppSelector(selectUpdatingUserId)
  const updateError = useAppSelector(selectUpdateUserError)
  const [confirming, setConfirming] = useState(false)
  // One change at a time: only this row shows it, the others wait
  const updating = updatingId === user.id
  const busy = updatingId !== null
  const isStaff = user.role === 'admin' || user.role === 'employee'
  const otherRole = user.role === 'admin' ? 'employee' : 'admin'

  const change = async (changes: { role: 'admin' | 'employee' } | { active: boolean }) => {
    const result = await dispatch(updateUser({ id: user.id, changes }))
    if (updateUser.fulfilled.match(result)) {
      const message =
        'role' in changes
          ? labels.roleChanged.replace('{role}', roles[changes.role])
          : changes.active
            ? labels.activated
            : labels.deactivated
      showToast({ title: message.replace('{email}', user.email), variant: 'success' })
      setConfirming(false)
      // Only their account can change (doctors have no other role)
      if (user.role === 'doctor') await refreshCatalog('doctors')
      router.refresh()
    }
  }

  const openConfirm = () => {
    dispatch(updateErrorCleared())
    setConfirming(true)
  }

  // "Desactivar la cuenta de ana@clinica.mx": the visible text stays short, the email is for
  // screen readers, which may hear the buttons out of their row
  const whose = <VisuallyHidden>{labels.accountOf.replace('{email}', user.email)}</VisuallyHidden>
  const error = updateError?.id === user.id && labels.updateErrors[updateError.reason]

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {isStaff && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => change({ role: otherRole })}
            disabled={busy && !updating}
            loading={updating && !confirming}
            loadingLabel={labels.changingRole}
          >
            {otherRole === 'admin' ? labels.makeAdmin : labels.makeEmployee} {whose}
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={user.active ? openConfirm : () => change({ active: true })}
          disabled={busy && !updating}
        >
          {user.active ? labels.deactivate : labels.activate} {whose}
        </Button>
      </div>
      {/* The error shows where the administrator is: in the dialog while it is open */}
      {error && !confirming && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={labels.deactivateTitle}
        description={labels.deactivateDescription.replace('{email}', user.email)}
        closeLabel={labels.close}
      >
        <div className="flex flex-col gap-4">
          {error && (
            <Alert variant="danger" title={labels.updateErrorTitle} announce="assertive">
              {error}
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {labels.keep}
            </Button>
            <Button
              variant="danger"
              loading={updating}
              loadingLabel={labels.deactivating}
              onClick={() => change({ active: false })}
            >
              {labels.confirmDeactivate}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
