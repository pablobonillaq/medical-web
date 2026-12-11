import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { DoctorProfileValues, NewDoctorValues } from '@/admin/doctor-rules'
import type { AdminDoctor } from '@/admin/types'
import { ApiError, apiRequest } from '@/api/client'

// Why saving a doctor failed, as the forms explain it (adminDoctorsPage.errors): 409 an email or
// a license number already registered, 400 data the API did not accept (also services the
// clinic no longer offers), 404 a doctor that no longer exists, 0 no answer
export type DoctorError = 'taken' | 'invalidData' | 'notFound' | 'network' | 'unknown'

const DOCTOR_ERRORS: Record<number, DoctorError> = {
  0: 'network',
  400: 'invalidData',
  404: 'notFound',
  409: 'taken',
}

const doctorErrorFor = (error: unknown): DoctorError =>
  (error instanceof ApiError && DOCTOR_ERRORS[error.status]) || 'unknown'

// A doctor's account and profile at once, still without services
export const createDoctor = createAsyncThunk<
  AdminDoctor,
  NewDoctorValues,
  { rejectValue: DoctorError }
>('adminDoctors/create', async (values, { rejectWithValue }) => {
  try {
    const { doctor } = await apiRequest<{ doctor: AdminDoctor }>('/doctors', {
      method: 'POST',
      body: values,
    })
    return doctor
  } catch (error) {
    return rejectWithValue(doctorErrorFor(error))
  }
})

// Another name, specialty or license number
export const updateDoctor = createAsyncThunk<
  AdminDoctor,
  { id: string; changes: DoctorProfileValues },
  { rejectValue: DoctorError }
>('adminDoctors/update', async ({ id, changes }, { rejectWithValue }) => {
  try {
    const { doctor } = await apiRequest<{ doctor: AdminDoctor }>(`/doctors/${id}`, {
      method: 'PATCH',
      body: changes,
    })
    return doctor
  } catch (error) {
    return rejectWithValue(doctorErrorFor(error))
  }
})

// The services a doctor offers, all of them at once
export const setDoctorServices = createAsyncThunk<
  AdminDoctor,
  { id: string; serviceIds: string[] },
  { rejectValue: DoctorError }
>('adminDoctors/setServices', async ({ id, serviceIds }, { rejectWithValue }) => {
  try {
    const { doctor } = await apiRequest<{ doctor: AdminDoctor }>(`/doctors/${id}/services`, {
      method: 'PUT',
      body: { serviceIds },
    })
    return doctor
  } catch (error) {
    return rejectWithValue(doctorErrorFor(error))
  }
})

type AdminDoctorsState = {
  creating: boolean
  createError: DoctorError | null
  // The doctor being changed (profile or services): one at a time
  updatingId: string | null
  updateError: { id: string; reason: DoctorError } | null
}

const initialState: AdminDoctorsState = {
  creating: false,
  createError: null,
  updatingId: null,
  updateError: null,
}

export const adminDoctorsSlice = createSlice({
  name: 'adminDoctors',
  initialState,
  reducers: {
    // A dialog opens without the error of the last change
    doctorErrorCleared: (state) => {
      state.updateError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createDoctor.pending, (state) => {
        state.creating = true
        state.createError = null
      })
      .addCase(createDoctor.fulfilled, (state) => {
        state.creating = false
      })
      .addCase(createDoctor.rejected, (state, action) => {
        state.creating = false
        // No payload only if the request was aborted before it ended
        state.createError = action.payload ?? 'unknown'
      })
    for (const thunk of [updateDoctor, setDoctorServices]) {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.updatingId = action.meta.arg.id
          state.updateError = null
        })
        .addCase(thunk.fulfilled, (state) => {
          state.updatingId = null
        })
        .addCase(thunk.rejected, (state, action) => {
          state.updatingId = null
          state.updateError = { id: action.meta.arg.id, reason: action.payload ?? 'unknown' }
        })
    }
  },
  selectors: {
    selectCreatingDoctor: (state) => state.creating,
    selectCreateDoctorError: (state) => state.createError,
    selectUpdatingDoctorId: (state) => state.updatingId,
    selectUpdateDoctorError: (state) => state.updateError,
  },
})

export const { doctorErrorCleared } = adminDoctorsSlice.actions
export const {
  selectCreatingDoctor,
  selectCreateDoctorError,
  selectUpdatingDoctorId,
  selectUpdateDoctorError,
} = adminDoctorsSlice.selectors
