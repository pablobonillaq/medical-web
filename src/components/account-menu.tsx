'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { SessionUser } from '@/auth/types'
import { Button, buttonVariants } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { selectSigningOut, signOut } from '@/store/session-slice'

type AccountMenuProps = {
  user: SessionUser
  locale: Locale
  labels: Dictionary['account']
}

// Who is signed in, with which role, links to their account and their area (the profile,
// appointments and messages of patients; the agenda, the patients and the messages of the
// front desk; a doctor's agenda, schedule and time off) and the button to sign out
export function AccountMenu({ user, locale, labels }: AccountMenuProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const signingOut = useAppSelector(selectSigningOut)

  const onSignOut = async () => {
    const result = await dispatch(signOut())
    if (signOut.fulfilled.match(result)) {
      // To the home page; refresh() renders the server components again, now without a session
      router.replace(`/${locale}`)
      router.refresh()
    } else {
      showToast({ title: labels.signOutFailed, variant: 'danger' })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm">
        <VisuallyHidden>{labels.signedInAs} </VisuallyHidden>
        <span className="font-medium">{user.email}</span>
        <span className="text-muted-foreground"> · {labels.roles[user.role]}</span>
      </p>
      <Link
        href={`/${locale}/account`}
        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
      >
        {labels.myAccount}
      </Link>
      {/* The patient area: their profile, their appointments (where they also book) and their
          chat with the front desk */}
      {user.role === 'patient' && (
        <>
          <Link
            href={`/${locale}/profile`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.myProfile}
          </Link>
          <Link
            href={`/${locale}/appointments`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.myAppointments}
          </Link>
          <Link
            href={`/${locale}/messages`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.messages}
          </Link>
        </>
      )}
      {/* The front desk area: the day's agenda, the patients and their messages */}
      {user.role === 'employee' && (
        <>
          <Link
            href={`/${locale}/front-desk/agenda`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.agenda}
          </Link>
          <Link
            href={`/${locale}/front-desk/patients`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.patients}
          </Link>
          <Link
            href={`/${locale}/front-desk/messages`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.messages}
          </Link>
        </>
      )}
      {/* The doctor's area: their agenda, weekly schedule and time off */}
      {user.role === 'doctor' && (
        <>
          <Link
            href={`/${locale}/doctor/agenda`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.myAgenda}
          </Link>
          <Link
            href={`/${locale}/doctor/schedule`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.mySchedule}
          </Link>
          <Link
            href={`/${locale}/doctor/time-off`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.myTimeOff}
          </Link>
        </>
      )}
      <Button
        variant="secondary"
        size="sm"
        loading={signingOut}
        loadingLabel={labels.signingOut}
        onClick={onSignOut}
      >
        {labels.signOut}
      </Button>
    </div>
  )
}
