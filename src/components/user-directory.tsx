import Link from 'next/link'
import type { AdminUser } from '@/admin/types'
import { getUsers } from '@/admin/users'
import { requireSession } from '@/auth/guard'
import type { Role } from '@/auth/types'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { CLINIC_TIME_ZONE } from '@/config/clinic'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { Pagination, pageParam } from './pagination'
import { StaffUserForm } from './staff-user-form'
import { UserActions } from './user-actions'

type UserDirectoryProps = {
  locale: Locale
  labels: Dictionary['usersPage']
  roles: Dictionary['account']['roles']
  // ?role= and ?page=
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const USERS_PAGE_SIZE = 20

const FILTERS = ['all', 'employee', 'admin', 'doctor', 'patient'] as const
type UserFilter = (typeof FILTERS)[number]

// ?role= as a filter: one role, or every account
const filterParam = (value: string | string[] | undefined): UserFilter =>
  FILTERS.find((filter) => filter !== 'all' && filter === value) ?? 'all'

// The clinic's accounts for the administrator, the newest first: one role or all of them, in the
// URL, page by page (the API sends them all), with the buttons to change each one and the form
// to create staff accounts. It reads the session and the URL, so the page puts it behind
// <Suspense>
export async function UserDirectory({ locale, labels, roles, searchParams }: UserDirectoryProps) {
  const { user: me } = await requireSession({ path: '/admin/users', roles: ['admin'] })
  const query = await searchParams
  const filter = filterParam(query.role)
  const page = pageParam(query.page)
  const path = `/${locale}/admin/users`

  const filters = (
    <nav aria-label={labels.filtersLabel} className="flex flex-wrap gap-2">
      {FILTERS.map((option) => (
        <Link
          key={option}
          href={option === 'all' ? path : `${path}?role=${option}`}
          aria-current={option === filter ? 'page' : undefined}
          className={buttonVariants({
            variant: option === filter ? 'primary' : 'secondary',
            size: 'sm',
          })}
        >
          {labels.filters[option]}
        </Link>
      ))}
    </nav>
  )
  const form = (
    <section aria-labelledby="create-user" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="create-user" className="text-xl font-semibold tracking-tight">
          {labels.create}
        </h2>
        <p className="text-sm text-muted-foreground">{labels.createIntro}</p>
      </div>
      <StaffUserForm labels={labels} roles={roles} />
    </section>
  )

  let users: AdminUser[]
  try {
    users = await getUsers(filter === 'all' ? undefined : (filter as Role))
  } catch {
    return (
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-6">
          {filters}
          <Alert variant="warning" title={labels.unavailableTitle}>
            {labels.unavailable}
          </Alert>
        </div>
        {form}
      </div>
    )
  }

  const shown = users.slice((page - 1) * USERS_PAGE_SIZE, page * USERS_PAGE_SIZE)
  const createdAt = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: CLINIC_TIME_ZONE,
  })

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-6">
        {filters}
        {shown.length === 0 ? (
          <p className="text-muted-foreground">{labels.empty}</p>
        ) : (
          <Table caption={labels.captions[filter]}>
            <TableHead>
              <TableRow>
                <TableHeader>{labels.email}</TableHeader>
                <TableHeader>{labels.role}</TableHeader>
                <TableHeader>{labels.status}</TableHeader>
                <TableHeader>{labels.createdAt}</TableHeader>
                <TableHeader>{labels.actions}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((user) => (
                <TableRow key={user.id}>
                  {/* The email names the row for screen readers */}
                  <TableHeader scope="row" className="break-all">
                    {user.email}
                  </TableHeader>
                  <TableCell>{roles[user.role]}</TableCell>
                  <TableCell>
                    <Badge variant={user.active ? 'success' : 'neutral'}>
                      {user.active ? labels.active : labels.inactive}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {createdAt.format(new Date(user.createdAt))}
                  </TableCell>
                  <TableCell>
                    {/* The API does not let administrators change their own account */}
                    {user.id === me.id ? (
                      <span className="text-sm text-muted-foreground">{labels.you}</span>
                    ) : (
                      <UserActions user={user} labels={labels} roles={roles} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination
          path={path}
          query={filter === 'all' ? undefined : { role: filter }}
          label={labels.pagination}
          page={page}
          pageSize={USERS_PAGE_SIZE}
          total={users.length}
          previous={labels.previous}
          next={labels.next}
          pageOf={labels.pageOf}
        />
      </div>
      {form}
    </div>
  )
}

// aria-busy and a text for screen readers say that the accounts are loading
export function UserDirectoryFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
