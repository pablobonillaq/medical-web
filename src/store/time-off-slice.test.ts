import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  addTimeOff,
  removeErrorCleared,
  removeTimeOff,
  selectAddingTimeOff,
  selectAddTimeOffError,
  selectRemoveTimeOffError,
  selectRemovingTimeOff,
} from './time-off-slice'
import { makeStore } from './store'

const days = {
  doctorId: 'doctor-1',
  startsAt: '2026-12-10T06:00:00.000Z',
  endsAt: '2026-12-12T06:00:00.000Z',
}

describe('addTimeOff', () => {
  it('sends the days off and gives back the ones the API saved', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.post('*/api/doctors/:id/time-off', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json(
          { timeOff: { id: 'time-off-1', ...days, reason: 'Congreso' } },
          { status: 201 },
        )
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(addTimeOff({ ...days, reason: 'Congreso' }))
    expect(selectAddingTimeOff(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual({
      url: '/api/doctors/doctor-1/time-off',
      body: { startsAt: days.startsAt, endsAt: days.endsAt, reason: 'Congreso' },
    })
    expect(result.payload).toMatchObject({ id: 'time-off-1' })
    expect(selectAddingTimeOff(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [409, 'overlap'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(http.post('*/api/doctors/:id/time-off', () => HttpResponse.json({}, { status })))
    const store = makeStore()

    await store.dispatch(addTimeOff(days))

    expect(selectAddTimeOffError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.post('*/api/doctors/:id/time-off', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(addTimeOff(days))

    expect(selectAddTimeOffError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(addTimeOff.rejected(new Error('Aborted'), 'request-id', days))

    expect(selectAddTimeOffError(store.getState())).toBe('unknown')
  })
})

describe('removeTimeOff', () => {
  const which = { doctorId: 'doctor-1', id: 'time-off-1' }

  it('removes the days off, and says which ones while it does', async () => {
    let removed: string | undefined
    server.use(
      http.delete('*/api/doctors/:id/time-off/:timeOffId', ({ request }) => {
        removed = new URL(request.url).pathname
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(removeTimeOff(which))
    expect(selectRemovingTimeOff(store.getState())).toBe('time-off-1')
    const result = await pending

    expect(removed).toBe('/api/doctors/doctor-1/time-off/time-off-1')
    expect(result.payload).toBe('time-off-1')
    expect(selectRemovingTimeOff(store.getState())).toBeNull()
  })

  it.each([
    [404, 'notFound'],
    [403, 'unknown'],
  ] as const)('explains an answer %i as %s, until it is cleared', async (status, reason) => {
    server.use(
      http.delete('*/api/doctors/:id/time-off/:timeOffId', () => HttpResponse.json({}, { status })),
    )
    const store = makeStore()

    await store.dispatch(removeTimeOff(which))
    expect(selectRemoveTimeOffError(store.getState())).toBe(reason)
    expect(selectRemovingTimeOff(store.getState())).toBeNull()

    store.dispatch(removeErrorCleared())
    expect(selectRemoveTimeOffError(store.getState())).toBeNull()
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.delete('*/api/doctors/:id/time-off/:timeOffId', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(removeTimeOff(which))

    expect(selectRemoveTimeOffError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(removeTimeOff.rejected(new Error('Aborted'), 'request-id', which))

    expect(selectRemoveTimeOffError(store.getState())).toBe('unknown')
  })
})
