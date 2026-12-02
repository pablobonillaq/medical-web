import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { EMPLOYEE, expectNoAccessibilityViolations, newPatient, signIn } from './helpers'

// Signs in with the front desk's fictitious account and opens the patients from the header
const openPatients = async (page: Page) => {
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, EMPLOYEE.email, EMPLOYEE.password)
  await expect(page).toHaveURL('/es/account')
  await page.getByRole('banner').getByRole('link', { name: 'Pacientes' }).click()
  await expect(page).toHaveURL('/es/front-desk/patients')
}

// Days of its own for each browser and repetition, so no test takes another's time with Ana
// Garay, the doctor nobody books in the patients' tests
const DAY_OFFSET = { chromium: 50, firefox: 56, webkit: 62, mobile: 68 } as const
const bookingDay = (testInfo: TestInfo) => {
  const date = new Date()
  date.setDate(
    date.getDate() +
      DAY_OFFSET[testInfo.project.name as keyof typeof DAY_OFFSET] +
      testInfo.repeatEachIndex,
  )
  return date.toLocaleDateString('en-CA')
}

const search = async (page: Page, text: string) => {
  await page.getByRole('searchbox', { name: 'Buscar paciente' }).fill(text)
  await page.getByRole('button', { name: 'Buscar' }).click()
}

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/front-desk/patients')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Ffront-desk%2Fpatients')
})

test('a patient cannot open the front desk', async ({ page }) => {
  await newPatient(page)

  await page.goto('/es/front-desk/patients')

  await expect(
    page.getByRole('heading', { level: 1, name: 'No tienes acceso a esta página' }),
  ).toBeVisible()
})

test('the front desk finds a patient by name, with the search in the URL', async ({ page }) => {
  await openPatients(page)
  await expect(page.getByRole('table', { name: 'Todos los pacientes' })).toBeVisible()

  await search(page, 'ortega')

  await expect(page).toHaveURL('/es/front-desk/patients?search=ortega')
  await expect(page.getByRole('status').filter({ hasText: '1 paciente' })).toBeVisible()
  const table = page.getByRole('table', { name: 'Pacientes que coinciden con “ortega”' })
  await expect(table.getByRole('rowheader')).toHaveText(['Ortega Salas, Ramón'])
  await expectNoAccessibilityViolations(page)
})

test('the front desk finds a patient by phone, and needs 2 characters', async ({ page }) => {
  await openPatients(page)

  await search(page, '4433')
  await expect(page.getByRole('rowheader')).toHaveText(['Quiroga, Elena'])

  await search(page, 'q')
  await expect(
    page.getByRole('searchbox', { name: 'Buscar paciente' }),
  ).toHaveAccessibleDescription(/Escribe al menos 2 caracteres/)
  await expect(page.getByRole('table')).toHaveCount(0)
})

test("the front desk opens a patient's file, with their appointments", async ({ page }) => {
  await openPatients(page)
  await search(page, 'ortega')

  await page.getByRole('link', { name: 'Ortega Salas, Ramón' }).click()

  await expect(page).toHaveURL(/\/es\/front-desk\/patients\/[0-9a-f-]{36}$/)
  const patient = page.getByRole('region', { name: 'Ramón Ortega Salas' })
  await expect(patient).toContainText('14 de marzo de 1958')
  await expect(patient).toContainText('No tiene: la registró recepción')
  // The nearest is the one the fake API starts with, in 5 days: the booking test below adds
  // others to the same patient, from 50 days on, while this one runs
  const nearest = page.getByRole('region', { name: 'Próximas citas' }).getByRole('listitem').first()
  await expect(nearest).toContainText('Consulta general · Ana Garay')
  await expect(nearest).toContainText('Agendada')
  await expect(page.getByRole('region', { name: 'Citas anteriores' })).toContainText('Atendida')
  await expectNoAccessibilityViolations(page)

  await page.getByRole('link', { name: 'Volver a pacientes' }).click()
  await expect(page).toHaveURL('/es/front-desk/patients')
})

test('the front desk registers a patient without an account, and opens their file', async ({
  page,
}) => {
  // A last name of its own: the tests of every browser register patients at once
  const lastName = `Rivas ${Date.now().toString(36)}`
  await openPatients(page)
  await page.getByRole('link', { name: 'Registrar paciente' }).click()
  await expect(page).toHaveURL('/es/front-desk/patients/new')
  const submit = page.getByRole('button', { name: 'Registrar paciente' })
  // Disabled until React hydrates (see NewPatientForm)
  await expect(submit).toBeEnabled()

  await submit.click()
  await expect(page.getByLabel(/^Nombre/)).toBeFocused()
  await expectNoAccessibilityViolations(page)

  await page.getByLabel(/^Nombre/).fill('Tomás')
  await page.getByLabel(/Apellidos/).fill(lastName)
  await page.getByLabel(/Fecha de nacimiento/).fill('1980-01-02')
  await page.getByLabel(/Teléfono celular/).fill('55 1111 2222')
  await page.getByLabel('Quiere recibir recordatorios por WhatsApp').check()
  await submit.click()

  await expect(page).toHaveURL(/\/es\/front-desk\/patients\/[0-9a-f-]{36}$/)
  await expect(
    page.getByRole('status').filter({ hasText: `Registramos a Tomás ${lastName}.` }),
  ).toBeVisible()
  const patient = page.getByRole('region', { name: `Tomás ${lastName}` })
  await expect(patient).toContainText('No tiene: la registró recepción')
  await expect(patient).toContainText('WhatsApp')
  await expect(page.getByText('No tiene citas próximas.')).toBeVisible()
})

test('the front desk books an appointment for a patient, from their file', async ({
  page,
}, testInfo) => {
  const day = bookingDay(testInfo)
  await openPatients(page)
  await search(page, 'ortega')
  await page.getByRole('link', { name: 'Ortega Salas, Ramón' }).click()

  await page.getByRole('link', { name: 'Agendar cita' }).click()

  await expect(page).toHaveURL(/\/es\/front-desk\/patients\/[0-9a-f-]{36}\/book$/)
  await expect(page.getByText('Para Ramón Ortega Salas.')).toBeVisible()
  await page.getByLabel('¿Qué servicio necesitas?').selectOption({ label: 'Consulta general' })
  await page.getByRole('button', { name: 'Continuar' }).click()
  const doctorStep = page.getByRole('region', { name: '2. Médico y fecha' })
  await doctorStep.getByRole('radio', { name: /Ana Garay/ }).check()
  await doctorStep.getByLabel('Fecha').fill(day)
  await doctorStep.getByRole('button', { name: 'Ver horarios' }).click()
  const timeStep = page.getByRole('region', { name: '3. Horario' })
  // Disabled until React hydrates (see SlotPickerForm)
  await expect(timeStep.getByRole('button', { name: 'Agendar cita' })).toBeEnabled()
  await expectNoAccessibilityViolations(page)
  await timeStep.getByRole('group').locator('label').first().click()
  await timeStep.getByRole('button', { name: 'Agendar cita' }).click()

  // Back to the file, with the new appointment among the upcoming ones
  await expect(page).toHaveURL(/\/es\/front-desk\/patients\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('status').filter({ hasText: 'Agendamos la cita.' })).toBeVisible()
  const date = new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00.000Z`),
  )
  await expect(page.getByRole('region', { name: 'Próximas citas' })).toContainText(date)
})
