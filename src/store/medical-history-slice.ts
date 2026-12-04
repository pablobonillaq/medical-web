import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { MedicalHistory, MedicalHistoryFields } from '@/medical-records/types'

// Why saving failed, as the form explains it (patientRecordPage.errors in the dictionary)
export type SaveHistoryError = 'invalidData' | 'notAllowed' | 'network' | 'unknown'

// The answers of PUT /patients/:id/medical-history: 400 data the API did not accept; 403 and
// 404 when the doctor no longer treats the patient; 0 no answer
const SAVE_HISTORY_ERRORS: Record<number, SaveHistoryError> = {
  0: 'network',
  400: 'invalidData',
  403: 'notAllowed',
  404: 'notAllowed',
}

export const saveHistoryErrorFor = (error: unknown): SaveHistoryError =>
  (error instanceof ApiError && SAVE_HISTORY_ERRORS[error.status]) || 'unknown'

// The whole history at once: the API replaces it with what it gets (an empty text is null)
export const saveMedicalHistory = createAsyncThunk<
  MedicalHistory,
  { patientId: string; history: MedicalHistoryFields },
  { rejectValue: SaveHistoryError }
>('medicalHistory/save', async ({ patientId, history }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ medicalHistory: MedicalHistory }>(
      `/patients/${patientId}/medical-history`,
      { method: 'PUT', body: history },
    )
    return response.medicalHistory
  } catch (error) {
    return rejectWithValue(saveHistoryErrorFor(error))
  }
})

type MedicalHistoryState = {
  saving: boolean
  saveError: SaveHistoryError | null
}

const initialState: MedicalHistoryState = { saving: false, saveError: null }

export const medicalHistorySlice = createSlice({
  name: 'medicalHistory',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(saveMedicalHistory.pending, (state) => {
        state.saving = true
        state.saveError = null
      })
      .addCase(saveMedicalHistory.fulfilled, (state) => {
        state.saving = false
      })
      .addCase(saveMedicalHistory.rejected, (state, action) => {
        state.saving = false
        // No payload only if the request was aborted before it ended
        state.saveError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectSavingHistory: (state) => state.saving,
    selectSaveHistoryError: (state) => state.saveError,
  },
})

export const { selectSavingHistory, selectSaveHistoryError } = medicalHistorySlice.selectors
