import { expect, test } from '@playwright/test'
import { DOCTOR, expectNoAccessibilityViolations, signIn } from './helpers'

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/doctor/agenda')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fdoctor%2Fagenda')
})

test('a doctor sees their own day, without changing what is not theirs to change', async ({
  page,
}) => {
  // The fake API starts with a consultation of Ramón Ortega Salas with Ana Garay in 5 days
  const date = new Date()
  date.setDate(date.getDate() + 5)
  const day = date.toLocaleDateString('en-CA')
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, DOCTOR.email, DOCTOR.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Mi agenda' }).click()

  await expect(page).toHaveURL('/es/doctor/agenda')
  // Her own agenda: there is no doctor to choose
  await expect(page.getByLabel('Médico')).toHaveCount(0)
  await page.getByLabel('Fecha').fill(day)
  await page.getByRole('button', { name: 'Ver agenda' }).click()
  await expect(page).toHaveURL(`/es/doctor/agenda?date=${day}`)
  const row = page.getByRole('row').filter({ hasText: 'Ramón Ortega Salas' })
  await expect(row).toContainText('Consulta general · Ana Garay')
  await expect(row).toContainText('Agendada')
  // The patient's file is the front desk's, and confirming is for the patient and the front desk
  await expect(row.getByRole('link')).toHaveCount(0)
  await expect(row.getByRole('button')).toHaveCount(0)
  await expectNoAccessibilityViolations(page)
})
