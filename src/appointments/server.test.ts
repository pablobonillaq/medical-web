import { testAppointment, testAvailability } from '@mocks/appointments'
import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAppointment,
  getAvailability,
  getMyAppointments,
  getPatientAppointments,
  getAgenda,
} from './server'

// next/headers only works inside a Next.js request: the session cookie is set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))

beforeEach(() => {
  vi.mocked(cookies).mockResolvedValue({
    get: () => ({ name: 'access_token', value: 'token' }),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
  vi.mocked(headers).mockResolvedValue(new Headers() as Awaited<ReturnType<typeof headers>>)
})

const query = { doctorId: 'doctor-1', serviceId: 'service-1', date: '2026-11-26' }

describe('getAvailability', () => {
  it('asks the API for the free times of the doctor, the service and the date', async () => {
    let url: URL | undefined
    server.use(
      http.get('http://localhost:3000/availability', ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json(testAvailability)
      }),
    )

    await expect(getAvailability(query)).resolves.toEqual(testAvailability)
    expect(Object.fromEntries(url!.searchParams)).toEqual(query)
  })

  it.each([400, 404])('is null when the API does not accept the question (%i)', async (status) => {
    server.use(http.get('*/availability', () => HttpResponse.json({}, { status })))

    await expect(getAvailability(query)).resolves.toBeNull()
  })

  it('fails when the API fails', async () => {
    server.use(http.get('*/availability', () => HttpResponse.json({}, { status: 500 })))

    await expect(getAvailability(query)).rejects.toMatchObject({ status: 500 })
  })
})

describe('getAppointment', () => {
  it('reads one appointment', async () => {
    await expect(getAppointment(testAppointment.id)).resolves.toEqual(testAppointment)
  })

  it.each([400, 404])("is null for an id that is not one of the patient's (%i)", async (status) => {
    server.use(http.get('*/appointments/:id', () => HttpResponse.json({}, { status })))

    await expect(getAppointment('someone-else')).resolves.toBeNull()
  })

  it('fails when the API cannot be reached', async () => {
    server.use(http.get('*/appointments/:id', () => HttpResponse.error()))

    await expect(getAppointment(testAppointment.id)).rejects.toMatchObject({ status: 0 })
  })
})

describe('getMyAppointments', () => {
  const now = new Date('2026-11-24T18:00:00.000Z')
  const asked = async (when: 'upcoming' | 'past', page?: number) => {
    let url: URL | undefined
    server.use(
      http.get('http://localhost:3000/appointments', ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ appointments: [], page: 1, pageSize: 10, total: 0 })
      }),
    )
    await getMyAppointments({ when, page, pageSize: 10, now })
    return Object.fromEntries(url!.searchParams)
  }

  it('asks for the upcoming appointments from now on, the nearest first', async () => {
    expect(await asked('upcoming')).toEqual({
      from: now.toISOString(),
      order: 'asc',
      page: '1',
      pageSize: '10',
    })
  })

  it('asks for one page of the past appointments, the latest first', async () => {
    expect(await asked('past', 3)).toEqual({
      to: now.toISOString(),
      order: 'desc',
      page: '3',
      pageSize: '10',
    })
  })
})

describe('getPatientAppointments', () => {
  it("asks for one page of a patient's appointments", async () => {
    let url: URL | undefined
    server.use(
      http.get('http://localhost:3000/appointments', ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ appointments: [], page: 1, pageSize: 10, total: 0 })
      }),
    )
    const now = new Date('2026-11-24T18:00:00.000Z')

    await getPatientAppointments('patient-1', { when: 'past', page: 2, pageSize: 10, now })

    expect(Object.fromEntries(url!.searchParams)).toEqual({
      to: now.toISOString(),
      order: 'desc',
      page: '2',
      pageSize: '10',
      patientId: 'patient-1',
    })
  })
})

describe('getAgenda', () => {
  const asked = async (doctorId?: string) => {
    let url: URL | undefined
    server.use(
      http.get('http://localhost:3000/appointments', ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ appointments: [], page: 1, pageSize: 100, total: 0 })
      }),
    )
    await getAgenda({ date: '2026-12-03', doctorId })
    return Object.fromEntries(url!.searchParams)
  }

  it("asks for the whole day at the clinic, earliest first, every doctor's", async () => {
    expect(await asked()).toEqual({
      from: '2026-12-03T06:00:00.000Z',
      to: '2026-12-04T06:00:00.000Z',
      order: 'asc',
      pageSize: '100',
    })
  })

  it("asks for one doctor's day", async () => {
    expect(await asked('doctor-1')).toMatchObject({ doctorId: 'doctor-1' })
  })
})
