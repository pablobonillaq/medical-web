import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { TimeOff } from '@/doctors/types'

// Why adding failed, as the form explains it (doctorTimeOffPage.errors in the dictionary)
export type AddTimeOffError = 'invalidData' | 'overlap' | 'network' | 'unknown'

// Why removing failed (doctorTimeOffPage.removeErrors)
export type RemoveTimeOffError = 'notFound' | 'network' | 'unknown'

// The answers of POST /doctors/:id/time-off: 400 dates the API did not accept, 409 days that
// overlap others of the doctor, 0 no answer
const ADD_TIME_OFF_ERRORS: Record<number, AddTimeOffError> = {
  0: 'network',
  400: 'invalidData',
  409: 'overlap',
}

// The answers of DELETE /doctors/:id/time-off/:timeOffId: 404 already removed, 0 no answer
const REMOVE_TIME_OFF_ERRORS: Record<number, RemoveTimeOffError> = {
  0: 'network',
  404: 'notFound',
}

export const addTimeOffErrorFor = (error: unknown): AddTimeOffError =>
  (error instanceof ApiError && ADD_TIME_OFF_ERRORS[error.status]) || 'unknown'

export const removeTimeOffErrorFor = (error: unknown): RemoveTimeOffError =>
  (error instanceof ApiError && REMOVE_TIME_OFF_ERRORS[error.status]) || 'unknown'

export const addTimeOff = createAsyncThunk<
  TimeOff,
  { doctorId: string; startsAt: string; endsAt: string; reason?: string },
  { rejectValue: AddTimeOffError }
>('timeOff/add', async ({ doctorId, ...body }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ timeOff: TimeOff }>(`/doctors/${doctorId}/time-off`, {
      method: 'POST',
      body,
    })
    return response.timeOff
  } catch (error) {
    return rejectWithValue(addTimeOffErrorFor(error))
  }
})

// The API answers 204 No Content: the thunk gives back the id it removed
export const removeTimeOff = createAsyncThunk<
  string,
  { doctorId: string; id: string },
  { rejectValue: RemoveTimeOffError }
>('timeOff/remove', async ({ doctorId, id }, { rejectWithValue }) => {
  try {
    await apiRequest(`/doctors/${doctorId}/time-off/${id}`, { method: 'DELETE' })
    return id
  } catch (error) {
    return rejectWithValue(removeTimeOffErrorFor(error))
  }
})

type TimeOffState = {
  adding: boolean
  addError: AddTimeOffError | null
  // The id of the time off being removed, if any
  removing: string | null
  removeError: RemoveTimeOffError | null
}

const initialState: TimeOffState = {
  adding: false,
  addError: null,
  removing: null,
  removeError: null,
}

export const timeOffSlice = createSlice({
  name: 'timeOff',
  initialState,
  reducers: {
    // A new confirmation starts without the error of the last one
    removeErrorCleared: (state) => {
      state.removeError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(addTimeOff.pending, (state) => {
        state.adding = true
        state.addError = null
      })
      .addCase(addTimeOff.fulfilled, (state) => {
        state.adding = false
      })
      .addCase(addTimeOff.rejected, (state, action) => {
        state.adding = false
        // No payload only if the request was aborted before it ended
        state.addError = action.payload ?? 'unknown'
      })
      .addCase(removeTimeOff.pending, (state, action) => {
        state.removing = action.meta.arg.id
        state.removeError = null
      })
      .addCase(removeTimeOff.fulfilled, (state) => {
        state.removing = null
      })
      .addCase(removeTimeOff.rejected, (state, action) => {
        state.removing = null
        state.removeError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectAddingTimeOff: (state) => state.adding,
    selectAddTimeOffError: (state) => state.addError,
    selectRemovingTimeOff: (state) => state.removing,
    selectRemoveTimeOffError: (state) => state.removeError,
  },
})

export const { removeErrorCleared } = timeOffSlice.actions
export const {
  selectAddingTimeOff,
  selectAddTimeOffError,
  selectRemovingTimeOff,
  selectRemoveTimeOffError,
} = timeOffSlice.selectors
