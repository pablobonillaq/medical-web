import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { ServiceValues } from '@/admin/service-rules'
import type { AdminService } from '@/admin/types'
import { ApiError, apiRequest } from '@/api/client'

// Why saving a service failed, as the form explains it (adminServicesPage.errors)
export type ServiceError = 'nameTaken' | 'invalidData' | 'notFound' | 'network' | 'unknown'

// The answers of POST /services and PATCH /services/:id: 409 a name another service has, 400
// data the API did not accept, 404 a service that no longer exists, 0 no answer
const SERVICE_ERRORS: Record<number, ServiceError> = {
  0: 'network',
  400: 'invalidData',
  404: 'notFound',
  409: 'nameTaken',
}

const serviceErrorFor = (error: unknown): ServiceError =>
  (error instanceof ApiError && SERVICE_ERRORS[error.status]) || 'unknown'

// A new service, active from the start
export const createService = createAsyncThunk<
  AdminService,
  ServiceValues,
  { rejectValue: ServiceError }
>('adminServices/create', async ({ description, ...values }, { rejectWithValue }) => {
  try {
    const { service } = await apiRequest<{ service: AdminService }>('/services', {
      method: 'POST',
      // The API takes no description as a missing field, not null
      body: { ...values, ...(description && { description }) },
    })
    return service
  } catch (error) {
    return rejectWithValue(serviceErrorFor(error))
  }
})

// Another name, description or duration, or the service offered or not anymore. Appointments
// already booked keep it
export const updateService = createAsyncThunk<
  AdminService,
  { id: string; changes: Partial<ServiceValues> | { active: boolean } },
  { rejectValue: ServiceError }
>('adminServices/update', async ({ id, changes }, { rejectWithValue }) => {
  try {
    const { service } = await apiRequest<{ service: AdminService }>(`/services/${id}`, {
      method: 'PATCH',
      body: changes,
    })
    return service
  } catch (error) {
    return rejectWithValue(serviceErrorFor(error))
  }
})

type AdminServicesState = {
  creating: boolean
  createError: ServiceError | null
  // The service being changed: one at a time, and only its row shows it
  updatingId: string | null
  updateError: { id: string; reason: ServiceError } | null
}

const initialState: AdminServicesState = {
  creating: false,
  createError: null,
  updatingId: null,
  updateError: null,
}

export const adminServicesSlice = createSlice({
  name: 'adminServices',
  initialState,
  reducers: {
    // An edit starts without the error of the last one
    serviceErrorCleared: (state) => {
      state.updateError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createService.pending, (state) => {
        state.creating = true
        state.createError = null
      })
      .addCase(createService.fulfilled, (state) => {
        state.creating = false
      })
      .addCase(createService.rejected, (state, action) => {
        state.creating = false
        // No payload only if the request was aborted before it ended
        state.createError = action.payload ?? 'unknown'
      })
      .addCase(updateService.pending, (state, action) => {
        state.updatingId = action.meta.arg.id
        state.updateError = null
      })
      .addCase(updateService.fulfilled, (state) => {
        state.updatingId = null
      })
      .addCase(updateService.rejected, (state, action) => {
        state.updatingId = null
        state.updateError = { id: action.meta.arg.id, reason: action.payload ?? 'unknown' }
      })
  },
  selectors: {
    selectCreatingService: (state) => state.creating,
    selectCreateServiceError: (state) => state.createError,
    selectUpdatingServiceId: (state) => state.updatingId,
    selectUpdateServiceError: (state) => state.updateError,
  },
})

export const { serviceErrorCleared } = adminServicesSlice.actions
export const {
  selectCreatingService,
  selectCreateServiceError,
  selectUpdatingServiceId,
  selectUpdateServiceError,
} = adminServicesSlice.selectors
