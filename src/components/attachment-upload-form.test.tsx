import { fetchUploads, type SentUpload } from '@mocks/uploads'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { AttachmentUploadForm } from './attachment-upload-form'

// Outside Next.js there is no router: the test checks that the page reads the files again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const patientId = 'patient-1'
const pdf = new File(['%PDF-1.7'], 'biometria.pdf', { type: 'application/pdf' })

const form = (labels = es.attachments) => (
  <StoreProvider>
    <ToastProvider>
      <AttachmentUploadForm patientId={patientId} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

// The uploads the browser sends (see fetchUploads), and what each one carried
const uploaded = () =>
  fetchUploads(() => HttpResponse.json({ attachment: { id: 'file-1' } }, { status: 201 }))

const fieldsOf = (sent: SentUpload[]) =>
  sent.map(({ path, body }) => ({
    path,
    name: (body.get('file') as File).name,
    category: body.get('category'),
    description: body.get('description'),
  }))

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Subir archivo' }))

describe('AttachmentUploadForm', () => {
  it('asks for a PDF or an image, its type and an optional description', () => {
    render(form())

    const file = screen.getByLabelText(/^Archivo/)
    expect(file).toHaveAttribute('type', 'file')
    expect(file).toHaveAttribute('accept', 'application/pdf,image/jpeg,image/png,image/webp')
    expect(file).toHaveAccessibleDescription('PDF, JPG, PNG o WebP, hasta 10 MB.')
    const category = screen.getByLabelText('Tipo de documento')
    expect(category).toHaveValue('other')
    expect(within(category).getAllByRole('option')).toHaveLength(5)
    expect(screen.getByLabelText('Descripción (opcional)')).toHaveAttribute('maxLength', '500')
  })

  it('uploads the file, says so, clears the form and reads the files again', async () => {
    const user = userEvent.setup()
    const sent = uploaded()
    render(form())

    await user.upload(screen.getByLabelText(/^Archivo/), pdf)
    await user.selectOptions(screen.getByLabelText('Tipo de documento'), 'lab_result')
    await user.type(screen.getByLabelText('Descripción (opcional)'), '  Noviembre  ')
    await submit(user)

    expect(await screen.findByText('Subimos el archivo.')).toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
    expect(fieldsOf(sent)).toEqual([
      {
        path: `/api/patients/${patientId}/attachments`,
        name: 'biometria.pdf',
        category: 'lab_result',
        description: 'Noviembre',
      },
    ])
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('other')
  })

  it('sends no description when there is none', async () => {
    const user = userEvent.setup()
    const sent = uploaded()
    render(form())

    await user.upload(screen.getByLabelText(/^Archivo/), pdf)
    await submit(user)

    await waitFor(() =>
      expect(fieldsOf(sent)).toEqual([
        {
          path: `/api/patients/${patientId}/attachments`,
          name: 'biometria.pdf',
          category: 'other',
          description: null,
        },
      ]),
    )
  })

  it('asks for a file, sends nothing and focuses the field', async () => {
    const user = userEvent.setup()
    const sent = uploaded()
    render(form())

    await submit(user)

    const file = screen.getByLabelText(/^Archivo/)
    expect(file).toHaveAccessibleDescription(
      'Error: Elige un archivo. PDF, JPG, PNG o WebP, hasta 10 MB.',
    )
    expect(file).toHaveFocus()
    expect(sent).toHaveLength(0)
  })

  it('says a file of another type is not taken, before sending it', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const sent = uploaded()
    render(form())

    await user.upload(
      screen.getByLabelText(/^Archivo/),
      new File(['texto'], 'notas.docx', { type: 'application/msword' }),
    )
    await submit(user)

    expect(screen.getByLabelText(/^Archivo/)).toHaveAccessibleDescription(
      'Error: Elige un PDF, JPG, PNG o WebP. PDF, JPG, PNG o WebP, hasta 10 MB.',
    )
    expect(sent).toHaveLength(0)
  })

  it("says so when the API doesn't take the file's content", async () => {
    const user = userEvent.setup()
    fetchUploads(() => HttpResponse.json({ error: 'Unsupported' }, { status: 415 }))
    render(form(en.attachments))

    await user.upload(screen.getByLabelText(/^File/), pdf)
    await user.click(screen.getByRole('button', { name: 'Upload file' }))

    // The toasts have their own alert region: this is the one in the form
    const title = await screen.findByText("We couldn't upload the file")
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      "The file's content is not a PDF, JPG, PNG or WebP.",
    )
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while uploading', async () => {
    const user = userEvent.setup()
    const sent = uploaded()
    render(form())
    await user.upload(screen.getByLabelText(/^Archivo/), pdf)
    const element = screen.getByRole('button', { name: 'Subir archivo' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(within(container).getByRole('button', { name: 'Subir archivo' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
