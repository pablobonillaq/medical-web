import { expect, test } from '@playwright/test'

// The fake API starts with four services (scripts/fake-api.mjs); the home page shows the first
// three. The administration tests add others, named so they sort after these three
test('shows the first services and leads to all of them', async ({ page }) => {
  await page.goto('/es')

  const services = page.getByRole('region', { name: 'Servicios' })
  await expect(services.getByRole('heading', { level: 3 })).toHaveText([
    'Consulta general',
    'Electrocardiograma',
    'Pediatría',
  ])

  await services.getByRole('link', { name: 'Ver todos los servicios' }).click()

  await expect(page).toHaveURL('/es/services')
  await expect(page.getByRole('heading', { level: 2, name: 'Ultrasonido' })).toBeVisible()
})

test('leads to the doctors and to creating an account', async ({ page }) => {
  await page.goto('/es')

  await page.getByRole('main').getByRole('link', { name: 'Conocer a los médicos' }).click()
  await expect(page).toHaveURL('/es/doctors')

  // The navigation inside the app ends when the directory has streamed in (the heading is in
  // the static shell, there before it): a new one before that is aborted by Firefox
  // (NS_BINDING_ABORTED)
  await expect(page.getByRole('status').filter({ hasText: 'médicos' })).toHaveText(/^\d+ médicos$/)

  await page.goto('/es')
  await page
    .getByRole('region', { name: '¿Eres paciente?' })
    .getByRole('link', { name: 'Crear cuenta' })
    .click()
  await expect(page).toHaveURL('/es/register')
})
