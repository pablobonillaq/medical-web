import { server } from '@mocks/node'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import {
  amendErrorCleared,
  amendNote,
  createNote,
  selectAmendingNote,
  selectAmendNoteError,
  selectCreateNoteError,
  selectCreatingNote,
} from './clinical-notes-slice'
import { makeStore } from './store'

const note = { subjective: 'Tos seca', objective: null, assessment: 'Rinitis', plan: 'Loratadina' }

describe('createNote', () => {
  it('sends the note, with its appointment when it has one', async () => {
    const sent: { url: string; body: unknown }[] = []
    server.use(
      http.post('*/api/patients/:id/notes', async ({ request }) => {
        sent.push({ url: new URL(request.url).pathname, body: await request.json() })
        return HttpResponse.json({ note: { id: 'note-1', ...note } }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(
      createNote({ patientId: 'patient-1', appointmentId: 'appointment-1', note }),
    )
    expect(selectCreatingNote(store.getState())).toBe(true)
    const result = await pending
    await store.dispatch(createNote({ patientId: 'patient-1', note }))

    expect(sent).toEqual([
      { url: '/api/patients/patient-1/notes', body: { appointmentId: 'appointment-1', ...note } },
      { url: '/api/patients/patient-1/notes', body: note },
    ])
    expect(result.payload).toMatchObject({ id: 'note-1' })
    expect(selectCreatingNote(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [403, 'notAllowed'],
    [404, 'notAllowed'],
    [409, 'appointmentTaken'],
    [500, 'unknown'],
  ] as const)('explains an answer %i as %s', async (status, reason) => {
    server.use(http.post('*/api/patients/:id/notes', () => HttpResponse.json({}, { status })))
    const store = makeStore()

    await store.dispatch(createNote({ patientId: 'patient-1', note }))

    expect(selectCreateNoteError(store.getState())).toBe(reason)
  })

  it('says so when the API cannot be reached', async () => {
    server.use(http.post('*/api/patients/:id/notes', () => HttpResponse.error()))
    const store = makeStore()

    await store.dispatch(createNote({ patientId: 'patient-1', note }))

    expect(selectCreateNoteError(store.getState())).toBe('network')
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(
      createNote.rejected(new Error('Aborted'), 'request-id', { patientId: 'p', note }),
    )

    expect(selectCreateNoteError(store.getState())).toBe('unknown')
  })
})

describe('amendNote', () => {
  const correction = { patientId: 'patient-1', noteId: 'note-1', note, reason: 'Dosis' }

  it('sends the corrected note and its reason', async () => {
    let sent: { url: string; body: unknown } | undefined
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', async ({ request }) => {
        sent = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json({ note: { id: 'note-2', ...note } }, { status: 201 })
      }),
    )
    const store = makeStore()

    const pending = store.dispatch(amendNote(correction))
    expect(selectAmendingNote(store.getState())).toBe(true)
    const result = await pending

    expect(sent).toEqual({
      url: '/api/patients/patient-1/notes/note-1/amendments',
      body: { ...note, reason: 'Dosis' },
    })
    expect(result.payload).toMatchObject({ id: 'note-2' })
    expect(selectAmendingNote(store.getState())).toBe(false)
  })

  it.each([
    [400, 'invalidData'],
    [403, 'notAllowed'],
    // A correction has no appointment: a 409 is unexpected
    [409, 'unknown'],
  ] as const)('explains an answer %i as %s, until it is cleared', async (status, reason) => {
    server.use(
      http.post('*/api/patients/:id/notes/:noteId/amendments', () =>
        HttpResponse.json({}, { status }),
      ),
    )
    const store = makeStore()

    await store.dispatch(amendNote(correction))
    expect(selectAmendNoteError(store.getState())).toBe(reason)

    store.dispatch(amendErrorCleared())
    expect(selectAmendNoteError(store.getState())).toBeNull()
  })

  it('counts a request that ended without an answer as unknown', () => {
    const store = makeStore()

    store.dispatch(amendNote.rejected(new Error('Aborted'), 'request-id', correction))

    expect(selectAmendNoteError(store.getState())).toBe('unknown')
  })
})
