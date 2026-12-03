import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { ScheduleBlock } from '@/doctors/types'

// Why saving failed, as the form explains it (doctorSchedulePage.errors in the dictionary)
export type SaveScheduleError = 'invalidData' | 'network' | 'unknown'

// The answers of PUT /doctors/:id/schedule: 400 a schedule the API did not accept, 0 no answer
const SAVE_SCHEDULE_ERRORS: Record<number, SaveScheduleError> = {
  0: 'network',
  400: 'invalidData',
}

export const saveScheduleErrorFor = (error: unknown): SaveScheduleError =>
  (error instanceof ApiError && SAVE_SCHEDULE_ERRORS[error.status]) || 'unknown'

// The whole week at once: the API replaces the schedule with the blocks it gets
export const saveSchedule = createAsyncThunk<
  ScheduleBlock[],
  { doctorId: string; blocks: ScheduleBlock[] },
  { rejectValue: SaveScheduleError }
>('schedule/save', async ({ doctorId, blocks }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ blocks: ScheduleBlock[] }>(
      `/doctors/${doctorId}/schedule`,
      { method: 'PUT', body: { blocks } },
    )
    return response.blocks
  } catch (error) {
    return rejectWithValue(saveScheduleErrorFor(error))
  }
})

type ScheduleState = {
  saving: boolean
  saveError: SaveScheduleError | null
}

const initialState: ScheduleState = { saving: false, saveError: null }

export const scheduleSlice = createSlice({
  name: 'schedule',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(saveSchedule.pending, (state) => {
        state.saving = true
        state.saveError = null
      })
      .addCase(saveSchedule.fulfilled, (state) => {
        state.saving = false
      })
      .addCase(saveSchedule.rejected, (state, action) => {
        state.saving = false
        // No payload only if the request was aborted before it ended
        state.saveError = action.payload ?? 'unknown'
      })
  },
  selectors: {
    selectSavingSchedule: (state) => state.saving,
    selectSaveScheduleError: (state) => state.saveError,
  },
})

export const { selectSavingSchedule, selectSaveScheduleError } = scheduleSlice.selectors
