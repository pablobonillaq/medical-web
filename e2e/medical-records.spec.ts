import { expect, test, type Page } from '@playwright/test'
import { DOCTOR, expectNoAccessibilityViolations, newPatient, signIn } from './helpers'

// The description of a term in the medical history's list
const described = (page: Page, term: string) =>
  page.locator('dt', { hasText: term }).locator('xpath=following-sibling::dd[1]')

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/profile/medical-history')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fprofile%2Fmedical-history')
})

test('a new patient opens it from the profile, and nothing is recorded yet', async ({ page }) => {
  await newPatient(page)
  await page.getByRole('banner').getByRole('link', { name: 'Mi perfil' }).click()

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
  const date = new Date()
  date.setDate(date.getDate() + 5)
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, DOCTOR.email, DOCTOR.password)
  await expect(page).toHaveURL('/es/account')
  await page.goto(`/es/doctor/agenda?date=${date.toLocaleDateString('en-CA')}`)

  await page.getByRole('link', { name: 'Ramón Ortega Salas' }).click()

  await expect(page).toHaveURL(/\/es\/doctor\/patients\/[^/]+$/)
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
