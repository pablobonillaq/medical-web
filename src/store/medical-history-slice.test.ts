import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import type { MedicalHistoryFields } from '@/medical-records/types'
import {
  saveMedicalHistory,
  selectSaveHistoryError,
  selectSavingHistory,
} from './medical-history-slice'
import { makeStore } from './store'

const history: MedicalHistoryFields = {
  bloodType: 'O+',
  allergies: 'Penicilina',
  chronicConditions: '',
  currentMedications: '',
  surgicalHistory: '',
  familyHistory: '',
}

describe('saveMedicalHistory', () => {
  it('replaces the whole history', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.put('*/api/patients/:id/medical-history', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ medicalHistory: { id: 'history-1', ...history } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(saveMedicalHistory({ patientId: 'patient-1', history }))
    expect(selectSavingHistory(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual({ url: '/api/patients/patient-1/medical-history', body: history })
    expect(result.payload).toMatchObject({ id: 'history-1' })
    expect(selectSavingHistory(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [403, 'notAllowed'],
    [404, 'notAllowed'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(
      http.put('*/api/patients/:id/medical-history', () => HttpResponse.json({}, { status })),
    )
    const store = makeStore()

    await store.dispatch(saveMedicalHistory({ patientId: 'patient-1', history }))

    expect(selectSaveHistoryError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.put('*/api/patients/:id/medical-history', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(saveMedicalHistory({ patientId: 'patient-1', history }))

    expect(selectSaveHistoryError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(
      saveMedicalHistory.rejected(new Error('Aborted'), 'request-id', {
        patientId: 'patient-1',
        history,
      }),
    )

    expect(selectSaveHistoryError(store.getState())).toBe('unknown')
  })
})
