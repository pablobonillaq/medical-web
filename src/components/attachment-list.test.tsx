import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import type { AttachmentItem } from '@/medical-records/attachment-rules'
import { StoreProvider } from '@/store/store-provider'
import { AttachmentList } from './attachment-list'

// Outside Next.js there is no router: the test checks that the page reads the files again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const patientId = 'patient-1'

// A file from the patient, to review, and the doctor's own, reviewed
const pending: AttachmentItem = {
  id: 'file-2',
  name: 'biometria.pdf',
  details: 'Resultado de laboratorio · 245 kB · miércoles, 2 de diciembre de 2026',
  uploadedBy: 'Subido por Paciente',
  description: 'Biometría hemática de noviembre',
  status: 'pending_review',
  voided: null,
  downloadHref: '/api/patients/patient-1/attachments/file-2/download',
  canReview: true,
  canVoid: true,
}
const reviewed: AttachmentItem = {
  ...pending,
  id: 'file-1',
  name: 'ultrasonido.png',
  description: null,
  status: 'reviewed',
  canReview: false,
}

const list = (items = [pending, reviewed], labels = es.attachments, none = labels.none) => (
  <StoreProvider>
    <ToastProvider>
      <AttachmentList patientId={patientId} items={items} none={none} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

const openVoid = async (user: ReturnType<typeof userEvent.setup>, item = pending) => {
  await user.click(screen.getByRole('button', { name: `Anular ${item.name}` }))
  return screen.getByRole('dialog', { name: 'Anular el archivo' })
}

describe('AttachmentList', () => {
  it('shows each file: what it is, who uploaded it, its status and a link to download it', () => {
    render(list())

    const [first, second] = screen.getAllByRole('listitem')
    expect(first).toHaveTextContent('biometria.pdf')
    expect(first).toHaveTextContent('Por revisar')
    expect(first).toHaveTextContent(pending.details)
    expect(first).toHaveTextContent('Subido por Paciente')
    expect(first).toHaveTextContent('Biometría hemática de noviembre')
    const download = within(first).getByRole('link', { name: 'Descargar biometria.pdf' })
    expect(download).toHaveAttribute('href', pending.downloadHref)
    expect(download).toHaveAttribute('download')
    expect(second).toHaveTextContent('Revisado')
    expect(within(second).queryByRole('button', { name: /^Marcar/ })).not.toBeInTheDocument()
  })

  it('shows why a file was voided, and nothing to do for who may only upload', () => {
    render(
      list([
        {
          ...pending,
          status: 'voided',
          voided: 'Motivo de la anulación: Es de otro paciente',
          downloadHref: null,
          canReview: false,
          canVoid: false,
        },
      ]),
    )

    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('Anulado')
    expect(item).toHaveTextContent('Motivo de la anulación: Es de otro paciente')
    expect(within(item).queryByRole('link')).not.toBeInTheDocument()
    expect(within(item).queryByRole('button')).not.toBeInTheDocument()
  })

  it('says so when there are no files', () => {
    render(list([], es.attachments, es.attachments.noneFrontDesk))

    expect(
      screen.getByText('Recepción no ha subido archivos de este paciente.'),
    ).toBeInTheDocument()
  })

  it('marks a file as reviewed, says so and reads the files again', async () => {
    const user = userEvent.setup()
    let asked: string | undefined
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/review', ({ request }) => {
        asked = new URL(request.url).pathname
        return HttpResponse.json({ attachment: { id: 'file-2' } })
      }),
    )
    render(list())

    await user.click(screen.getByRole('button', { name: 'Marcar como revisado biometria.pdf' }))

    expect(await screen.findByText('Marcamos el archivo como revisado.')).toBeInTheDocument()
    expect(asked).toBe('/api/patients/patient-1/attachments/file-2/review')
    expect(router.refresh).toHaveBeenCalled()
  })

  it('reads the files again when someone already reviewed it, and says so', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/review', () =>
        HttpResponse.json({ error: 'Conflict' }, { status: 409 }),
      ),
    )
    render(list())

    await user.click(screen.getByRole('button', { name: 'Marcar como revisado biometria.pdf' }))

    // The toasts have their own alert region: this is the one above the list
    const title = await screen.findByText('No pudimos cambiar el archivo')
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      'Alguien ya lo cambió. Esta es la lista de ahora.',
    )
    expect(router.refresh).toHaveBeenCalled()
  })

  it('voids a file with a reason, after a dialog', async () => {
    const user = userEvent.setup()
    let sent: unknown
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/void', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ attachment: { id: 'file-2' } })
      }),
    )
    render(list())

    const dialog = await openVoid(user)
    expect(dialog).toHaveAccessibleDescription(
      'biometria.pdf. Queda en el expediente, oculto para el paciente, con el motivo.',
    )
    await user.type(within(dialog).getByLabelText(/^Motivo/), ' Es de otro paciente ')
    await user.click(within(dialog).getByRole('button', { name: 'Anular archivo' }))

    expect(await screen.findByText('Anulamos el archivo.')).toBeInTheDocument()
    expect(sent).toEqual({ reason: 'Es de otro paciente' })
    expect(router.refresh).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks for a reason of at least 3 characters, and starts over for the next file', async () => {
    const user = userEvent.setup()
    render(list())

    const dialog = await openVoid(user)
    await user.type(within(dialog).getByLabelText(/^Motivo/), 'no')
    await user.click(within(dialog).getByRole('button', { name: 'Anular archivo' }))

    const reason = within(dialog).getByLabelText(/^Motivo/)
    expect(reason).toHaveAccessibleDescription(
      'Error: Escribe el motivo, de al menos 3 caracteres. Al menos 3 caracteres.',
    )
    expect(reason).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: 'Conservarlo' }))
    await openVoid(user, reviewed)
    expect(within(dialog).getByLabelText(/^Motivo/)).toHaveValue('')
    expect(within(dialog).getByLabelText(/^Motivo/)).not.toHaveAttribute('aria-invalid')
  })

  it('says so in the dialog when the doctor may not void it', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/void', () =>
        HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
      ),
    )
    render(list([pending], en.attachments))

    await user.click(screen.getByRole('button', { name: 'Void biometria.pdf' }))
    const dialog = screen.getByRole('dialog', { name: 'Void the file' })
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Wrong patient')
    await user.click(within(dialog).getByRole('button', { name: 'Void file' }))

    expect(await within(dialog).findByText("We couldn't change the file")).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      'Only the doctor who treats the patient can review or void files.',
    )
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('voids only once, however many times the reason is sent while voiding', async () => {
    const user = userEvent.setup()
    let requests = 0
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/void', () => {
        requests += 1
        return HttpResponse.json({ attachment: { id: 'file-2' } })
      }),
    )
    render(list())

    const dialog = await openVoid(user)
    await user.type(within(dialog).getByLabelText(/^Motivo/), 'Es de otro paciente')
    const form = within(dialog).getByRole('button', { name: 'Anular archivo' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(requests).toBe(1)
  })
})
