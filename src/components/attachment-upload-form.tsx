'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { Dictionary } from '@/i18n/dictionaries/es'
import { useFocusFirstInvalid } from '@/lib/use-focus-first-invalid'
import { useHydrated } from '@/lib/use-hydrated'
import { validateFile, type FileError } from '@/medical-records/attachment-rules'
import {
  ALLOWED_FILE_TYPES,
  ATTACHMENT_CATEGORIES,
  MAX_ATTACHMENT_DESCRIPTION,
  type AttachmentCategory,
} from '@/medical-records/types'
import { selectUploadError, selectUploading, uploadAttachment } from '@/store/attachments-slice'
import { useAppDispatch, useAppSelector } from '@/store/hooks'

type AttachmentUploadFormProps = {
  patientId: string
  labels: Dictionary['attachments']
}

// One file for the patient's record, with its type and an optional description. After the
// upload the page reads the files again
export function AttachmentUploadForm({ patientId, labels }: AttachmentUploadFormProps) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const showToast = useToast()
  const uploading = useAppSelector(selectUploading)
  const uploadError = useAppSelector(selectUploadError)
  const hydrated = useHydrated()
  const { formRef, focusFirstInvalid } = useFocusFirstInvalid()
  const [fileError, setFileError] = useState<FileError | null>(null)

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (uploading) return

    const form = event.currentTarget
    const data = new FormData(form)
    // The chosen file, from the input: nothing chosen is no file at all
    const files = (form.elements.namedItem('file') as HTMLInputElement).files as FileList
    const file = files[0] ?? null
    const problem = validateFile(file)
    setFileError(problem)
    if (problem) {
      focusFirstInvalid()
      return
    }

    const result = await dispatch(
      uploadAttachment({
        patientId,
        file: file as File,
        category: data.get('category') as AttachmentCategory,
        description: String(data.get('description')).trim() || undefined,
      }),
    )
    if (uploadAttachment.fulfilled.match(result)) {
      form.reset()
      showToast({ title: labels.uploaded, variant: 'success' })
      // Renders the server components again, with the new file first in the list
      router.refresh()
    }
  }

  return (
    // noValidate and method="post", like the other forms: our messages, and never a GET
    <form
      ref={formRef}
      method="post"
      encType="multipart/form-data"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
    >
      {uploadError && (
        <Alert variant="danger" title={labels.uploadErrorTitle} announce="assertive">
          {labels.uploadErrors[uploadError]}
        </Alert>
      )}
      <Input
        name="file"
        type="file"
        accept={ALLOWED_FILE_TYPES.join(',')}
        label={labels.file}
        hint={labels.fileHint}
        required
        error={fileError && labels.fieldErrors[fileError]}
        className="py-2"
      />
      <div className="sm:w-72">
        <Select name="category" label={labels.category} defaultValue="other">
          {ATTACHMENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {labels.categories[category]}
            </option>
          ))}
        </Select>
      </div>
      <Textarea
        name="description"
        label={labels.description}
        hint={labels.descriptionHint}
        maxLength={MAX_ATTACHMENT_DESCRIPTION}
        rows={2}
      />
      {/* Disabled until React hydrates: before that, the browser would submit the form itself */}
      <Button
        type="submit"
        className="self-start"
        disabled={!hydrated}
        loading={uploading}
        loadingLabel={labels.submitting}
      >
        {labels.submit}
      </Button>
    </form>
  )
}
