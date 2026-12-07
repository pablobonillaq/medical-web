import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { NoteVersion, SoapFields } from '@/medical-records/types'

// Why writing a note failed, as the form explains it (clinicalNotes.errors in the dictionary)
export type NoteError = 'invalidData' | 'appointmentTaken' | 'notAllowed' | 'network' | 'unknown'

// Why correcting one failed (clinicalNotes.amendErrors): a correction has no appointment
export type AmendError = Exclude<NoteError, 'appointmentTaken'>

// The answers of POST /patients/:id/notes and of its corrections: 400 data the API did not
// accept, 409 an appointment that already has a note, 403 and 404 a doctor who may not write it
// (they no longer treat the patient, or did not write the note they correct), 0 no answer
const NOTE_ERRORS: Record<number, NoteError> = {
  0: 'network',
  400: 'invalidData',
  403: 'notAllowed',
  404: 'notAllowed',
  409: 'appointmentTaken',
}

export const noteErrorFor = (error: unknown): NoteError =>
  (error instanceof ApiError && NOTE_ERRORS[error.status]) || 'unknown'

const amendErrorFor = (error: unknown): AmendError => {
  const reason = noteErrorFor(error)
  return reason === 'appointmentTaken' ? 'unknown' : reason
}

export const createNote = createAsyncThunk<
  NoteVersion,
  { patientId: string; appointmentId?: string; note: SoapFields },
  { rejectValue: NoteError }
>('clinicalNotes/create', async ({ patientId, appointmentId, note }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ note: NoteVersion }>(`/patients/${patientId}/notes`, {
      method: 'POST',
      body: { ...(appointmentId && { appointmentId }), ...note },
    })
    return response.note
  } catch (error) {
    return rejectWithValue(noteErrorFor(error))
  }
})

// A correction is the whole corrected note and its reason, saved next to the original
export const amendNote = createAsyncThunk<
  NoteVersion,
  { patientId: string; noteId: string; note: SoapFields; reason: string },
  { rejectValue: AmendError }
>('clinicalNotes/amend', async ({ patientId, noteId, note, reason }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ note: NoteVersion }>(
      `/patients/${patientId}/notes/${noteId}/amendments`,
      { method: 'POST', body: { ...note, reason } },
    )
    return response.note
  } catch (error) {
    return rejectWithValue(amendErrorFor(error))
  }
})

type ClinicalNotesState = {
  creating: boolean
  createError: NoteError | null
  amending: boolean
  amendError: AmendError | null
}

const initialState: ClinicalNotesState = {
  creating: false,
  createError: null,
  amending: false,
  amendError: null,
}

export const clinicalNotesSlice = createSlice({
  name: 'clinicalNotes',
  initialState,
  reducers: {
    // A new correction starts without the error of the last one
    amendErrorCleared: (state) => {
      state.amendError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createNote.pending, (state) => {
        state.creating = true
        state.createError = null
      })
      .addCase(createNote.fulfilled, (state) => {
        state.creating = false
      })
      .addCase(createNote.rejected, (state, action) => {
        state.creating = false
        // No payload only if the request was aborted before it ended
        state.createError = action.payload ?? 'unknown'
      })
      .addCase(amendNote.pending, (state) => {
        state.amending = true
        state.amendError = null
      })
      .addCase(amendNote.fulfilled, (state) => {
        state.amending = false
      })
      .addCase(amendNote.rejected, (state, action) => {
        state.amending = false
        state.amendError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectCreatingNote: (state) => state.creating,
    selectCreateNoteError: (state) => state.createError,
    selectAmendingNote: (state) => state.amending,
    selectAmendNoteError: (state) => state.amendError,
  },
})

export const { amendErrorCleared } = clinicalNotesSlice.actions
export const {
  selectCreatingNote,
  selectCreateNoteError,
  selectAmendingNote,
  selectAmendNoteError,
} = clinicalNotesSlice.selectors
