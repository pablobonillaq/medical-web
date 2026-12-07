import Link from 'next/link'
import { requireSession } from '@/auth/guard'
import { Alert } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { attachmentItems } from '@/medical-records/attachment-rules'
import { getAttachments } from '@/medical-records/attachments'
import type { AttachmentPage } from '@/medical-records/types'
import { getMyProfile } from '@/patients/profile'
import { AttachmentList } from './attachment-list'
import { AttachmentUploadForm } from './attachment-upload-form'
import { Pagination, pageParam } from './pagination'

type MyFilesProps = {
  locale: Locale
  labels: Dictionary['myFilesPage']
  files: Dictionary['attachments']
  roles: Dictionary['account']['roles']
  // ?page=
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const MY_FILES_PAGE_SIZE = 10

// The signed-in patient's files: to upload one for their doctor to review, and the ones of their
// record (not the voided ones), to download. It reads the session and the URL, so the page puts
// it behind <Suspense>
export async function MyFiles({ locale, labels, files, roles, searchParams }: MyFilesProps) {
  await requireSession({ path: '/profile/files', roles: ['patient'] })
  const page = pageParam((await searchParams).page)

  let patientId: string
  let attachments: AttachmentPage
  try {
    ;({ id: patientId } = await getMyProfile())
    attachments = await getAttachments(patientId, { page, pageSize: MY_FILES_PAGE_SIZE })
  } catch {
    return (
      <Alert variant="warning" title={labels.unavailableTitle}>
        {labels.unavailable}
      </Alert>
    )
  }
  const heading = 'text-xl font-semibold tracking-tight'

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="my-files-upload" className="flex flex-col gap-4">
        <h2 id="my-files-upload" className={heading}>
          {files.upload}
        </h2>
        <p className="text-muted-foreground">{files.introPatient}</p>
        <AttachmentUploadForm patientId={patientId} labels={files} />
      </section>
      <section aria-labelledby="my-files-list" className="flex flex-col gap-4">
        <h2 id="my-files-list" className={heading}>
          {files.list}
        </h2>
        <AttachmentList
          patientId={patientId}
          items={attachmentItems(attachments.attachments, {
            locale,
            labels: files,
            roles,
            viewer: 'patient',
          })}
          none={files.none}
          labels={files}
        />
        <Pagination
          path={`/${locale}/profile/files`}
          label={files.pagination}
          page={page}
          pageSize={MY_FILES_PAGE_SIZE}
          total={attachments.total}
          previous={files.newer}
          next={files.older}
          pageOf={files.pageOf}
        />
      </section>
      <Link
        href={`/${locale}/profile`}
        className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
      >
        {labels.back}
      </Link>
    </div>
  )
}

// aria-busy and a text for screen readers say that the files are loading
export function MyFilesFallback({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  )
}
