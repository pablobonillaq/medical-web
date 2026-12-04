import { testMedicalHistory } from '@mocks/medical-records'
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
import type { MedicalHistory } from '@/medical-records/types'
import { StoreProvider } from '@/store/store-provider'
import { MedicalHistoryForm } from './medical-history-form'

// Outside Next.js there is no router: the test checks that the page reads the history again
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const router = { refresh: vi.fn() }

beforeEach(() => {
  router.refresh = vi.fn()
  vi.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>)
})

const patientId = testMedicalHistory.patientId

const form = (history: MedicalHistory | null = testMedicalHistory, dictionary = es) => (
  <StoreProvider>
    <ToastProvider>
      <MedicalHistoryForm
        patientId={patientId}
        history={history}
        labels={dictionary.patientRecordPage}
        fields={dictionary.medicalHistory}
      />
    </ToastProvider>
  </StoreProvider>
)

// The PUT the browser sends, and what it carried
const saved = () => {
  const sent: unknown[] = []
  server.use(
    http.put(`*/api/patients/${patientId}/medical-history`, async ({ request }) => {
      const body = (await request.json()) as object
      sent.push(body)
      return HttpResponse.json({ medicalHistory: { ...testMedicalHistory, ...body } })
    }),
  )
  return sent
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Guardar antecedentes' }))

describe('MedicalHistoryForm', () => {
  it('starts with the history the API has, empty where nothing is recorded', () => {
    render(form())

    expect(screen.getByLabelText('Tipo de sangre')).toHaveValue('O+')
    expect(screen.getByLabelText('Alergias')).toHaveValue('Polen')
    expect(screen.getByLabelText('Enfermedades crónicas')).toHaveValue('')
    expect(screen.getByLabelText('Medicamentos actuales')).toHaveValue('Loratadina en primavera')
    expect(screen.getByLabelText('Cirugías previas')).toHaveValue('')
    expect(screen.getByLabelText('Antecedentes familiares')).toHaveValue('Diabetes tipo 2 (madre)')
    expect(screen.getByLabelText('Alergias')).toHaveAttribute('maxLength', '2000')
  })

  it('offers every blood type, or none', () => {
    render(form(null))

    const bloodType = screen.getByLabelText('Tipo de sangre')
    expect(bloodType).toHaveValue('')
    expect(
      within(bloodType)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Sin registrar', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
    expect(screen.getByLabelText('Alergias')).toHaveValue('')
  })

  it('saves the whole history, says so and reads it again', async () => {
    const user = userEvent.setup()
    const sent = saved()
    render(form())

    await user.selectOptions(screen.getByLabelText('Tipo de sangre'), 'A-')
    await user.clear(screen.getByLabelText('Alergias'))
    await user.type(screen.getByLabelText('Alergias'), 'Penicilina')
    await save(user)

    expect(await screen.findByText('Guardamos los antecedentes.')).toBeInTheDocument()
    expect(router.refresh).toHaveBeenCalled()
    expect(sent).toEqual([
      {
        bloodType: 'A-',
        allergies: 'Penicilina',
        chronicConditions: '',
        currentMedications: 'Loratadina en primavera',
        surgicalHistory: '',
        familyHistory: 'Diabetes tipo 2 (madre)',
      },
    ])
  })

  it('sends no blood type when it is not recorded', async () => {
    const user = userEvent.setup()
    const sent = saved()
    render(form(null))

    await save(user)

    await waitFor(() => expect(sent).toEqual([expect.objectContaining({ bloodType: null })]))
  })

  it('says so when the doctor no longer treats the patient', async () => {
    const user = userEvent.setup()
    server.use(
      http.put('*/api/patients/:id/medical-history', () =>
        HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
      ),
    )
    render(form(testMedicalHistory, en))

    await user.click(screen.getByRole('button', { name: 'Save medical history' }))

    // The toasts have their own alert region: this is the one in the form
    const title = await screen.findByText("We couldn't save the medical history")
    expect(title.closest('[role="alert"]')).toHaveTextContent(
      "You no longer treat this patient, so you can't change their record.",
    )
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends only once, however many times it is submitted while saving', async () => {
    const sent = saved()
    render(form())
    const element = screen.getByRole('button', { name: 'Guardar antecedentes' }).closest('form')!

    fireEvent.submit(element)
    fireEvent.submit(element)

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    expect(sent).toHaveLength(1)
  })

  it("can't be sent before React hydrates, and never by GET", () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(form())

    expect(within(container).getByRole('button', { name: 'Guardar antecedentes' })).toBeDisabled()
    expect(container.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
