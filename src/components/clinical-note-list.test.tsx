import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { ClinicalNoteList, type NoteItem } from './clinical-note-list'

// Outside Next.js there is no router: the test checks that the page reads the notes again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const patientId = 'patient-1'

// Ana Garay's own note, never corrected
const own: NoteItem = {
  id: 'note-3',
  date: 'martes, 1 de diciembre de 2026, 11:10',
  author: 'Ana Garay, Medicina general',
  appointment: null,
  current: {
    subjective: 'Tos seca de tres días.\nSin fiebre.',
    objective: null,
    assessment: 'Probable rinitis alérgica.',
    plan: 'Loratadina 10 mg.',
  },
  corrected: null,
  earlier: [],
  canAmend: true,
}

// Another doctor's note of an appointment, corrected once
const others: NoteItem = {
  id: 'note-1',
  date: 'jueves, 26 de noviembre de 2026, 9:40',
  author: 'Luis Ruiz, Radiología',
  appointment: 'De la cita del jueves, 26 de noviembre de 2026, 9:00.',
  current: {
    subjective: 'Dolor abdominal leve.',
    objective: 'Ultrasonido sin hallazgos.',
    assessment: 'Estudio normal.',
    plan: 'Control en 12 meses.',
  },
  corrected:
    'Corregida el viernes, 27 de noviembre de 2026, 10:00. Motivo: El control es en 12 meses',
  earlier: [
    {
      id: 'note-1',
      heading: 'Original del jueves, 26 de noviembre de 2026, 9:40',
      soap: {
        subjective: 'Dolor abdominal leve.',
        objective: 'Ultrasonido sin hallazgos.',
        assessment: 'Estudio normal.',
        plan: 'Control en 6 meses.',
      },
    },
  ],
  canAmend: false,
}

const list = (notes = [own, others], labels = es.clinicalNotes) => (
  <StoreProvider>
    <ToastProvider>
      <ClinicalNoteList patientId={patientId} notes={notes} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

const openAmend = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: `Corregir la nota del ${own.date}` }))
  return screen.getByRole('dialog', { name: 'Corregir la nota' })
}

// The term and its description in a version of a note
const part = (container: HTMLElement, term: string) =>
  within(container).getByText(term).nextElementSibling

describe('ClinicalNoteList', () => {
  it('shows each note, the newest first, with its author and appointment', () => {
    render(list())

    const [first, second] = screen.getAllByRole('article')
    expect(first).toHaveAccessibleName(own.date)
    expect(first).toHaveTextContent('Ana Garay, Medicina general')
    expect(part(first, 'Subjetivo')).toHaveTextContent('Tos seca de tres días. Sin fiebre.')
    expect(part(first, 'Plan')).toHaveTextContent('Loratadina 10 mg.')
    // No objective findings: the part is left out
    expect(within(first).queryByText('Objetivo')).not.toBeInTheDocument()
    expect(second).toHaveTextContent('De la cita del jueves, 26 de noviembre de 2026, 9:00.')
  })

  it('shows the current version of a corrected note, and the earlier ones on demand', async () => {
    const user = userEvent.setup()
    render(list())

    const second = screen.getAllByRole('article')[1]
    expect(second).toHaveTextContent(others.corrected!)
    const [current] = within(second).getAllByText('Plan')
    expect(current.nextElementSibling).toHaveTextContent('Control en 12 meses.')
    const earlier = within(second).getByText('Versiones anteriores (1)')
    await user.click(earlier)
    expect(
      within(second).getByText('Original del jueves, 26 de noviembre de 2026, 9:40'),
    ).toBeVisible()
    expect(within(second).getByText('Control en 6 meses.')).toBeInTheDocument()
    // Only who wrote it corrects it
    expect(within(second).queryByRole('button')).not.toBeInTheDocument()
  })

  it('says so when there are no notes', () => {
    render(list([]))

    expect(screen.getByText('Todavía no hay notas clínicas.')).toBeInTheDocument()
  })

  it('corrects a note from its current version, with a reason, and reads the notes again', async () => {
    const user = userEvent.setup()
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ note: { id: 'note-4' } }, { status: 201 })
      }),
    )
    render(list())

    const dialog = await openAmend(user)
    expect(dialog).toHaveAccessibleDescription(
      `La nota del ${own.date} no cambia: la corrección se guarda junto a ella, con su motivo.`,
    )
    const plan = within(dialog).getByLabelText(/^Plan/)
    expect(plan).toHaveValue('Loratadina 10 mg.')
    await user.clear(plan)
    await user.type(plan, 'Loratadina 5 mg.')
    await user.type(within(dialog).getByLabelText(/^Motivo de la corrección/), 'Dosis')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }))

    expect(await screen.findByText('Guardamos la corrección.')).toBeInTheDocument()
    expect(sent).toEqual({
      url: '/api/patients/patient-1/notes/note-3/amendments',
      body: {
        subjective: 'Tos seca de tres días.\nSin fiebre.',
        objective: null,
        assessment: 'Probable rinitis alérgica.',
        plan: 'Loratadina 5 mg.',
        reason: 'Dosis',
      },
    })
    expect(router.refresh).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks for the reason and what is missing, and sends nothing', async () => {
    const user = userEvent.setup()
    let asked = false
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', () => {
        asked = true
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    render(list())

    const dialog = await openAmend(user)
    await user.clear(within(dialog).getByLabelText(/^Evaluación/))
    await user.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }))

    expect(within(dialog).getByLabelText(/^Evaluación/)).toHaveFocus()
    expect(within(dialog).getByLabelText(/^Motivo de la corrección/)).toHaveAccessibleDescription(
      'Error: Escribe por qué corriges la nota. Hasta 500 caracteres.',
    )
    expect(asked).toBe(false)
  })

  it('says so in the dialog when the doctor may not correct it, and starts over the next time', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', () =>
        HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
      ),
    )
    render(list([own], en.clinicalNotes))

    await user.click(screen.getByRole('button', { name: `Correct the note from ${own.date}` }))
    const dialog = screen.getByRole('dialog', { name: 'Correct the note' })
    await user.type(within(dialog).getByLabelText(/^Reason for the correction/), 'Dosis')
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }))

    expect(await within(dialog).findByText("We couldn't save the correction")).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      'Only who wrote the note can correct it, and only while they treat the patient.',
    )
    expect(router.refresh).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Correct the note from ${own.date}` }))
    await waitFor(() =>
      expect(screen.queryByText("We couldn't save the correction")).not.toBeInTheDocument(),
    )
  })

  it('sends only once, however many times the correction is submitted while saving', async () => {
    const user = userEvent.setup()
    let requests = 0
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', () => {
        requests += 1
        return HttpResponse.json({ note: { id: 'note-4' } }, { status: 201 })
      }),
    )
    render(list())

    const dialog = await openAmend(user)
    await user.type(within(dialog).getByLabelText(/^Motivo de la corrección/), 'Dosis')
    const form = within(dialog).getByRole('button', { name: 'Guardar corrección' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(requests).toBe(1)
  })
})
