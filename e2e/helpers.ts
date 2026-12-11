import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { SESSION_COOKIE } from '../src/auth/constants'
import { THEME_STORAGE_KEY, type ThemePreference } from '../src/theme/theme'

// Saves the theme before the page loads, as a visitor who chose it on an earlier visit
export const saveTheme = async (page: Page, theme: ThemePreference) => {
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value)
    },
    [THEME_STORAGE_KEY, theme],
  )
}

// The WCAG 2.2 A and AA rules of axe. Problems are listed by rule and element, so a failure
// says what to fix. The Firefox that Playwright installs crashes ("Page crashed") while axe
// checks pages with a session, on different pages from run to run (see the README): there, axe
// runs in the other browsers only. Pages without a session are checked in Firefox too
export const expectNoAccessibilityViolations = async (page: Page) => {
  const browser = page.context().browser()?.browserType().name()
  const cookies = await page.context().cookies()
  if (browser === 'firefox' && cookies.some(({ name }) => name === SESSION_COOKIE)) return

  // After a navigation inside the app, Next.js sets the <title> when the page's metadata
  // arrives: axe waits for it, or it would report a page without a title
  await expect(page).not.toHaveTitle('')

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()

  const problems = violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
  )
  expect(problems).toEqual([])
}

// The date at the clinic (Mexico City, UTC-6 all year) in a number of days, as <input type="date">
// writes it. The fake API puts its appointments on the clinic's days, and CI runs in UTC: from
// 18:00 at the clinic, the runner's own date is already the next day
export const clinicDayIn = (days: number) =>
  new Date(Date.now() - 6 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10)

// A word no other test uses, in letters only: the time and a random number with each digit as a
// letter, so a search by phone digits never finds a patient by their name
export const uniqueWord = () =>
  [...`${Date.now()}${Math.floor(Math.random() * 1e4)}`]
    .map((digit) => 'abcdefghij'[Number(digit)])
    .join('')

// The fictitious accounts the fake API accepts (scripts/fake-api.mjs)
export const PATIENT = { email: 'paciente@test.com', password: '12345678' }
export const EMPLOYEE = { email: 'recepcion@clinica.test', password: '12345678' }
export const DOCTOR = { email: 'dra.garay@clinica.test', password: '12345678' }
export const ADMIN = { email: 'admin@clinica.test', password: '12345678' }

// Fills in and sends the sign-in form of the page that is open
export const signIn = async (page: Page, email = PATIENT.email, password = PATIENT.password) => {
  // Disabled until React hydrates (see LoginForm)
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled()
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

// A patient of its own for each test, signed in: the tests of every browser run at once against
// the same fake API, and must not change each other's data
export const newPatient = async (page: Page) => {
  const email = `luz.${Date.now()}.${Math.floor(Math.random() * 1e6)}@test.com`
  const response = await page.request.post('/api/auth/register', {
    data: {
      email,
      password: '12345678',
      firstName: 'Luz',
      lastName: 'Méndez',
      birthDate: '1990-05-21',
      phone: '5512345678',
      emailRemindersOptIn: true,
      whatsappOptIn: false,
    },
  })
  expect(response.status()).toBe(201)
  // Without ?next= the sign-in page goes home; the account page shows the session has started
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, email)
  await expect(page).toHaveURL('/es/account')
  return email
}
