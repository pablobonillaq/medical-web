import { expect, test, type Page } from '@playwright/test'
import { ADMIN, EMPLOYEE, expectNoAccessibilityViolations, signIn } from './helpers'

// A public page as a visitor sees it, in another tab, loaded again until it shows the change.
// The browsers run at once and share the Next.js cache: a render of the page that another test's
// visitor started before the administrator saved can still be served for a moment
const asVisitor = async (page: Page, path: string, check: (visitor: Page) => Promise<void>) => {
  const visitor = await page.context().newPage()
  await expect(async () => {
    await visitor.goto(path)
    await check(visitor)
  }).toPass({ timeout: 15_000 })
  await visitor.close()
}

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/admin/users')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fadmin%2Fusers')
})

test('only administrators see the accounts', async ({ page }) => {
  await page.goto('/es/login?next=%2Fes%2Fadmin%2Fusers')
  await signIn(page, EMPLOYEE.email, EMPLOYEE.password)

  await expect(page.getByRole('heading', { name: 'No tienes acceso a esta página' })).toBeVisible()
})

test('an administrator creates a front desk account, moves it and turns it off', async ({
  page,
}) => {
  // An account of its own for each browser: they share the fake API
  const email = `recepcion.${Date.now()}${Math.floor(Math.random() * 1e4)}@clinica.test`
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, ADMIN.email, ADMIN.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Usuarios' }).click()

  await expect(page).toHaveURL('/es/admin/users')
  // Only the table scrolls sideways, never the page, even on a phone (WCAG 1.4.10)
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()!.width)
  await expectNoAccessibilityViolations(page)

  // A new front desk account
  const create = page.getByRole('region', { name: 'Crear una cuenta del personal' })
  await expect(create.getByRole('button', { name: 'Crear cuenta' })).toBeEnabled()
  await create.getByLabel(/^Correo/).fill(email)
  await create.getByLabel(/^Contraseña inicial/).fill('12345678')
  await create.getByRole('button', { name: 'Crear cuenta' }).click()

  await expect(page.getByText(`Creamos la cuenta de ${email}.`)).toBeVisible()

  // With the front desk accounts, the newest first
  await page.getByRole('link', { name: 'Recepción', exact: true }).click()
  await expect(page).toHaveURL('/es/admin/users?role=employee')
  const row = page.getByRole('row').filter({ hasText: email })
  await expect(row).toContainText('Activa')

  // Moved to the administration
  await row.getByRole('button', { name: /^Pasar a administración/ }).click()

  await expect(page.getByText(`La cuenta de ${email} ahora es de Administración.`)).toBeVisible()
  await expect(row).toHaveCount(0)
  await page.getByRole('link', { name: 'Administración', exact: true }).click()
  await expect(page).toHaveURL('/es/admin/users?role=admin')

  // Turned off, after confirming: it can no longer sign in
  await row.getByRole('button', { name: /^Desactivar/ }).click()
  const dialog = page.getByRole('dialog', { name: '¿Desactivar esta cuenta?' })
  await dialog.getByRole('button', { name: 'Sí, desactivar' }).click()

  await expect(page.getByText(`Desactivaste la cuenta de ${email}.`)).toBeVisible()
  await expect(row).toContainText('Desactivada')
  await expect(row.getByRole('button', { name: /^Activar/ })).toBeVisible()
  await expectNoAccessibilityViolations(page)
  const login = await page.request.post('/api/auth/login', {
    data: { email, password: '12345678' },
  })
  expect(login.status()).toBe(403)
})

