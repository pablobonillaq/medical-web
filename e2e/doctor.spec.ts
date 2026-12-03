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

test('a visitor without a session goes to sign in before the schedule', async ({ page }) => {
  await page.goto('/es/doctor/schedule')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fdoctor%2Fschedule')
})

test('a doctor sees their weekly schedule, checks it and saves it', async ({ page }) => {
  // The fake API starts with Ana Garay seeing patients Monday to Friday, from 9:00 to 13:00.
  // The browsers share it, so the test saves the same week it found
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, DOCTOR.email, DOCTOR.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Mi horario' }).click()

  await expect(page).toHaveURL('/es/doctor/schedule')
  const monday = page.getByRole('group', { name: 'Lunes' })
  await expect(monday.getByLabel('Desde (Lunes, horario 1)')).toHaveValue('09:00')
  await expect(monday.getByLabel('Hasta (Lunes, horario 1)')).toHaveValue('13:00')
  const saturday = page.getByRole('group', { name: 'Sábado' })
  await expect(saturday.getByText('No atiendes este día.')).toBeVisible()
  await expectNoAccessibilityViolations(page)

  // Hours that end before they start are not sent: the field says why and gets the focus
  await saturday.getByRole('button', { name: 'Agregar horario el Sábado' }).click()
  const from = saturday.getByLabel('Desde (Sábado, horario 1)')
  await expect(from).toBeFocused()
  await from.fill('12:00')
  await saturday.getByLabel('Hasta (Sábado, horario 1)').fill('10:00')
  await page.getByRole('button', { name: 'Guardar horario' }).click()
  const to = saturday.getByLabel('Hasta (Sábado, horario 1)')
  await expect(to).toHaveAccessibleDescription('Error: Debe terminar después de la hora de inicio.')
  await expect(to).toBeFocused()

  // Without those hours, the week is saved
  await saturday.getByRole('button', { name: 'Quitar el horario 1 del Sábado' }).click()
  await expect(saturday.getByRole('button', { name: 'Agregar horario el Sábado' })).toBeFocused()
  await page.getByRole('button', { name: 'Guardar horario' }).click()
  await expect(page.getByText('Guardamos tu horario.')).toBeVisible()
  await expect(monday.getByLabel('Desde (Lunes, horario 1)')).toHaveValue('09:00')
  await expect(saturday.getByText('No atiendes este día.')).toBeVisible()
})
