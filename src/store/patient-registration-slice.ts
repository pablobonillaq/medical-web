import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { ProfileValues } from '@/patients/profile-schema'
import type { StaffPatient } from '@/patients/types'

// Why registering failed, as the form explains it (newPatientPage.errors in the dictionary)
export type RegisterPatientError = 'invalidData' | 'network' | 'unknown'

// The answers of POST /patients: 400 data the API did not accept, 0 no answer at all
const REGISTER_PATIENT_ERRORS: Record<number, RegisterPatientError> = {
  0: 'network',
  400: 'invalidData',
}

export const registerPatientErrorFor = (error: unknown): RegisterPatientError =>
  (error instanceof ApiError && REGISTER_PATIENT_ERRORS[error.status]) || 'unknown'

// The front desk registers a patient who has no account: the profile only, without an email
// to sign in with. The patient can still sign up later with their own email
export const registerPatient = createAsyncThunk<
  StaffPatient,
  ProfileValues,
  { rejectValue: RegisterPatientError }
>('patientRegistration/register', async (values, { rejectWithValue }) => {
  try {
    const { patient } = await apiRequest<{ patient: StaffPatient }>('/patients', {
      method: 'POST',
      body: values,
    })
    return patient
  } catch (error) {
    return rejectWithValue(registerPatientErrorFor(error))
  }
})

type PatientRegistrationState = {
  registering: boolean
  registerError: RegisterPatientError | null
}

const initialState: PatientRegistrationState = { registering: false, registerError: null }

export const patientRegistrationSlice = createSlice({
  name: 'patientRegistration',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(registerPatient.pending, (state) => {
        state.registering = true
        state.registerError = null
      })
      .addCase(registerPatient.fulfilled, (state) => {
        state.registering = false
      })
      .addCase(registerPatient.rejected, (state, action) => {
        state.registering = false
        // No payload only if the request was aborted before it ended
        state.registerError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectRegisteringPatient: (state) => state.registering,
    selectRegisterPatientError: (state) => state.registerError,
  },
})

export const { selectRegisteringPatient, selectRegisterPatientError } =
  patientRegistrationSlice.selectors
