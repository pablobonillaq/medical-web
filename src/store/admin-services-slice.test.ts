import { testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  createService,
  selectCreateServiceError,
  selectCreatingService,
  selectUpdateServiceError,
  selectUpdatingServiceId,
  serviceErrorCleared,
  updateService,
} from './admin-services-slice'
import { makeStore } from './store'

const [consultation] = testAdminServices
const values = { name: 'Nutrición', description: null, durationMinutes: 45 }

describe('createService', () => {
  it('creates the service, sending no description when there is none', async () => {
    const sent: unknown[] = []
    server.use(
      http.post('*/api/services', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({ service: { ...consultation, ...values } }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(createService(values))
    expect(selectCreatingService(store.getState())).toBe(true)
    const result = await pending
    await store.dispatch(createService({ ...values, description: 'Plan de alimentación' }))

    expect(sent).toEqual([
      { name: 'Nutrición', durationMinutes: 45 },
      { name: 'Nutrición', durationMinutes: 45, description: 'Plan de alimentación' },
    ])
    expect(result.payload).toMatchObject({ name: 'Nutrición' })
    expect(selectCreatingService(store.getState())).toBe(false)
  })

  it.each([
    ['nameTaken', () => HttpResponse.json({}, { status: 409 })],
    ['invalidData', () => HttpResponse.json({}, { status: 400 })],
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s', async (reason, failure) => {
    server.use(http.post('*/api/services', failure))
    const store = makeStore()

    await store.dispatch(createService(values))

    expect(selectCreateServiceError(store.getState())).toBe(reason)
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(createService.rejected(new Error('Aborted'), 'request-id', values))

    expect(selectCreateServiceError(store.getState())).toBe('unknown')
  })
})

describe('updateService', () => {
  const stop = { id: consultation.id, changes: { active: false } }

  it('changes the service, one at a time', async () => {
    let asked: { path: string; body: unknown } | undefined
    server.use(
      http.patch('*/api/services/:id', async ({ request }) => {
        asked = { path: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ service: { ...consultation, active: false } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(updateService(stop))
    expect(selectUpdatingServiceId(store.getState())).toBe(consultation.id)
    const result = await pending

    expect(asked).toEqual({ path: `/api/services/${consultation.id}`, body: { active: false } })
    expect(result.payload).toMatchObject({ active: false })
    expect(selectUpdatingServiceId(store.getState())).toBeNull()
  })

  it.each([
    ['nameTaken', () => HttpResponse.json({}, { status: 409 })],
    ['notFound', () => HttpResponse.json({}, { status: 404 })],
    ['network', () => HttpResponse.error()],
  ])('explains a failure as %s, for that service', async (reason, failure) => {
    server.use(http.patch('*/api/services/:id', failure))
    const store = makeStore()

    await store.dispatch(updateService(stop))

    expect(selectUpdateServiceError(store.getState())).toEqual({ id: consultation.id, reason })
  })

  it('counts a request that ended without an answer as unknown, and forgets it when asked', () => {
    const store = makeStore()

    store.dispatch(updateService.rejected(new Error('Aborted'), 'request-id', stop))
    expect(selectUpdateServiceError(store.getState())).toEqual({
      id: consultation.id,
      reason: 'unknown',
    })

    store.dispatch(serviceErrorCleared())
    expect(selectUpdateServiceError(store.getState())).toBeNull()
  })
})
