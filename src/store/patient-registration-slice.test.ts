import { server } from '@mocks/node'
import { testWalkIn } from '@mocks/patients'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  registerPatient,
  selectRegisteringPatient,
  selectRegisterPatientError,
} from './patient-registration-slice'
import { makeStore } from './store'

const values = {
  firstName: 'Ramón',
  lastName: 'Ortega Salas',
  birthDate: '1958-03-14',
  phone: '5587654321',
  contactEmail: null,
  emailRemindersOptIn: false,
  whatsappOptIn: false,
}

describe('registerPatient', () => {
  it('registers the patient', async () => {
    let sent: unknown
    server.use(
      http.post('*/api/patients', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ patient: testWalkIn }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(registerPatient(values))
    expect(selectRegisteringPatient(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual(values)
    expect(result.payload).toEqual(testWalkIn)
    expect(selectRegisteringPatient(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(http.post('*/api/patients', () => HttpResponse.json({}, { status })))
    const store = makeStore()

    await store.dispatch(registerPatient(values))

    expect(selectRegisterPatientError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.post('*/api/patients', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(registerPatient(values))

    expect(selectRegisterPatientError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(registerPatient.rejected(new Error('Aborted'), 'request-id', values))

    expect(selectRegisterPatientError(store.getState())).toBe('unknown')
  })
})
