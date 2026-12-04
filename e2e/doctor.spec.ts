import { expect, test, type TestInfo } from '@playwright/test'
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
  // The patient's name opens their medical record; confirming is for the patient and the front desk
  await expect(row.getByRole('link', { name: 'Ramón Ortega Salas' })).toHaveAttribute(
    'href',
    /^\/es\/doctor\/patients\/[^/]+$/,
  )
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

test('a visitor without a session goes to sign in before the time off', async ({ page }) => {
  await page.goto('/es/doctor/time-off')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fdoctor%2Ftime-off')
})

// Days far ahead, different for each browser and repetition: the browsers share the fake API,
// and two time off of the same doctor can't overlap
const TIME_OFF_OFFSET = { chromium: 200, firefox: 210, webkit: 220, mobile: 230 } as const
const timeOffDay = (testInfo: TestInfo, days: number) => {
  const date = new Date()
  date.setDate(
    date.getDate() +
      TIME_OFF_OFFSET[testInfo.project.name as keyof typeof TIME_OFF_OFFSET] +
      3 * testInfo.repeatEachIndex +
      days,
  )
  return date.toLocaleDateString('en-CA')
}

test('a doctor adds time off, can not overlap it and removes it', async ({ page }, testInfo) => {
  const reason = `Congreso (${testInfo.project.name})`
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, DOCTOR.email, DOCTOR.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Mis días libres' }).click()

  await expect(page).toHaveURL('/es/doctor/time-off')
  await expectNoAccessibilityViolations(page)
  const add = page.getByRole('region', { name: 'Agregar días libres' })
  await add.getByLabel('Primer día').fill(timeOffDay(testInfo, 0))
  await add.getByLabel('Último día').fill(timeOffDay(testInfo, 1))
  await add.getByLabel('Motivo (opcional)').fill(reason)
  await add.getByRole('button', { name: 'Agregar días libres' }).click()

  await expect(page.getByText('Agregamos tus días libres.')).toBeVisible()
  const upcoming = page.getByRole('region', { name: 'Próximos días libres' })
  const item = upcoming.getByRole('listitem').filter({ hasText: reason })
  await expect(item).toContainText(/^Del .+ al .+/)
  await expect(add.getByLabel('Primer día')).toHaveValue('')

  // The second day again overlaps them
  await add.getByLabel('Primer día').fill(timeOffDay(testInfo, 1))
  await add.getByLabel('Último día').fill(timeOffDay(testInfo, 1))
  await add.getByRole('button', { name: 'Agregar días libres' }).click()
  await expect(add.getByRole('alert')).toContainText('Ya tienes días libres en esas fechas.')

  await item.getByRole('button', { name: /^Quitar/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Quitar estos días libres' })
  await dialog.getByRole('button', { name: 'Quitar días libres' }).click()

  await expect(page.getByText('Quitamos esos días libres.')).toBeVisible()
  await expect(item).toHaveCount(0)
  await expect(upcoming.getByRole('heading', { name: 'Próximos días libres' })).toBeFocused()
})
