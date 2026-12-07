import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { ApiError, apiRequest } from '@/api/client'
import type { Attachment, AttachmentCategory } from '@/medical-records/types'

// Why an upload failed, as the form explains it (attachments.uploadErrors in the dictionary)
export type UploadError =
  'invalidData' | 'tooLarge' | 'wrongType' | 'notAllowed' | 'network' | 'unknown'

// Why reviewing or voiding a file failed (attachments.changeErrors)
export type ChangeError = 'invalidData' | 'alreadyChanged' | 'notAllowed' | 'network' | 'unknown'

// The answers of POST /patients/:id/attachments: 400 data the API did not accept, 413 a file over
// 10 MB, 415 content that is not a PDF nor an image it takes, 403 and 404 a visitor who may not
// upload to this record, 0 no answer
const UPLOAD_ERRORS: Record<number, UploadError> = {
  0: 'network',
  400: 'invalidData',
  403: 'notAllowed',
  404: 'notAllowed',
  413: 'tooLarge',
  415: 'wrongType',
}

// The answers of reviewing and voiding: 409 a file someone already reviewed or voided
const CHANGE_ERRORS: Record<number, ChangeError> = {
  0: 'network',
  400: 'invalidData',
  403: 'notAllowed',
  404: 'notAllowed',
  409: 'alreadyChanged',
}

const errorFor =
  <T extends string>(errors: Record<number, T>) =>
  (error: unknown): T | 'unknown' =>
    (error instanceof ApiError && errors[error.status]) || 'unknown'

const uploadErrorFor = errorFor(UPLOAD_ERRORS)
const changeErrorFor = errorFor(CHANGE_ERRORS)

// The file and its fields go as multipart/form-data, like a form with a file
export const uploadAttachment = createAsyncThunk<
  Attachment,
  { patientId: string; file: File; category: AttachmentCategory; description?: string },
  { rejectValue: UploadError }
>('attachments/upload', async ({ patientId, file, category, description }, { rejectWithValue }) => {
  const body = new FormData()
  body.set('file', file)
  body.set('category', category)
  if (description) body.set('description', description)
  try {
    const response = await apiRequest<{ attachment: Attachment }>(
      `/patients/${patientId}/attachments`,
      { method: 'POST', body },
    )
    return response.attachment
  } catch (error) {
    return rejectWithValue(uploadErrorFor(error))
  }
})

// The doctor saw a file from the patient or the front desk
export const reviewAttachment = createAsyncThunk<
  Attachment,
  { patientId: string; id: string },
  { rejectValue: ChangeError }
>('attachments/review', async ({ patientId, id }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ attachment: Attachment }>(
      `/patients/${patientId}/attachments/${id}/review`,
      { method: 'POST' },
    )
    return response.attachment
  } catch (error) {
    return rejectWithValue(changeErrorFor(error))
  }
})

// A wrong file is voided with a reason: it stays in the record, hidden from the patient
export const voidAttachment = createAsyncThunk<
  Attachment,
  { patientId: string; id: string; reason: string },
  { rejectValue: ChangeError }
>('attachments/void', async ({ patientId, id, reason }, { rejectWithValue }) => {
  try {
    const response = await apiRequest<{ attachment: Attachment }>(
      `/patients/${patientId}/attachments/${id}/void`,
      { method: 'POST', body: { reason } },
    )
    return response.attachment
  } catch (error) {
    return rejectWithValue(changeErrorFor(error))
  }
})

type AttachmentsState = {
  uploading: boolean
  uploadError: UploadError | null
  // The id of the file being reviewed or voided, if any
  changing: string | null
  changeError: ChangeError | null
}

const initialState: AttachmentsState = {
  uploading: false,
  uploadError: null,
  changing: null,
  changeError: null,
}

export const attachmentsSlice = createSlice({
  name: 'attachments',
  initialState,
  reducers: {
    // A new void starts without the error of the last change
    changeErrorCleared: (state) => {
      state.changeError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(uploadAttachment.pending, (state) => {
        state.uploading = true
        state.uploadError = null
      })
      .addCase(uploadAttachment.fulfilled, (state) => {
        state.uploading = false
      })
      .addCase(uploadAttachment.rejected, (state, action) => {
        state.uploading = false
        // No payload only if the request was aborted before it ended
        state.uploadError = action.payload ?? 'unknown'
      })
    for (const thunk of [reviewAttachment, voidAttachment]) {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.changing = action.meta.arg.id
          state.changeError = null
        })
        .addCase(thunk.fulfilled, (state) => {
          state.changing = null
        })
        .addCase(thunk.rejected, (state, action) => {
          state.changing = null
          state.changeError = action.payload ?? 'unknown'
        })
    }
  },
  selectors: {
    selectUploading: (state) => state.uploading,
    selectUploadError: (state) => state.uploadError,
    selectChangingAttachment: (state) => state.changing,
    selectAttachmentChangeError: (state) => state.changeError,
  },
})

export const { changeErrorCleared } = attachmentsSlice.actions
export const {
  selectUploading,
  selectUploadError,
  selectChangingAttachment,
  selectAttachmentChangeError,
} = attachmentsSlice.selectors
