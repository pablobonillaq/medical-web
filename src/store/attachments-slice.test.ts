import { testAttachments } from '@mocks/medical-records'
import { server } from '@mocks/node'
import { fetchUploads, type SentUpload } from '@mocks/uploads'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  changeErrorCleared,
  reviewAttachment,
  selectAttachmentChangeError,
  selectChangingAttachment,
  selectUploadError,
  selectUploading,
  uploadAttachment,
  voidAttachment,
} from './attachments-slice'
import { makeStore } from './store'

const file = new File(['%PDF-1.7'], 'biometria.pdf', { type: 'application/pdf' })
const upload = { patientId: 'patient-1', file, category: 'lab_result' as const }

// The fields of an upload, as the thunk puts them in the FormData
const fields = async ({ body }: SentUpload) => {
  const file = body.get('file') as File
  return {
    file: await file.text(),
    name: file.name,
    category: body.get('category'),
    description: body.get('description'),
  }
}

describe('uploadAttachment', () => {
  it('sends the file and its fields as multipart/form-data', async () => {
    const sent = fetchUploads(() =>
      HttpResponse.json({ attachment: testAttachments[0] }, { status: 201 }),
    )
    const store = makeStore()

    const pending = store.dispatch(uploadAttachment({ ...upload, description: 'Noviembre' }))
    expect(selectUploading(store.getState())).toBe(true)
    const result = await pending
    await store.dispatch(uploadAttachment(upload))

    expect(sent.map(({ path }) => path)).toEqual([
      '/api/patients/patient-1/attachments',
      '/api/patients/patient-1/attachments',
    ])
    expect(await fields(sent[0])).toEqual({
      file: '%PDF-1.7',
      name: 'biometria.pdf',
      category: 'lab_result',
      description: 'Noviembre',
    })
    expect(await fields(sent[1])).toMatchObject({ category: 'lab_result', description: null })
    expect(result.payload).toEqual(testAttachments[0])
    expect(selectUploading(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [403, 'notAllowed'],
    [404, 'notAllowed'],
    [413, 'tooLarge'],
    [415, 'wrongType'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    fetchUploads(() => HttpResponse.json({}, { status }))
    const store = makeStore()

    await store.dispatch(uploadAttachment(upload))

    expect(selectUploadError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    fetchUploads(() => Promise.reject(new TypeError('fetch failed')))
    const store = makeStore()

    await store.dispatch(uploadAttachment(upload))

    expect(selectUploadError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(uploadAttachment.rejected(new Error('Aborted'), 'request-id', upload))

    expect(selectUploadError(store.getState())).toBe('unknown')
  })
})

describe('reviewAttachment and voidAttachment', () => {
  const which = { patientId: 'patient-1', id: 'file-1' }

  it('marks a file as reviewed, and says which one while it does', async () => {
    let asked: string | undefined
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/review', ({ request }) => {
        asked = new URL(request.url).pathname
        return HttpResponse.json({ attachment: testAttachments[0] })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(reviewAttachment(which))
    expect(selectChangingAttachment(store.getState())).toBe('file-1')
    await pending

    expect(asked).toBe('/api/patients/patient-1/attachments/file-1/review')
    expect(selectChangingAttachment(store.getState())).toBeNull()
  })

  it('voids a file with its reason', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/void', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ attachment: testAttachments[0] })
      }),
    )
    const store = makeStore()

    const result = await store.dispatch(voidAttachment({ ...which, reason: 'Es de otro' }))

    expect(sent).toEqual({
      url: '/api/patients/patient-1/attachments/file-1/void',
      body: { reason: 'Es de otro' },
    })
    expect(result.payload).toEqual(testAttachments[0])
  })

  it.each([
    [400, 'invalidData'],
    [403, 'notAllowed'],
    [404, 'notAllowed'],
    [409, 'alreadyChanged'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s, until it is cleared', async (status, reason) => {
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/void', () =>
        HttpResponse.json({}, { status }),
      ),
    )
    const store = makeStore()

    await store.dispatch(voidAttachment({ ...which, reason: 'Es de otro' }))
    expect(selectAttachmentChangeError(store.getState())).toBe(reason)
    expect(selectChangingAttachment(store.getState())).toBeNull()

    store.dispatch(changeErrorCleared())
    expect(selectAttachmentChangeError(store.getState())).toBeNull()
  })

  it('says so when the API cannot be reached', async () => {
    server.use(
      http.post('*/api/patients/:id/attachments/:attachmentId/review', () => HttpResponse.error()),
    )
    const store = makeStore()

    await store.dispatch(reviewAttachment(which))

    expect(selectAttachmentChangeError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(reviewAttachment.rejected(new Error('Aborted'), 'request-id', which))

    expect(selectAttachmentChangeError(store.getState())).toBe('unknown')
  })
})
