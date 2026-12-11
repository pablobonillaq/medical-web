import Form from 'next/form'
import Link from 'next/link'
import { getAuditLog } from '@/admin/audit'
import {
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  auditApiQuery,
  auditFilters,
  auditUrlQuery,
  invalidRange,
  type AuditFilters,
} from '@/admin/audit-filters'
import type { AuditLogEntry, AuditLogPage } from '@/admin/types'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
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
import { getPatient } from '@/patients/patient'
import { Pagination, pageParam } from './pagination'

type AuditLogListProps = {
  locale: Locale
  labels: Dictionary['auditLogPage']
  roles: Dictionary['account']['roles']
  // ?action=, ?resource=, ?from=, ?to=, ?actorId=, ?patientId= and ?page=
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const AUDIT_LOG_PAGE_SIZE = 20

// The patients of a page by id, with their names: the log only has their ids. A patient that
// can't be read stays without a name
async function patientNames(entries: AuditLogEntry[]) {
  const ids = [...new Set(entries.map(({ patientId }) => patientId))]
  const patients = await Promise.all(ids.map((id) => getPatient(id).catch(() => null)))
  return new Map(
    patients.flatMap((patient) =>
      patient ? [[patient.id, `${patient.firstName} ${patient.lastName}`] as const] : [],
    ),
  )
}

// Who opened or changed which medical record, for the administrator, the newest first and page
// by page, with filters in the URL (a GET form, so they work without JavaScript and can be
// shared). It reads the session and the URL, so the page puts it behind <Suspense>
export async function AuditLogList({ locale, labels, roles, searchParams }: AuditLogListProps) {
  await requireSession({ path: '/admin/audit', roles: ['admin'] })
  const query = await searchParams
  const filters = auditFilters(query)
  const page = pageParam(query.page)
  const path = `/${locale}/admin/audit`
  const link = (changes: AuditFilters) => {
    const params = new URLSearchParams(auditUrlQuery(changes)).toString()
    return params ? `${path}?${params}` : path
  }

  const form = (
    <Form action={path} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold tracking-tight">{labels.filtersTitle}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select name="action" label={labels.action} defaultValue={filters.action ?? ''}>
          <option value="">{labels.allActions}</option>
          {AUDIT_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {labels.actionOptions[action]}
            </option>
          ))}
        </Select>
        <Select name="resource" label={labels.resource} defaultValue={filters.resource ?? ''}>
          <option value="">{labels.allResources}</option>
          {AUDIT_RESOURCES.map((resource) => (
            <option key={resource} value={resource}>
              {labels.resourceOptions[resource]}
            </option>
          ))}
        </Select>
        <Input name="from" type="date" label={labels.from} defaultValue={filters.from} />
        <Input
          name="to"
          type="date"
          label={labels.to}
          defaultValue={filters.to}
          error={invalidRange(filters) ? labels.rangeError : undefined}
        />
      </div>
      {/* The person chosen from the table stays chosen while the other filters change */}
      {filters.actorId && <input type="hidden" name="actorId" value={filters.actorId} />}
      {filters.patientId && <input type="hidden" name="patientId" value={filters.patientId} />}
      <div className="flex flex-wrap items-center gap-3">
        {/* A plain <button>: the children of <Form> are rendered from this Server Component,
            which cannot pass the click handler of <Button> */}
        <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
          {labels.filter}
        </button>
        {Object.keys(filters).length > 0 && (
          <Link href={path} className="text-sm underline underline-offset-4 hover:text-primary">
            {labels.clearFilters}
          </Link>
        )}
      </div>
    </Form>
  )

  let log: AuditLogPage
  try {
    log = await getAuditLog({
      ...auditApiQuery(filters),
      page,
      pageSize: AUDIT_LOG_PAGE_SIZE,
    })
  } catch {
    return (
      <div className="flex flex-col gap-8">
        {form}
        <Alert variant="warning" title={labels.unavailableTitle}>
          {labels.unavailable}
        </Alert>
      </div>
    )
  }

  const names = await patientNames(log.entries)
  const actorName = ({ actor }: AuditLogEntry) => actor.name ?? actor.email
  const patientName = ({ patientId }: AuditLogEntry) => names.get(patientId)
  // "26 nov 2026, 9:05": the moment at the clinic, as each language writes it
  const moment = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: CLINIC_TIME_ZONE,
  })
  const [first] = log.entries
  const { actorId, patientId, ...withoutPerson } = filters

  return (
    <div className="flex flex-col gap-8">
      {form}
      <div className="flex flex-col gap-6">
        {/* Who the list is about, when a person was chosen from the table */}
        {actorId && (
          <p className="text-sm">
            {labels.onlyActor.replace('{who}', first ? actorName(first) : labels.someone)}{' '}
            <Link
              href={link({ ...withoutPerson, ...(patientId && { patientId }) })}
              className="underline underline-offset-4 hover:text-primary"
            >
              {labels.removeFilter}
            </Link>
          </p>
        )}
        {patientId && (
          <p className="text-sm">
            {labels.onlyPatient.replace(
              '{who}',
              (first && patientName(first)) || labels.somePatient,
            )}{' '}
            <Link
              href={link({ ...withoutPerson, ...(actorId && { actorId }) })}
              className="underline underline-offset-4 hover:text-primary"
            >
              {labels.removeFilter}
            </Link>
          </p>
        )}
        {log.entries.length === 0 ? (
          <p className="text-muted-foreground">
            {Object.keys(filters).length > 0 ? labels.noMatch : labels.empty}
          </p>
        ) : (
          <>
            <Table caption={labels.caption} aria-describedby="audit-log-time-zone">
              <TableHead>
                <TableRow>
                  <TableHeader>{labels.when}</TableHeader>
                  <TableHeader>{labels.who}</TableHeader>
                  <TableHeader>{labels.what}</TableHeader>
                  <TableHeader>{labels.patient}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {log.entries.map((entry) => {
                  const name = patientName(entry)
                  return (
                    <TableRow key={entry.id}>
                      {/* The moment names the row for screen readers */}
                      <TableHeader scope="row" className="font-normal whitespace-nowrap">
                        <time dateTime={entry.createdAt}>
                          {moment.format(new Date(entry.createdAt))}
                        </time>
                      </TableHeader>
                      <TableCell>
                        <span className="block break-all">{actorName(entry)}</span>
                        <span className="block text-sm text-muted-foreground">
                          {roles[entry.actor.role]}
                          {entry.ip && ` · ${labels.ip.replace('{ip}', entry.ip)}`}
                        </span>
                        {!actorId && (
                          <Link
                            href={link({ ...filters, actorId: entry.actor.id })}
                            className="text-sm underline underline-offset-4 hover:text-primary"
                          >
                            {labels.onlyTheirs}{' '}
                            <VisuallyHidden>
                              {labels.onlyTheirsOf.replace('{name}', actorName(entry))}
                            </VisuallyHidden>
                          </Link>
                        )}
                      </TableCell>
                      {/* A denied attempt stands out; the words already say it */}
                      <TableCell
                        className={
                          entry.action === 'denied' ? 'font-medium text-danger' : undefined
                        }
                      >
                        {labels.actions[entry.action].replace(
                          '{resource}',
                          labels.resources[entry.resource],
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="block">
                          {name ?? (
                            <span className="text-muted-foreground">{labels.unknownPatient}</span>
                          )}
                        </span>
                        {!patientId && (
                          <Link
                            href={link({ ...filters, patientId: entry.patientId })}
                            className="text-sm underline underline-offset-4 hover:text-primary"
                          >
                            {labels.onlyTheirs}{' '}
                            <VisuallyHidden>
                              {labels.onlyTheirsOf.replace('{name}', name ?? labels.unknownPatient)}
                            </VisuallyHidden>
                          </Link>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <p id="audit-log-time-zone" className="text-sm text-muted-foreground">
              {labels.timeZoneNote}
            </p>
          </>
        )}
        <Pagination
          path={path}
          query={auditUrlQuery(filters)}
          label={labels.pagination}
          page={page}
          pageSize={AUDIT_LOG_PAGE_SIZE}
          total={log.total}
          previous={labels.newer}
          next={labels.older}
          pageOf={labels.pageOf}
        />
      </div>
    </div>
  )
}

// aria-busy and a text for screen readers say that the log is loading
export function AuditLogListFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
