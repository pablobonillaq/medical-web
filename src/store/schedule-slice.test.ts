import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { saveSchedule, selectSaveScheduleError, selectSavingSchedule } from './schedule-slice'
import { makeStore } from './store'

const blocks = [{ dayOfWeek: 1, start: '09:00', end: '13:00' }]

describe('saveSchedule', () => {
  it('replaces the whole week', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.put('*/api/doctors/:id/schedule', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ blocks: [{ id: 'block-1', ...blocks[0] }] })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(saveSchedule({ doctorId: 'doctor-1', blocks }))
    expect(selectSavingSchedule(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual({ url: '/api/doctors/doctor-1/schedule', body: { blocks } })
    expect(result.payload).toEqual([{ id: 'block-1', ...blocks[0] }])
    expect(selectSavingSchedule(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(http.put('*/api/doctors/:id/schedule', () => HttpResponse.json({}, { status })))
    const store = makeStore()

    await store.dispatch(saveSchedule({ doctorId: 'doctor-1', blocks }))

    expect(selectSaveScheduleError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.put('*/api/doctors/:id/schedule', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(saveSchedule({ doctorId: 'doctor-1', blocks }))

    expect(selectSaveScheduleError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(
      saveSchedule.rejected(new Error('Aborted'), 'request-id', { doctorId: 'doctor-1', blocks }),
    )

    expect(selectSaveScheduleError(store.getState())).toBe('unknown')
  })
})
