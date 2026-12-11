import Link from 'next/link'
import { getAllDoctors } from '@/admin/doctors'
import { getAllServices } from '@/admin/services'
import type { AdminDoctor, AdminService } from '@/admin/types'
import { requireSession } from '@/auth/guard'
import { CATALOG_LANGUAGE } from '@/catalog/catalog'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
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
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { DoctorActions } from './doctor-actions'
import { DoctorForm } from './doctor-form'

type AdminDoctorListProps = {
  locale: Locale
  labels: Dictionary['adminDoctorsPage']
}

// The clinic's doctors for the administrator, also those whose account is turned off, with their
// license number, services and account, the buttons to change each one and the form to add
// more. It reads the session, so the page puts it behind <Suspense>
export async function AdminDoctorList({ locale, labels }: AdminDoctorListProps) {
  await requireSession({ path: '/admin/doctors', roles: ['admin'] })
  // The catalog is written in Spanish (see catalog.ts): other languages say so with lang
  const lang = locale === CATALOG_LANGUAGE ? undefined : CATALOG_LANGUAGE

  const form = (
    <section aria-labelledby="create-doctor" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="create-doctor" className="text-xl font-semibold tracking-tight">
          {labels.add}
        </h2>
        <p className="text-sm text-muted-foreground">{labels.addIntro}</p>
      </div>
      <DoctorForm labels={labels} />
    </section>
  )

  let doctors: AdminDoctor[]
  let services: AdminService[]
  try {
    ;[doctors, services] = await Promise.all([getAllDoctors(), getAllServices()])
  } catch {
    return (
      <div className="flex flex-col gap-10">
        <Alert variant="warning" title={labels.unavailableTitle}>
          {labels.unavailable}
        </Alert>
        {form}
      </div>
    )
  }
  // Only the services the clinic offers can be given to a doctor
  const offered = services.filter(({ active }) => active).map(({ id, name }) => ({ id, name }))

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {labels.accountsNote}{' '}
          <Link
            href={`/${locale}/admin/users?role=doctor`}
            className="underline underline-offset-4 hover:text-primary"
          >
            {labels.accountsLink}
          </Link>
        </p>
        {doctors.length === 0 ? (
          <p className="text-muted-foreground">{labels.empty}</p>
        ) : (
          <Table caption={labels.caption}>
            <TableHead>
              <TableRow>
                <TableHeader>{labels.doctor}</TableHeader>
                <TableHeader>{labels.license}</TableHeader>
                <TableHeader>{labels.services}</TableHeader>
                <TableHeader>{labels.account}</TableHeader>
                <TableHeader>{labels.actions}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {doctors.map((doctor) => (
                <TableRow key={doctor.id}>
                  {/* The name names the row for screen readers */}
                  <TableHeader scope="row">
                    {doctor.firstName} {doctor.lastName}
                    <p lang={lang} className="mt-1 text-sm font-normal text-muted-foreground">
                      {doctor.specialty}
                    </p>
                  </TableHeader>
                  <TableCell className="whitespace-nowrap">{doctor.licenseNumber}</TableCell>
                  <TableCell lang={lang}>
                    {doctor.services.length === 0
                      ? labels.noServices
                      : doctor.services.map(({ name }) => name).join(', ')}
                  </TableCell>
                  <TableCell>
                    <span className="block break-all">{doctor.email}</span>
                    <Badge variant={doctor.active ? 'success' : 'neutral'} className="mt-1">
                      {doctor.active ? labels.active : labels.inactive}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DoctorActions doctor={doctor} services={offered} lang={lang} labels={labels} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {form}
    </div>
  )
}

// aria-busy and a text for screen readers say that the doctors are loading
export function AdminDoctorListFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