test('an administrator adds a service, changes it and stops offering it, and the catalog follows', async ({
  page,
}) => {
  // A service of its own for each browser, named to sort after the first three of the home page
  const name = `Terapia ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
  // The public list of services, once it has loaded
  const publicServices = (check: (visitor: Page) => Promise<void>) =>
    asVisitor(page, '/es/services', async (visitor) => {
      await expect(
        visitor.getByRole('heading', { level: 2, name: 'Consulta general' }),
      ).toBeVisible()
      await check(visitor)
    })
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, ADMIN.email, ADMIN.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Catálogo de servicios' }).click()

  await expect(page).toHaveURL('/es/admin/services')
  await expectNoAccessibilityViolations(page)

  // A new service
  const add = page.getByRole('region', { name: 'Agregar un servicio' })
  await expect(add.getByRole('button', { name: 'Agregar servicio' })).toBeEnabled()
  await add.getByLabel(/^Nombre/).fill(name)
  await add.getByLabel(/^Duración/).fill('40')
  await add.getByLabel(/^Descripción/).fill('Sesión de prueba.')
  await add.getByRole('button', { name: 'Agregar servicio' }).click()

  await expect(page.getByText(`Agregamos ${name} al catálogo.`)).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText('40 min')
  await expect(row).toContainText('Se ofrece')
  // Visitors see it at once: the cached catalog was refreshed
  await publicServices(async (visitor) => {
    await expect(visitor.getByRole('heading', { level: 2, name })).toBeVisible({ timeout: 2_000 })
  })

  // Another duration, in a dialog
  await row.getByRole('button', { name: /^Editar/ }).click()
  const dialog = page.getByRole('dialog', { name: `Editar ${name}` })
  await dialog.getByLabel(/^Duración/).fill('50')
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect(page.getByText(`Guardamos los cambios de ${name}.`)).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(row).toContainText('50 min')

  // No longer offered: it stays here, and leaves the public catalog
  await row.getByRole('button', { name: /^Dejar de ofrecer/ }).click()

  await expect(page.getByText(`La clínica ya no ofrece ${name}.`, { exact: false })).toBeVisible()
  await expect(row).toContainText('No se ofrece')
  await expect(row.getByRole('button', { name: /^Ofrecer de nuevo/ })).toBeVisible()
  await expectNoAccessibilityViolations(page)
  await publicServices(async (visitor) => {
    await expect(visitor.getByRole('heading', { level: 2, name })).toHaveCount(0, {
      timeout: 2_000,
    })
  })
})

test('an administrator adds a doctor, gives them a service and changes them, and the directory follows', async ({
  page,
}) => {
  // A doctor of their own for each browser: a last name, an email and a license nobody else has
  const unique = `${Date.now()}${Math.floor(Math.random() * 1e4)}`
  const lastName = `Prueba ${[...unique.slice(-6)].map((digit) => 'abcdefghij'[+digit]).join('')}`
  const name = `Elena ${lastName}`
  const email = `dra.prueba.${unique}@clinica.test`
  const licenseNumber = unique.slice(-8)
  // The public directory, once it has streamed in
  const publicDoctors = (check: (visitor: Page) => Promise<void>) =>
    asVisitor(page, '/es/doctors', async (visitor) => {
      await expect(visitor.getByRole('status').filter({ hasText: 'médicos' })).toHaveText(
        /^\d+ médicos$/,
      )
      await check(visitor)
    })
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, ADMIN.email, ADMIN.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Equipo médico' }).click()

  await expect(page).toHaveURL('/es/admin/doctors')
  await expect(page.getByRole('row').filter({ hasText: 'Ana Garay' })).toContainText('12345678')
  await expectNoAccessibilityViolations(page)

  // A new doctor, with the account they sign in with
  const add = page.getByRole('region', { name: 'Agregar un médico' })
  await expect(add.getByRole('button', { name: 'Agregar médico' })).toBeEnabled()
  await add.getByLabel(/^Nombre/).fill('Elena')
  await add.getByLabel(/^Apellidos/).fill(lastName)
  await add.getByLabel(/^Especialidad/).fill('Medicina interna')
  await add.getByLabel(/^Cédula/).fill(licenseNumber)
  await add.getByLabel(/^Correo/).fill(email)
  await add.getByLabel(/^Contraseña/).fill('una-contraseña-de-prueba')
  await add.getByRole('button', { name: 'Agregar médico' }).click()

  await expect(page.getByText(`Agregamos a ${name} al equipo médico.`)).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: email })
  await expect(row).toContainText(licenseNumber)
  await expect(row).toContainText('Ninguno')
  await expect(row).toContainText('Activa')

  // The services they offer, in a dialog: visitors see them at once. Pediatría, because the
  // other tests count on Luis Ruiz being the only one for Ultrasonido and Ana Garay for
  // Electrocardiograma
  await row.getByRole('button', { name: /^Servicios/ }).click()
  const services = page.getByRole('dialog', { name: `Servicios de ${name}` })
  await services.getByRole('checkbox', { name: 'Pediatría' }).check()
  await services.getByRole('button', { name: 'Guardar servicios' }).click()

  await expect(page.getByText(`Guardamos los servicios de ${name}.`)).toBeVisible()
  await expect(services).toBeHidden()
  await expect(row).toContainText('Pediatría')
  await publicDoctors(async (visitor) => {
    const card = visitor.getByRole('listitem').filter({ hasText: name })
    await expect(card).toContainText(`Cédula profesional: ${licenseNumber}`, { timeout: 2_000 })
    await expect(card.getByRole('list', { name: 'Servicios' })).toContainText('Pediatría', {
      timeout: 2_000,
    })
  })

  // Another specialty
  await row.getByRole('button', { name: /^Editar perfil/ }).click()
  const profile = page.getByRole('dialog', { name: `Perfil de ${name}` })
  await profile.getByLabel(/^Especialidad/).fill('Cardiología')
  await profile.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect(page.getByText(`Guardamos los cambios de ${name}.`)).toBeVisible()
  await expect(profile).toBeHidden()
  await expect(row).toContainText('Cardiología')
  await expectNoAccessibilityViolations(page)

  // Their account is turned off with the other accounts: they leave the public directory
  await page.getByRole('main').getByRole('link', { name: 'Usuarios' }).click()
  await expect(page).toHaveURL('/es/admin/users?role=doctor')
  const account = page.getByRole('row').filter({ hasText: email })
  await account.getByRole('button', { name: /^Desactivar/ }).click()
  await page
    .getByRole('dialog', { name: '¿Desactivar esta cuenta?' })
    .getByRole('button', { name: 'Sí, desactivar' })
    .click()

  await expect(page.getByText(`Desactivaste la cuenta de ${email}.`)).toBeVisible()
  await publicDoctors(async (visitor) => {
    await expect(visitor.getByRole('heading', { level: 2, name })).toHaveCount(0, {
      timeout: 2_000,
    })
  })
})

test('an administrator reads who opened the records, by day and by person', async ({ page }) => {
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, ADMIN.email, ADMIN.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Registro de accesos' }).click()

  await expect(page).toHaveURL('/es/admin/audit')
  const log = page.getByRole('table', { name: 'Accesos a los expedientes' })
  await expect(log).toBeVisible()
  // Only the table scrolls sideways, never the page, even on a phone (WCAG 1.4.10)
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()!.width)
  await expectNoAccessibilityViolations(page)

  // One day at the clinic: the fake API starts with the front desk's attempt that day. The
  // other tests add accesses as they run, all of them today
  await page.getByLabel('Desde').fill('2026-11-19')
  await page.getByLabel(/^Hasta/).fill('2026-11-19')
  await page.getByRole('button', { name: 'Filtrar' }).click()

  await expect(page).toHaveURL(/\/es\/admin\/audit\?.*from=2026-11-19.*to=2026-11-19/)
  const rows = log.getByRole('row').filter({ has: page.getByRole('rowheader') })
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Intentó abrir una nota clínica sin permiso')
  await expect(rows).toContainText('Luz Méndez')

  // Only that person, keeping the day
  await rows.getByRole('link', { name: 'Solo sus registros de recepcion@clinica.test' }).click()

  await expect(page).toHaveURL(/actorId=/)
  await expect(page).toHaveURL(/from=2026-11-19/)
  await expect(page.getByText('Solo los registros de recepcion@clinica.test.')).toBeVisible()
  await expectNoAccessibilityViolations(page)

  await page.getByRole('link', { name: 'Quitar filtros' }).click()
  await expect(page).toHaveURL('/es/admin/audit')
  await expect(page.getByText('Solo los registros de recepcion@clinica.test.')).toBeHidden()
})
