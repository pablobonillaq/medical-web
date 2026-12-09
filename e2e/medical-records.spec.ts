import { expect, test, type Page } from '@playwright/test'
import { DOCTOR, EMPLOYEE, expectNoAccessibilityViolations, newPatient, signIn } from './helpers'

// The description of a term in the medical history's list
const described = (page: Page, term: string) =>
  page.locator('dt', { hasText: term }).locator('xpath=following-sibling::dd[1]')

// A small PDF: the API checks the content, not the name
const pdf = (name: string) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% Archivo de prueba\n'),
})

// Ana Garay signs in and opens Ramón Ortega Salas's record from her agenda: the fake API starts
// with a consultation of his with her in 5 days
const openRamonsRecord = async (page: Page) => {
  const date = new Date()
  date.setDate(date.getDate() + 5)
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, DOCTOR.email, DOCTOR.password)
  await expect(page).toHaveURL('/es/account')
  await page.goto(`/es/doctor/agenda?date=${date.toLocaleDateString('en-CA')}`)

  await page.getByRole('link', { name: 'Ramón Ortega Salas' }).click()

  await expect(page).toHaveURL(/\/es\/doctor\/patients\/[^/]+$/)
}

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/profile/medical-history')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fprofile%2Fmedical-history')
})

test('a new patient opens it from the profile, and nothing is recorded yet', async ({ page }) => {
  await newPatient(page)
  await page.getByRole('banner').getByRole('link', { name: 'Mi perfil' }).click()

  // The navigation ends when the profile has streamed in: the heading and the link are in the
  // static shell, there before it. A click while it is still loading can be lost (WebKit)
  await expect(page).toHaveURL('/es/profile')
  await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Luz')

  await page.getByRole('link', { name: 'Ver mis antecedentes médicos' }).click()

  await expect(page).toHaveURL('/es/profile/medical-history')
  await expect(page.getByText('Todavía no hay antecedentes registrados.')).toBeVisible()
})

test('the patient reads what their doctor recorded', async ({ page }) => {
  // The fictitious account of the fake API has a history recorded by Ana Garay
  await page.goto('/es/login?next=%2Fes%2Fprofile%2Fmedical-history')
  await signIn(page)

  await expect(page).toHaveURL('/es/profile/medical-history')
  await expect(page.getByText(/^Actualizados el .+ por Ana Garay\.$/)).toBeVisible()
  await expect(described(page, 'Alergias')).toHaveText('Polen')
  await expect(described(page, 'Enfermedades crónicas')).toHaveText('Sin registrar')
  // Only the treating doctor changes it
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expectNoAccessibilityViolations(page)
})

test('a doctor opens a patient from their agenda and records their history', async ({ page }) => {
  // The fake API starts with a consultation of Ramón Ortega Salas with Ana Garay in 5 days. The
  // browsers share it, so every one saves the same history
  // The browsers share the fake API, so every one saves the same history
  await openRamonsRecord(page)
  await expect(page.getByRole('heading', { name: 'Ramón Ortega Salas' })).toBeVisible()
  await expectNoAccessibilityViolations(page)
  // Disabled until React hydrates (see MedicalHistoryForm)
  await expect(page.getByRole('button', { name: 'Guardar antecedentes' })).toBeEnabled()
  await page.getByLabel('Tipo de sangre').selectOption('O+')
  await page.getByLabel('Alergias').fill('Penicilina')
  // After saving, router.refresh() reads the record again: a GET of the page for React (rsc),
  // not a prefetch. Reloading before it ends would cut it short, and Firefox aborts the reload
  const refreshed = page.waitForResponse((response) => {
    const headers = response.request().headers()
    return headers.rsc === '1' && !headers['next-router-prefetch']
  })
  await page.getByRole('button', { name: 'Guardar antecedentes' }).click()

  await expect(page.getByText('Guardamos los antecedentes.')).toBeVisible()
  await (await refreshed).finished()
  await expect(page.getByText(/^Actualizados el .+ por Ana Garay\.$/)).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Tipo de sangre')).toHaveValue('O+')
  await expect(page.getByLabel('Alergias')).toHaveValue('Penicilina')
})

