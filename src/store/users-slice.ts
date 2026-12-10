import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { AdminUser, StaffRole } from '@/admin/types'
import type { StaffUserValues } from '@/admin/user-rules'
import { ApiError, apiRequest } from '@/api/client'

// Why creating an account failed, as the form explains it (usersPage.createErrors)
export type CreateUserError = 'emailTaken' | 'invalidData' | 'network' | 'unknown'

// Why changing an account failed (usersPage.updateErrors)
export type UpdateUserError = 'notAllowed' | 'self' | 'notFound' | 'network' | 'unknown'

// The answers of POST /users: 409 an email already registered, 400 data the API did not accept,
// 0 no answer
const CREATE_ERRORS: Record<number, CreateUserError> = {
  0: 'network',
  400: 'invalidData',
  409: 'emailTaken',
}

// The answers of PATCH /users/:id: 400 the role of a patient or a doctor, 403 the
// administrator's own account, 404 an account that no longer exists, 0 no answer
const UPDATE_ERRORS: Record<number, UpdateUserError> = {
  0: 'network',
  400: 'notAllowed',
  403: 'self',
  404: 'notFound',
}

export const createStaffUser = createAsyncThunk<
  AdminUser,
  StaffUserValues,
  { rejectValue: CreateUserError }
>('users/create', async (values, { rejectWithValue }) => {
  try {
    const { user } = await apiRequest<{ user: AdminUser }>('/users', {
      method: 'POST',
      body: values,
    })
    return user
  } catch (error) {
    return rejectWithValue((error instanceof ApiError && CREATE_ERRORS[error.status]) || 'unknown')
  }
})

// Another role for a staff account, or an account turned off or on again. The API closes the
// sessions of an account that changes
export const updateUser = createAsyncThunk<
  AdminUser,
  { id: string; changes: { role: StaffRole } | { active: boolean } },
  { rejectValue: UpdateUserError }
>('users/update', async ({ id, changes }, { rejectWithValue }) => {
  try {
    const { user } = await apiRequest<{ user: AdminUser }>(`/users/${id}`, {
      method: 'PATCH',
      body: changes,
    })
    return user
  } catch (error) {
    return rejectWithValue((error instanceof ApiError && UPDATE_ERRORS[error.status]) || 'unknown')
  }
})

type UsersState = {
  creating: boolean
  createError: CreateUserError | null
  // The account being changed: one at a time, and only its row shows it
  updatingId: string | null
  // The last failure, with the account it belongs to
  updateError: { id: string; reason: UpdateUserError } | null
}

const initialState: UsersState = {
  creating: false,
  createError: null,
  updatingId: null,
  updateError: null,
}

export const usersSlice = createSlice({
  name: 'users',
  initialState,
  reducers: {
    // A new confirmation starts without the error of the last one
    updateErrorCleared: (state) => {
      state.updateError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createStaffUser.pending, (state) => {
        state.creating = true
        state.createError = null
      })
      .addCase(createStaffUser.fulfilled, (state) => {
        state.creating = false
      })
      .addCase(createStaffUser.rejected, (state, action) => {
        state.creating = false
        // No payload only if the request was aborted before it ended
        state.createError = action.payload ?? 'unknown'
      })
      .addCase(updateUser.pending, (state, action) => {
        state.updatingId = action.meta.arg.id
        state.updateError = null
      })
      .addCase(updateUser.fulfilled, (state) => {
        state.updatingId = null
      })
      .addCase(updateUser.rejected, (state, action) => {
        state.updatingId = null
        state.updateError = { id: action.meta.arg.id, reason: action.payload ?? 'unknown' }
      })
  },
  selectors: {
    selectCreatingUser: (state) => state.creating,
    selectCreateUserError: (state) => state.createError,
    selectUpdatingUserId: (state) => state.updatingId,
    selectUpdateUserError: (state) => state.updateError,
  },
})

export const { updateErrorCleared } = usersSlice.actions
export const {
  selectCreatingUser,
  selectCreateUserError,
  selectUpdatingUserId,
  selectUpdateUserError,
} = usersSlice.selectors
