import { expect, test } from '@playwright/test'
import { ADMIN, EMPLOYEE, expectNoAccessibilityViolations, signIn } from './helpers'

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
  // The public list of services, as a visitor sees it, in another tab
  const publicServices = async () => {
    const visitor = await page.context().newPage()
    await visitor.goto('/es/services')
    await expect(visitor.getByRole('heading', { level: 2, name: 'Consulta general' })).toBeVisible()
    return visitor
  }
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
  let visitor = await publicServices()
  await expect(visitor.getByRole('heading', { level: 2, name })).toBeVisible()
  await visitor.close()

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
  visitor = await publicServices()
  await expect(visitor.getByRole('heading', { level: 2, name })).toHaveCount(0)
})