test('a doctor writes a clinical note and corrects it', async ({ page }, testInfo) => {
  // Each browser and repetition writes its own note: the browsers share the fake API
  const subjective = `Tos seca (${testInfo.project.name}, ${testInfo.repeatEachIndex})`
  await openRamonsRecord(page)
  const newNote = page.getByRole('region', { name: 'Nueva nota' })
  // Disabled until React hydrates (see NewNoteForm)
  await expect(newNote.getByRole('button', { name: 'Guardar nota' })).toBeEnabled()

  await newNote.getByLabel(/^Subjetivo/).fill(subjective)
  await newNote.getByLabel(/^Evaluación/).fill('Rinitis alérgica.')
  await newNote.getByLabel(/^Plan/).fill('Loratadina 10 mg por 7 días.')
  await newNote.getByRole('button', { name: 'Guardar nota' }).click()

  await expect(page.getByText('Guardamos la nota.')).toBeVisible()
  const note = page.getByRole('article').filter({ hasText: subjective })
  await expect(note).toContainText('Ana Garay, Medicina general')
  await expect(note).toContainText('Loratadina 10 mg por 7 días.')

  await note.getByRole('button', { name: /^Corregir/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Corregir la nota' })
  await expect(dialog.getByLabel(/^Subjetivo/)).toHaveValue(subjective)
  await expectNoAccessibilityViolations(page)
  await dialog.getByLabel(/^Plan/).fill('Loratadina 10 mg por 5 días.')
  await dialog.getByLabel(/^Motivo de la corrección/).fill('Eran 5 días')
  await dialog.getByRole('button', { name: 'Guardar corrección' }).click()

  await expect(page.getByText('Guardamos la corrección.')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(note).toContainText(/Corregida el .+\. Motivo: Eran 5 días/)
  await expect(note).toContainText('Loratadina 10 mg por 5 días.')
  await note.getByText('Versiones anteriores (1)').click()
  await expect(note.getByText(/^Original del /)).toBeVisible()
})

test('a patient uploads a file for their doctor to review, and downloads it', async ({ page }) => {
  await newPatient(page)
  await page.getByRole('banner').getByRole('link', { name: 'Mi perfil' }).click()
  await page.getByRole('link', { name: 'Ver mis archivos' }).click()
  await expect(page).toHaveURL('/es/profile/files')
  await expect(page.getByText('Todavía no hay archivos.')).toBeVisible()
  await expectNoAccessibilityViolations(page)
  // Disabled until React hydrates (see AttachmentUploadForm)
  const upload = page.getByRole('region', { name: 'Subir un archivo' })
  await expect(upload.getByRole('button', { name: 'Subir archivo' })).toBeEnabled()

  await upload.getByLabel(/^Archivo/).setInputFiles(pdf('biometria.pdf'))
  await upload.getByLabel('Tipo de documento').selectOption('lab_result')
  await upload.getByRole('button', { name: 'Subir archivo' }).click()

  await expect(page.getByText('Subimos el archivo.')).toBeVisible()
  const file = page.getByRole('listitem').filter({ hasText: 'biometria.pdf' })
  await expect(file).toContainText('Por revisar')
  await expect(file).toContainText('Resultado de laboratorio')
  const downloading = page.waitForEvent('download')
  await file.getByRole('link', { name: 'Descargar biometria.pdf' }).click()
  expect((await downloading).suggestedFilename()).toBe('biometria.pdf')
})

test('the front desk uploads a file to a patient, without opening it', async ({
  page,
}, testInfo) => {
  const name = `referencia-${testInfo.project.name}-${testInfo.repeatEachIndex}.pdf`
  // The fake API starts with a consultation of Ramón Ortega Salas in 5 days
  const date = new Date()
  date.setDate(date.getDate() + 5)
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, EMPLOYEE.email, EMPLOYEE.password)
  await expect(page).toHaveURL('/es/account')
  await page.goto(`/es/front-desk/agenda?date=${date.toLocaleDateString('en-CA')}`)
  await page.getByRole('link', { name: 'Ramón Ortega Salas' }).click()
  const files = page.getByRole('region', { name: 'Archivos' })
  await expect(files.getByRole('button', { name: 'Subir archivo' })).toBeEnabled()

  await files.getByLabel(/^Archivo/).setInputFiles(pdf(name))
  await files.getByLabel('Tipo de documento').selectOption('referral')
  await files.getByRole('button', { name: 'Subir archivo' }).click()

  await expect(page.getByText('Subimos el archivo.')).toBeVisible()
  const file = files.getByRole('listitem').filter({ hasText: name })
  await expect(file).toContainText('Por revisar')
  await expect(file.getByRole('link')).toHaveCount(0)
})

test('a doctor uploads a file to a patient, and voids it with a reason', async ({
  page,
}, testInfo) => {
  const name = `estudio-${testInfo.project.name}-${testInfo.repeatEachIndex}.pdf`
  await openRamonsRecord(page)
  const upload = page.getByRole('region', { name: 'Subir un archivo' })
  await expect(upload.getByRole('button', { name: 'Subir archivo' })).toBeEnabled()

  await upload.getByLabel(/^Archivo/).setInputFiles(pdf(name))
  await upload.getByLabel('Tipo de documento').selectOption('imaging')
  await upload.getByRole('button', { name: 'Subir archivo' }).click()

  await expect(page.getByText('Subimos el archivo.')).toBeVisible()
  // A doctor's own file needs no review
  const file = page.getByRole('listitem').filter({ hasText: name })
  await expect(file).toContainText('Revisado')
  await expect(file).toContainText('Subido por Ana Garay')

  await file.getByRole('button', { name: `Anular ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Anular el archivo' })
  await expectNoAccessibilityViolations(page)
  await dialog.getByLabel(/^Motivo/).fill('Es de otro paciente')
  await dialog.getByRole('button', { name: 'Anular archivo' }).click()

  await expect(page.getByText('Anulamos el archivo.')).toBeVisible()
  await expect(dialog).toBeHidden()
  // The doctor still sees it, with the reason
  await expect(file).toContainText('Anulado')
  await expect(file).toContainText('Motivo de la anulación: Es de otro paciente')
})
