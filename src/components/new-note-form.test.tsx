import { server } from '@mocks/node'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { useRouter } from 'next/navigation'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { NewNoteForm } from './new-note-form'

// Outside Next.js there is no router: the test checks that the page reads the notes again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const patientId = 'patient-1'
const appointments = [{ id: 'appointment-1', label: 'jueves, 26 de noviembre de 2026, 9:00' }]

const form = (labels = es.clinicalNotes) => (
  <StoreProvider>
    <ToastProvider>
      <NewNoteForm patientId={patientId} appointments={appointments} labels={labels} />
    </ToastProvider>
  </StoreProvider>
)

// The POST the browser sends, and what it carried
const created = () => {
  const sent: unknown[] = []
  server.use(
    http.post(`*/api/patients/${patientId}/notes`, async ({ request }) => {
      const body = (await request.json()) as object
      sent.push(body)
      return HttpResponse.json({ note: { id: 'note-1', ...body } }, { status: 201 })
    }),
  )
  return sent
}

const write = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(/^Subjetivo/), 'Tos seca')
  await user.type(screen.getByLabelText(/^Evaluación/), 'Rinitis')
  await user.type(screen.getByLabelText(/^Plan/), 'Loratadina')
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Guardar nota' }))

describe('NewNoteForm', () => {
  it('asks for the four parts in SOAP order, the objective findings optional', () => {
    render(form())

    const parts = screen.getAllByRole('textbox')
    expect(parts.map((part) => part.getAttribute('name'))).toEqual([
      'subjective',
      'objective',
      'assessment',
      'plan',
    ])
    expect(screen.getByLabelText(/^Subjetivo/)).toBeRequired()
    expect(screen.getByLabelText(/^Objetivo/)).not.toBeRequired()
    expect(screen.getByLabelText(/^Objetivo/)).toHaveAccessibleDescription(
      'Opcional. Signos vitales y hallazgos de la exploración.',
    )
    expect(screen.getByLabelText(/^Plan/)).toHaveAttribute('maxLength', '5000')
  })

  it('offers the appointments it can be for, or none', () => {
    render(form())

    const appointment = screen.getByLabelText('Cita')
    expect(appointment).toHaveValue('')
    expect(
      within(appointment)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Sin cita', 'jueves, 26 de noviembre de 2026, 9:00'])
  })

  it('saves the note for an appointment, says so, clears the form and reads the notes again', async () => {
    const user = userEvent.setup()
    const sent = created()
    render(form())

    await user.selectOptions(screen.getByLabelText('Cita'), 'appointment-1')
    await write(user)
    await user.type(screen.getByLabelText(/^Objetivo/), 'Faringe hiperémica')
    await save(user)

    expect(await screen.findByText('Guardamos la nota.')).toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
    expect(sent).toEqual([
      {
        appointmentId: 'appointment-1',
        subjective: 'Tos seca',
        objective: 'Faringe hiperémica',
        assessment: 'Rinitis',
        plan: 'Loratadina',
      },
    ])
    expect(screen.getByLabelText(/^Subjetivo/)).toHaveValue('')
    expect(screen.getByLabelText('Cita')).toHaveValue('')
  })

  it('sends no appointment and no objective findings when there are none', async () => {
    const user = userEvent.setup()
    const sent = created()
    render(form())

    await write(user)
    await save(user)

    await waitFor(() =>
      expect(sent).toEqual([
        { subjective: 'Tos seca', objective: null, assessment: 'Rinitis', plan: 'Loratadina' },
      ]),
    )
  })

  it('says what is missing, sends nothing and focuses the first part to write', async () => {
    const user = userEvent.setup()
    const sent = created()
    render(form())

    await user.type(screen.getByLabelText(/^Subjetivo/), '   ')
    await user.type(screen.getByLabelText(/^Plan/), 'Reposo')
    await save(user)

    expect(screen.getByLabelText(/^Subjetivo/)).toHaveAccessibleDescription(
      'Error: Escribe este apartado. Lo que el paciente refiere: motivo de consulta y síntomas.',
    )
    expect(screen.getByLabelText(/^Subjetivo/)).toHaveFocus()
    expect(screen.getByLabelText(/^Evaluación/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^Objetivo/)).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(/^Plan/)).not.toHaveAttribute('aria-invalid')
    expect(sent).toEqual([])
  })

  it('says so when the appointment already has a note, and keeps what was written', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/patients/:id/notes', () =>
        HttpResponse.json({ error: 'Conflict' }, { status: 409 }),
      ),
    )
    render(form(en.clinicalNotes))

    await user.type(screen.getByLabelText(/^Subjective/), 'Tos seca')
    await user.type(screen.getByLabelText(/^Assessment/), 'Rinitis')
    await user.type(screen.getByLabelText(/^Plan/), 'Loratadina')
    await user.click(screen.getByRole('button', { name: 'Save note' }))

    // The toasts have their own alert region: this is the one in the form
    const title = await screen.findByText("We couldn't save the note")
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      'That appointment already has a note. Choose another or save it without one.',
    )
    expect(screen.getByLabelText(/^Subjective/)).toHaveValue('Tos seca')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while saving', async () => {
    const user = userEvent.setup()
    const sent = created()
    render(form())
    await write(user)
    const element = screen.getByRole('button', { name: 'Guardar nota' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(within(container).getByRole('button', { name: 'Guardar nota' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
