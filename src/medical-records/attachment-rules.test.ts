import { testAttachments } from '@mocks/medical-records'
import { describe, expect, it } from 'vitest'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { attachmentItems, fileSize, validateFile } from './attachment-rules'

const file = (size: number, type = 'application/pdf') =>
  new File([new Uint8Array(size)], 'estudio.pdf', { type })

describe('validateFile', () => {
  it('accepts a PDF or an image of up to 10 MB', () => {
    expect(validateFile(file(1024))).toBeNull()
    expect(validateFile(file(10 * 1024 * 1024, 'image/webp'))).toBeNull()
  })

  it('asks for a file that is there, not empty, not too large and of an allowed type', () => {
    expect(validateFile(null)).toBe('required')
    expect(validateFile(file(0))).toBe('empty')
    expect(validateFile(file(10 * 1024 * 1024 + 1))).toBe('tooLarge')
    expect(validateFile(file(1024, 'application/msword'))).toBe('type')
  })
})

describe('fileSize', () => {
  it('writes kilobytes under a megabyte and megabytes from there, as each language does', () => {
    expect(fileSize(250_880, 'es')).toBe('245 kB')
    expect(fileSize(200, 'en')).toBe('1 kB')
    expect(fileSize(1_887_437, 'es')).toBe('1,8 MB')
    expect(fileSize(1_887_437, 'en')).toBe('1.8 MB')
  })
})

describe('attachmentItems', () => {
  const options = { locale: 'es' as const, labels: es.attachments, roles: es.account.roles }

  it('says what each file is, who uploaded it, and what the doctor may do with it', () => {
    const [pending, reviewed] = attachmentItems(testAttachments, { ...options, viewer: 'doctor' })

    expect(pending).toEqual({
      id: testAttachments[0].id,
      name: 'biometria.pdf',
      details: 'Resultado de laboratorio · 245 kB · miércoles, 2 de diciembre de 2026',
      uploadedBy: 'Subido por Paciente',
      description: 'Biometría hemática de noviembre',
      status: 'pending_review',
      voided: null,
      downloadHref: `/api/patients/${testAttachments[0].patientId}/attachments/${testAttachments[0].id}/download`,
      canReview: true,
      canVoid: true,
    })
    expect(reviewed).toMatchObject({ uploadedBy: 'Subido por Luis Ruiz', canReview: false })
  })

  it('says why a file was voided, which can be neither reviewed nor voided again', () => {
    const [voided] = attachmentItems(
      [{ ...testAttachments[0], status: 'voided', voidReason: 'Es de otro paciente' }],
      { locale: 'en', labels: en.attachments, roles: en.account.roles, viewer: 'doctor' },
    )

    expect(voided).toMatchObject({
      voided: 'Reason it was voided: Es de otro paciente',
      canReview: false,
      canVoid: false,
    })
  })

  it('lets the patient download, and the front desk neither download nor change', () => {
    const [ofPatient] = attachmentItems(testAttachments, { ...options, viewer: 'patient' })
    const [ofFrontDesk] = attachmentItems(testAttachments, { ...options, viewer: 'employee' })

    expect(ofPatient).toMatchObject({ canReview: false, canVoid: false })
    expect(ofPatient.downloadHref).not.toBeNull()
    expect(ofFrontDesk).toMatchObject({ downloadHref: null, canReview: false, canVoid: false })
  })
})
