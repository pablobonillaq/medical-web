import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { Appointment } from '@/appointments/types'

// What the front desk sets from the agenda: the patient will come, came, or did not come
export type AgendaStatus = 'confirmed' | 'completed' | 'no_show'

// Why a change failed, as the agenda explains it (agendaPage.errors in the dictionary)
export type AgendaChangeError = 'notAllowed' | 'alreadyChanged' | 'network' | 'unknown'

// The answers of PATCH /appointments/:id/status: 400 not at this moment (confirming after the
// start, the attendance before it), 409 the appointment changed in the meantime, 0 no answer
const AGENDA_CHANGE_ERRORS: Record<number, AgendaChangeError> = {
  0: 'network',
  400: 'notAllowed',
  409: 'alreadyChanged',
}

export const agendaChangeErrorFor = (error: unknown): AgendaChangeError =>
  (error instanceof ApiError && AGENDA_CHANGE_ERRORS[error.status]) || 'unknown'

export const setAppointmentStatus = createAsyncThunk<
  Appointment,
  { id: string; status: AgendaStatus },
  { rejectValue: AgendaChangeError }
>('agenda/setStatus', async ({ id, status }, { rejectWithValue }) => {
  try {
    const { appointment } = await apiRequest<{ appointment: Appointment }>(
      `/appointments/${id}/status`,
      { method: 'PATCH', body: { status } },
    )
    return appointment
  } catch (error) {
    return rejectWithValue(agendaChangeErrorFor(error))
  }
})

type AgendaState = {
  // The appointment being changed: one at a time, and only its row shows it
  changingId: string | null
  // The last failure, with the appointment it belongs to
  changeError: { id: string; reason: AgendaChangeError } | null
}

const initialState: AgendaState = { changingId: null, changeError: null }

export const agendaSlice = createSlice({
  name: 'agenda',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(setAppointmentStatus.pending, (state, action) => {
        state.changingId = action.meta.arg.id
        state.changeError = null
      })
      .addCase(setAppointmentStatus.fulfilled, (state) => {
        state.changingId = null
      })
      .addCase(setAppointmentStatus.rejected, (state, action) => {
        state.changingId = null
        // No payload only if the request was aborted before it ended
        state.changeError = { id: action.meta.arg.id, reason: action.payload ?? 'unknown' }
      })
  },
  selectors: {
    selectChangingId: (state) => state.changingId,
    selectAgendaChangeError: (state) => state.changeError,
  },
})

export const { selectChangingId, selectAgendaChangeError } = agendaSlice.selectors
