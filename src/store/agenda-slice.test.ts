import { testAppointment } from '@mocks/appointments'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { selectAgendaChangeError, selectChangingId, setAppointmentStatus } from './agenda-slice'
import { makeStore } from './store'

const { id } = testAppointment

describe('setAppointmentStatus', () => {
  it('sets the status, showing which appointment changes meanwhile', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.patch('*/api/appointments/:id/status', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ appointment: { ...testAppointment, status: 'completed' } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(setAppointmentStatus({ id, status: 'completed' }))
    expect(selectChangingId(store.getState())).toBe(id)
    const result = await pending

    expect(sent).toEqual({ url: `/api/appointments/${id}/status`, body: { status: 'completed' } })
    expect(result.payload).toMatchObject({ status: 'completed' })
    expect(selectChangingId(store.getState())).toBeNull()
  })

  it.each([
    [400, 'notAllowed'],
    [409, 'alreadyChanged'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s, for that appointment', async (status, reason) => {
    server.use(http.patch('*/api/appointments/:id/status', () => HttpResponse.json({}, { status })))
    const store = makeStore()

    await store.dispatch(setAppointmentStatus({ id, status: 'confirmed' }))

    expect(selectAgendaChangeError(store.getState())).toEqual({ id, reason })
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.patch('*/api/appointments/:id/status', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(setAppointmentStatus({ id, status: 'no_show' }))

    expect(selectAgendaChangeError(store.getState())).toEqual({ id, reason: 'network' })
  })

  it('counts a change that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(
      setAppointmentStatus.rejected(new Error('Aborted'), 'request-id', { id, status: 'no_show' }),
    )

    expect(selectAgendaChangeError(store.getState())).toEqual({ id, reason: 'unknown' })
  })
})
