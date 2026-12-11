'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { SessionUser } from '@/auth/types'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { selectUnreadTotal } from '@/store/chat-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { selectSigningOut, signOut } from '@/store/session-slice'

type AccountMenuProps = {
  user: SessionUser
  locale: Locale
  labels: Dictionary['account']
}

// Who is signed in, with which role, links to their account and their area (the profile,
// front desk; a doctor's agenda, schedule and time off; the accounts and the services for the
// administration) and the button to sign out
export function AccountMenu({ user, locale, labels }: AccountMenuProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const signingOut = useAppSelector(selectSigningOut)

  // Updated live by chatRealtimeSaga (see ChatConnection)
  const unread = useAppSelector(selectUnreadTotal)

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

  // The link to the chat, with what is unread: "Mensajes 3", and screen readers hear "Mensajes 3
  // sin leer". Spaces as text, inside the link: browsers and tests join the parts the same way
  const messagesLink = (href: string) => (
    <Link href={href} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
      {labels.messages}
      {unread > 0 && (
        <>
          {' '}
          <Badge variant="primary">
            {unread} <VisuallyHidden>{labels.unread}</VisuallyHidden>
          </Badge>
        </>
      )}
    </Link>
  )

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
          {messagesLink(`/${locale}/messages`)}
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
          {messagesLink(`/${locale}/front-desk/messages`)}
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
      {/* The administration: the clinic's accounts, services and doctors, and the access log */}
      {user.role === 'admin' && (
        <>
          <Link
            href={`/${locale}/admin/users`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.users}
          </Link>
          <Link
            href={`/${locale}/admin/services`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.manageServices}
          </Link>
          <Link
            href={`/${locale}/admin/doctors`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.manageDoctors}
          </Link>
          <Link
            href={`/${locale}/admin/audit`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {labels.auditLog}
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
