import { testAdminDoctors, testAdminServices } from '@mocks/admin'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  createDoctor,
  doctorErrorCleared,
  selectCreateDoctorError,
  selectCreatingDoctor,
  selectUpdateDoctorError,
  selectUpdatingDoctorId,
  setDoctorServices,
  updateDoctor,
} from './admin-doctors-slice'
import { makeStore } from './store'

const [garay] = testAdminDoctors
const profile = {
  firstName: 'Elena',
  lastName: 'Soto',
  specialty: 'Cardiología',
  licenseNumber: '1357924',
}
const values = { ...profile, email: 'dra.soto@clinica.test', password: 'una-contraseña' }

describe('createDoctor', () => {
  it('creates the doctor with their account', async () => {
    const sent: unknown[] = []
    server.use(
      http.post('*/api/doctors', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({ doctor: { ...garay, ...profile } }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(createDoctor(values))
    expect(selectCreatingDoctor(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual([values])
    expect(result.payload).toMatchObject({ firstName: 'Elena' })
    expect(selectCreatingDoctor(store.getState())).toBe(false)
  })

  it.each([
    ['taken', () => HttpResponse.json({}, { status: 409 })],
    ['invalidData', () => HttpResponse.json({}, { status: 400 })],
    ['network', () => HttpResponse.error()],
    ['unknown', () => HttpResponse.json({}, { status: 500 })],
  ])('explains a failure as %s', async (reason, failure) => {
    server.use(http.post('*/api/doctors', failure))
    const store = makeStore()

    await store.dispatch(createDoctor(values))

    expect(selectCreateDoctorError(store.getState())).toBe(reason)
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(createDoctor.rejected(new Error('Aborted'), 'request-id', values))

    expect(selectCreateDoctorError(store.getState())).toBe('unknown')
  })
})

describe('updateDoctor', () => {
  const change = { id: garay.id, changes: profile }

  it('changes the profile, one doctor at a time', async () => {
    let asked: { path: string; body: unknown } | undefined
    server.use(
      http.patch('*/api/doctors/:id', async ({ request }) => {
        asked = { path: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ doctor: { ...garay, ...profile } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(updateDoctor(change))
    expect(selectUpdatingDoctorId(store.getState())).toBe(garay.id)
    const result = await pending

    expect(asked).toEqual({ path: `/api/doctors/${garay.id}`, body: profile })
    expect(result.payload).toMatchObject({ lastName: 'Soto' })
    expect(selectUpdatingDoctorId(store.getState())).toBeNull()
  })

  it.each([
    ['taken', () => HttpResponse.json({}, { status: 409 })],
    ['notFound', () => HttpResponse.json({}, { status: 404 })],
    ['network', () => HttpResponse.error()],
  ])('explains a failure as %s, for that doctor', async (reason, failure) => {
    server.use(http.patch('*/api/doctors/:id', failure))
    const store = makeStore()

    await store.dispatch(updateDoctor(change))

    expect(selectUpdateDoctorError(store.getState())).toEqual({ id: garay.id, reason })
  })
})

describe('setDoctorServices', () => {
  const ultrasound = testAdminServices[1]
  const services = { id: garay.id, serviceIds: [ultrasound.id] }

  it('sends all the services at once', async () => {
    let asked: { method: string; path: string; body: unknown } | undefined
    server.use(
      http.put('*/api/doctors/:id/services', async ({ request }) => {
        asked = {
          method: request.method,
          path: new URL(request.url).pathname,
          body: await request.json(),
        }
        return HttpResponse.json({ doctor: { ...garay, services: [ultrasound] } })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(setDoctorServices(services))
    expect(selectUpdatingDoctorId(store.getState())).toBe(garay.id)
    const result = await pending

    expect(asked).toEqual({
      method: 'PUT',
      path: `/api/doctors/${garay.id}/services`,
      body: { serviceIds: [ultrasound.id] },
    })
    expect(result.payload).toMatchObject({ services: [{ name: 'Ultrasonido' }] })
    expect(selectUpdatingDoctorId(store.getState())).toBeNull()
  })

  it('explains a service the clinic no longer offers as invalid data', async () => {
    server.use(http.put('*/api/doctors/:id/services', () => HttpResponse.json({}, { status: 400 })))
    const store = makeStore()

    await store.dispatch(setDoctorServices(services))

    expect(selectUpdateDoctorError(store.getState())).toEqual({
      id: garay.id,
      reason: 'invalidData',
    })
  })

  it('counts a request that ended without an answer as unknown, and forgets it when asked', () => {
    const store = makeStore()

    store.dispatch(setDoctorServices.rejected(new Error('Aborted'), 'request-id', services))
    expect(selectUpdateDoctorError(store.getState())).toEqual({ id: garay.id, reason: 'unknown' })

    store.dispatch(doctorErrorCleared())
    expect(selectUpdateDoctorError(store.getState())).toBeNull()
  })
})
