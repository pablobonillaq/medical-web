import { getAllServices } from '@/admin/services'
import type { AdminService } from '@/admin/types'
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
import { ServiceActions } from './service-actions'
import { ServiceForm } from './service-form'

type AdminServiceListProps = {
  locale: Locale
  labels: Dictionary['adminServicesPage']
}

// Every service of the clinic for the administrator, also the ones it no longer offers, with the
// buttons to change each one and the form to add more. It reads the session, so the page puts
// it behind <Suspense>
export async function AdminServiceList({ locale, labels }: AdminServiceListProps) {
  await requireSession({ path: '/admin/services', roles: ['admin'] })
  // The catalog is written in Spanish (see catalog.ts): other languages say so with lang
  const lang = locale === CATALOG_LANGUAGE ? undefined : CATALOG_LANGUAGE

  const form = (
    <section aria-labelledby="create-service" className="flex flex-col gap-4">
      <h2 id="create-service" className="text-xl font-semibold tracking-tight">
        {labels.add}
      </h2>
      <ServiceForm labels={labels} />
    </section>
  )

  let services: AdminService[]
  try {
    services = await getAllServices()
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

  return (
    <div className="flex flex-col gap-10">
      {services.length === 0 ? (
        <p className="text-muted-foreground">{labels.empty}</p>
      ) : (
        <Table caption={labels.caption}>
          <TableHead>
            <TableRow>
              <TableHeader>{labels.name}</TableHeader>
              <TableHeader>{labels.duration}</TableHeader>
              <TableHeader>{labels.status}</TableHeader>
              <TableHeader>{labels.actions}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {services.map((service) => (
              <TableRow key={service.id}>
                {/* The name names the row for screen readers */}
                <TableHeader scope="row">
                  <span lang={lang}>{service.name}</span>
                  {service.description && (
                    <p lang={lang} className="mt-1 text-sm font-normal text-muted-foreground">
                      {service.description}
                    </p>
                  )}
                </TableHeader>
                <TableCell className="whitespace-nowrap">
                  {labels.minutes.replace('{minutes}', String(service.durationMinutes))}
                </TableCell>
                <TableCell>
                  <Badge variant={service.active ? 'success' : 'neutral'}>
                    {service.active ? labels.active : labels.inactive}
                  </Badge>
                </TableCell>
                <TableCell>
                  <ServiceActions service={service} labels={labels} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {form}
    </div>
  )
}

// aria-busy and a text for screen readers say that the services are loading
export function AdminServiceListFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
