import Form from 'next/form'
import Link from 'next/link'
import { appointmentTime, calendarDate } from '@/appointments/format'
import { doctorActions, staffActions } from '@/appointments/rules'
import { getAgenda } from '@/appointments/server'
import type { AppointmentPage } from '@/appointments/types'
import { requireSession } from '@/auth/guard'
import { CATALOG_LANGUAGE, getDoctors } from '@/catalog/catalog'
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
import { addDays, clinicDate } from '@/config/clinic'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { AgendaActions } from './agenda-actions'
import { AppointmentStatusBadge } from './appointment-status-badge'

type AgendaDayProps = {
  locale: Locale
  labels: Dictionary['agendaPage']
  statuses: Dictionary['appointmentPage']['statuses']
  // ?date= and ?doctor=
  searchParams: Promise<Record<string, string | string[] | undefined>>
  // The front desk sees every doctor's agenda; a doctor, their own (the API answers only with it)
  role?: 'employee' | 'doctor'
}

// "2026-12-03" when it is a real date: not "2026-13-45", nor "2026-02-31", which Date would move
// to March
const isDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const day = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value)
}

// The agenda of one day at the clinic (today, or the one in the URL), earliest first, with what
// each one may do with every appointment. The front desk sees every doctor's, or one's, and opens
// the patients' files; a doctor sees their own. The day and the doctor are a GET form, so they
// live in the URL. It reads the session and the URL, so the page puts it behind <Suspense>
export async function AgendaDay({
  locale,
  labels,
  statuses,
  searchParams,
  role = 'employee',
}: AgendaDayProps) {
  const frontDesk = role === 'employee'
  const area = frontDesk ? '/front-desk/agenda' : '/doctor/agenda'
  await requireSession({ path: area, roles: [role] })
  const query = await searchParams
  const date = isDate(query.date) ? query.date : clinicDate(new Date())

  // The front desk chooses among the doctors, from the public catalog (null if it failed): the
  // doctor in the URL counts only when it is one of them. A doctor has no choice to make
  const doctors = frontDesk ? await getDoctors() : null
  const doctorId = doctors?.find(({ id }) => id === query.doctor)?.id

  let agenda: AppointmentPage
  try {
    agenda = await getAgenda({ date, doctorId })
  } catch {
    return (
      <Alert variant="warning" title={labels.unavailableTitle}>
        {labels.unavailable}
      </Alert>
    )
  }

  const path = `/${locale}${area}`
  const actionsFor = frontDesk ? staffActions : doctorActions
  const dayHref = (day: string) =>
    `${path}?${new URLSearchParams({ date: day, ...(doctorId && { doctor: doctorId }) })}`
  const catalogLang = locale === CATALOG_LANGUAGE ? undefined : CATALOG_LANGUAGE
  const now = new Date()
  // "1 cita", "3 citas": the plural rules of each language
  const count =
    new Intl.PluralRules(locale).select(agenda.total) === 'one'
      ? labels.results.one
      : labels.results.other.replace('{count}', String(agenda.total))
  const secondary = buttonVariants({ variant: 'secondary', size: 'sm' })

  return (
    <div className="flex flex-col gap-6">
      <Form action={path} className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <Input type="date" name="date" label={labels.dateLabel} defaultValue={date} />
        </div>
        {/* Without the doctors (the API failed for them only), the agenda shows everyone's */}
        {doctors && (
          <div className="w-full sm:w-64">
            <Select name="doctor" label={labels.doctorLabel} defaultValue={doctorId ?? ''}>
              <option value="">{labels.allDoctors}</option>
              {doctors.map(({ id, firstName, lastName }) => (
                <option key={id} value={id}>
                  {firstName} {lastName}
                </option>
              ))}
            </Select>
          </div>
        )}
        {/* A plain <button>: <Button> has a click handler, which a Server Component cannot pass */}
        <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
          {labels.show}
        </button>
      </Form>

      <nav aria-label={labels.days} className="flex flex-wrap gap-3">
        <Link href={dayHref(addDays(date, -1))} className={secondary}>
          {labels.previousDay}
        </Link>
        <Link href={dayHref(addDays(date, 1))} className={secondary}>
          {labels.nextDay}
        </Link>
      </nav>

      {/* A status, so screen readers hear how many there are after each change of day */}
      <p role="status" className="text-sm text-muted-foreground">
        {count}
      </p>
      {agenda.appointments.length === 0 ? (
        <p className="text-muted-foreground">{labels.noAppointments}</p>
      ) : (
        <>
          <Table
            caption={labels.caption.replace('{date}', calendarDate(date, locale))}
            aria-describedby="agenda-time-zone"
          >
            <TableHead>
              <TableRow>
                <TableHeader>{labels.time}</TableHeader>
                <TableHeader>{labels.patient}</TableHeader>
                <TableHeader>{labels.service}</TableHeader>
                <TableHeader>{labels.status}</TableHeader>
                <TableHeader>{labels.actions}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {agenda.appointments.map((appointment) => {
                const { patient, service, doctor } = appointment
                const patientName = `${patient.firstName} ${patient.lastName}`
                return (
                  <TableRow key={appointment.id}>
                    <TableHeader scope="row" className="whitespace-nowrap">
                      {appointmentTime(appointment.startsAt, locale)}
                    </TableHeader>
                    <TableCell>
                      {/* The patient's file is the front desk's */}
                      {frontDesk ? (
                        <Link
                          href={`/${locale}/front-desk/patients/${patient.id}`}
                          className="underline underline-offset-4 hover:text-primary"
                        >
                          {patientName}
                        </Link>
                      ) : (
                        patientName
                      )}
                    </TableCell>
                    <TableCell>
                      <span lang={catalogLang}>{service.name}</span> · {doctor.firstName}{' '}
                      {doctor.lastName}
                    </TableCell>
                    <TableCell>
                      <AppointmentStatusBadge status={appointment.status} labels={statuses} />
                    </TableCell>
                    <TableCell>
                      <AgendaActions
                        appointmentId={appointment.id}
                        patientName={patientName}
                        actions={actionsFor(appointment, now)}
                        labels={labels}
                      />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <p id="agenda-time-zone" className="text-sm text-muted-foreground">
            {labels.timeZoneNote}
          </p>
        </>
      )}
    </div>
  )
}

// aria-busy and a text for screen readers say that the agenda is loading
export function AgendaDayFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-11 w-full sm:w-96" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}
