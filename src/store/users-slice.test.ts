import { testAdminUsers } from '@mocks/admin'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { makeStore } from './store'
import {
  createStaffUser,
  selectCreateUserError,
  selectCreatingUser,
  selectUpdateUserError,
  selectUpdatingUserId,
  updateErrorCleared,
  updateUser,
} from './users-slice'

const values = { email: 'nueva@clinica.test', password: '12345678', role: 'employee' } as const
const [, turnedOff] = testAdminUsers

describe('createStaffUser', () => {
  it('creates the account', async () => {
    let sent: unknown
    server.use(
      http.post('*/api/users', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ user: { ...turnedOff, ...values } }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(createStaffUser(values))
    expect(selectCreatingUser(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual(values)
    expect(result.payload).toMatchObject({ email: 'nueva@clinica.test' })
    expect(selectCreatingUser(store.getState())).toBe(false)
  })

  it.each([
    ['emailTaken', () => HttpResponse.json({}, { status: 409 })],
    ['invalidData', () => HttpResponse.json({}, { status: 400 })],
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s', async (reason, failure) => {
    server.use(http.post('*/api/users', failure))
    const store = makeStore()

    await store.dispatch(createStaffUser(values))

    expect(selectCreateUserError(store.getState())).toBe(reason)
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(createStaffUser.rejected(new Error('Aborted'), 'request-id', values))

    expect(selectCreateUserError(store.getState())).toBe('unknown')
  })
})

describe('updateUser', () => {
  const turnOn = { id: turnedOff.id, changes: { active: true } }

  it('changes the account, one at a time', async () => {
    let asked: { path: string; body: unknown } | undefined
    server.use(
      http.patch('*/api/users/:id', async ({ request }) => {
        asked = { path: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ user: { ...turnedOff, active: true } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(updateUser(turnOn))
    expect(selectUpdatingUserId(store.getState())).toBe(turnedOff.id)
    const result = await pending

    expect(asked).toEqual({ path: `/api/users/${turnedOff.id}`, body: { active: true } })
    expect(result.payload).toMatchObject({ active: true })
    expect(selectUpdatingUserId(store.getState())).toBeNull()
  })

  it.each([
    ['notAllowed', () => HttpResponse.json({}, { status: 400 })],
    ['self', () => HttpResponse.json({}, { status: 403 })],
    ['notFound', () => HttpResponse.json({}, { status: 404 })],
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s, for that account', async (reason, failure) => {
    server.use(http.patch('*/api/users/:id', failure))
    const store = makeStore()

    await store.dispatch(updateUser(turnOn))

    expect(selectUpdateUserError(store.getState())).toEqual({ id: turnedOff.id, reason })
  })

  it('counts a request that ended without an answer as unknown, and forgets it when asked', () => {
    const store = makeStore()

    store.dispatch(updateUser.rejected(new Error('Aborted'), 'request-id', turnOn))
    expect(selectUpdateUserError(store.getState())).toEqual({ id: turnedOff.id, reason: 'unknown' })

    store.dispatch(updateErrorCleared())
    expect(selectUpdateUserError(store.getState())).toBeNull()
  })
})
