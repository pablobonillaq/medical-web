import { expect, test } from '@playwright/test'
import { EMPLOYEE, expectNoAccessibilityViolations, newPatient } from './helpers'

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/messages')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fmessages')
})

test('a patient writes to the front desk and reads the answer', async ({ page, request }) => {
  await newPatient(page)
  await page.getByRole('banner').getByRole('link', { name: 'Mensajes' }).click()

  await expect(page).toHaveURL('/es/messages')
  await expect(
    page.getByText('Todavía no hay mensajes. Escribe tu pregunta y recepción te responderá aquí.'),
  ).toBeVisible()
  await expectNoAccessibilityViolations(page)

  // The first message creates the conversation
  const sent = page.waitForResponse('**/api/conversations/me/messages')
  await page.getByLabel(/^Mensaje/).fill('¿Puedo llegar 10 minutos tarde a mi cita?')
  await page.getByRole('button', { name: 'Enviar' }).click()

  const { conversation } = await (await sent).json()
  const thread = page.getByRole('log', { name: 'Conversación' })
  await expect(thread.getByRole('listitem')).toHaveCount(1)
  await expect(thread).toContainText('¿Puedo llegar 10 minutos tarde a mi cita?')
  await expect(page.getByLabel(/^Mensaje/)).toHaveValue('')

  // The front desk answers through the API (its inbox is the next part)
  await request.post('/api/auth/login', { data: EMPLOYEE })
  const reply = await request.post(`/api/conversations/${conversation.id}/messages`, {
    data: { body: 'Sí, te esperamos.' },
  })
  expect(reply.status()).toBe(201)

  // Reading again shows both messages, and the answer is from the front desk
  await page.reload()

  await expect(thread.getByRole('listitem')).toHaveCount(2)
  await expect(thread.getByRole('listitem').last()).toContainText(/^Recepción · /)
  await expect(thread.getByRole('listitem').last()).toContainText('Sí, te esperamos.')
  await expectNoAccessibilityViolations(page)
})
