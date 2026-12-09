import { expect, test, type APIRequestContext } from '@playwright/test'
import { EMPLOYEE, expectNoAccessibilityViolations, newPatient, signIn } from './helpers'

// A patient of its own writes to the front desk through the API. Their last name is theirs
// alone: the tests of every browser share the fake API, and its inbox
const patientWrites = async (request: APIRequestContext, body: string) => {
  const lastName = `Ríos ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
  const email = `luz.${Date.now()}.${Math.floor(Math.random() * 1e6)}@test.com`
  const registered = await request.post('/api/auth/register', {
    data: {
      email,
      password: '12345678',
      firstName: 'Luz',
      lastName,
      birthDate: '1990-05-21',
      phone: '5512345678',
      emailRemindersOptIn: true,
      whatsappOptIn: false,
    },
  })
  expect(registered.status()).toBe(201)
  await request.post('/api/auth/login', { data: { email, password: '12345678' } })
  const sent = await request.post('/api/conversations/me/messages', { data: { body } })
  expect(sent.status()).toBe(201)
  return lastName
}

test('a visitor without a session goes to sign in first', async ({ page }) => {
  await page.goto('/es/messages')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Fmessages')
})

test('the front desk inbox also needs a session', async ({ page }) => {
  await page.goto('/es/front-desk/messages')

  await expect(page).toHaveURL('/es/login?next=%2Fes%2Ffront-desk%2Fmessages')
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
  await page
    .getByRole('textbox', { name: 'Mensaje' })
    .fill('¿Puedo llegar 10 minutos tarde a mi cita?')
  await page.getByRole('button', { name: 'Enviar' }).click()

  const { conversation } = await (await sent).json()
  const thread = page.getByRole('log', { name: 'Conversación' })
  await expect(thread.getByRole('listitem')).toHaveCount(1)
  await expect(thread).toContainText('¿Puedo llegar 10 minutos tarde a mi cita?')
  await expect(page.getByRole('textbox', { name: 'Mensaje' })).toHaveValue('')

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

test('the front desk answers a patient and closes the conversation', async ({ page, request }) => {
  const lastName = await patientWrites(request, '¿Tienen estacionamiento?')
  await page.goto('/es/login?next=%2Fes%2Faccount')
  await signIn(page, EMPLOYEE.email, EMPLOYEE.password)
  await expect(page).toHaveURL('/es/account')

  await page.getByRole('banner').getByRole('link', { name: 'Mensajes' }).click()

  await expect(page).toHaveURL('/es/front-desk/messages')
  const row = page.getByRole('row').filter({ hasText: `${lastName}, Luz` })
  await expect(row).toContainText('1 sin leer')
  await expectNoAccessibilityViolations(page)

  await row.getByRole('link', { name: `${lastName}, Luz` }).click()

  await expect(page).toHaveURL(/\/es\/front-desk\/messages\/[^/]+$/)
  const thread = page.getByRole('log', { name: 'Conversación' })
  await expect(thread).toContainText('¿Tienen estacionamiento?')

  // The answer goes at the end, as the front desk's own
  await page.getByRole('textbox', { name: 'Mensaje' }).fill('Sí, en el sótano del edificio.')
  await page.getByRole('button', { name: 'Enviar' }).click()

  await expect(thread.getByRole('listitem')).toHaveCount(2)
  await expect(thread.getByRole('listitem').last()).toContainText(/^Tú · /)

  // Nothing more to answer: closed
  await page.getByRole('button', { name: 'Cerrar conversación' }).click()

  await expect(page.getByText(`Cerraste la conversación con Luz ${lastName}.`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reabrir conversación' })).toBeVisible()
  await expectNoAccessibilityViolations(page)

  // It is now with the closed ones, read
  await page.getByRole('link', { name: 'Volver a los mensajes' }).click()
  await page.getByRole('link', { name: 'Cerradas' }).click()

  await expect(page).toHaveURL('/es/front-desk/messages?status=closed')
  await expect(page.getByRole('row').filter({ hasText: `${lastName}, Luz` })).toContainText(
    'Al día',
  )
})

test('the answers arrive live, with what is unread in the header', async ({ page, request }) => {
  await newPatient(page)
  const sent = await page.request.post('/api/conversations/me/messages', {
    data: { body: '¿Atienden los sábados?' },
  })
  const { conversation } = await sent.json()
  await request.post('/api/auth/login', { data: EMPLOYEE })
  const answer = (body: string) =>
    request.post(`/api/conversations/${conversation.id}/messages`, { data: { body } })

  // The front desk answers while the patient is on another page: the header says so
  await answer('Sí, de 9 a 13 horas.')

  const banner = page.getByRole('banner')
  await banner.getByRole('link', { name: 'Mensajes 1 sin leer' }).click()

  await expect(page).toHaveURL('/es/messages')
  const thread = page.getByRole('log', { name: 'Conversación' })
  await expect(thread).toContainText('Sí, de 9 a 13 horas.')
  // Read now: nothing unread
  await expect(banner.getByRole('link', { name: 'Mensajes', exact: true })).toBeVisible()

  // Another answer while the conversation is open: it appears without reloading, already read
  await answer('Lo esperamos.')

  await expect(thread.getByRole('listitem')).toHaveCount(3)
  await expect(thread.getByRole('listitem').last()).toContainText(/^Recepción · /)
  await expect(thread.getByRole('listitem').last()).toContainText('Lo esperamos.')
  await expect(banner.getByRole('link', { name: 'Mensajes', exact: true })).toBeVisible()
  await expectNoAccessibilityViolations(page)
})
