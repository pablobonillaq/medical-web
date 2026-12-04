import { testMedicalHistory } from '@mocks/medical-records'
import { server } from '@mocks/node'
import { testProfile } from '@mocks/patients'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { en } from '@/i18n/dictionaries/en'
import { es } from '@/i18n/dictionaries/es'
import { MyMedicalHistory, MyMedicalHistoryFallback } from './my-medical-history'

// Outside a Next.js request: the session and the language are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))

const signedIn = (user: (typeof testUsers)[keyof typeof testUsers] | null) => {
  const token = user && fakeToken({ sub: user.id, exp: Date.now() / 1000 + 3600 })
  vi.mocked(cookies).mockResolvedValue({
    get: () => (token ? { name: 'access_token', value: token } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
  vi.mocked(headers).mockResolvedValue(new Headers() as Awaited<ReturnType<typeof headers>>)
  server.use(
    http.get('http://localhost:3000/auth/me', () =>
      user ? HttpResponse.json({ user }) : HttpResponse.json({}, { status: 401 }),
    ),
  )
}

beforeEach(() => {
  signedIn(testUsers.patient)
})

const history = (dictionary = es) =>
  MyMedicalHistory({
    locale: dictionary === es ? 'es' : 'en',
    labels: dictionary.myMedicalHistoryPage,
    fields: dictionary.medicalHistory,
  })

// The term and its description in the list
const described = (term: string) => screen.getByText(term).nextElementSibling

describe('MyMedicalHistory', () => {
  it("shows the patient's own history, who recorded it and what is not recorded", async () => {
    let asked: string | undefined
    server.use(
      http.get('http://localhost:3000/patients/:id/medical-history', ({ params }) => {
        asked = params.id as string
        return HttpResponse.json({ medicalHistory: testMedicalHistory })
      }),
    )

    render(await history())

    expect(asked).toBe(testProfile.id)
    expect(
      screen.getByText('Actualizados el viernes, 20 de noviembre de 2026 por Ana Garay.'),
    ).toBeInTheDocument()
    expect(described('Tipo de sangre')).toHaveTextContent('O+')
    expect(described('Alergias')).toHaveTextContent('Polen')
    expect(described('Enfermedades crónicas')).toHaveTextContent('Sin registrar')
    expect(described('Antecedentes familiares')).toHaveTextContent('Diabetes tipo 2 (madre)')
    // Only the treating doctor changes it
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a mi perfil' })).toHaveAttribute(
      'href',
      '/es/profile',
    )
  })

  it('says when it changed without a name when it was not a doctor', async () => {
    server.use(
      http.get('http://localhost:3000/patients/:id/medical-history', () =>
        HttpResponse.json({
          medicalHistory: {
            ...testMedicalHistory,
            bloodType: null,
            updatedBy: { userId: 'admin-1', name: null },
          },
        }),
      ),
    )

    render(await history(en))

    expect(screen.getByText('Updated on Friday, November 20, 2026.')).toBeInTheDocument()
    expect(described('Blood type')).toHaveTextContent('Not recorded')
  })

  it('says so when nothing has been recorded yet', async () => {
    server.use(
      http.get('http://localhost:3000/patients/:id/medical-history', () =>
        HttpResponse.json({ medicalHistory: null }),
      ),
    )

    render(await history())

    expect(screen.getByText('Todavía no hay antecedentes registrados.')).toBeInTheDocument()
  })

  it.each([
    ['the profile', 'http://localhost:3000/patients/me'],
    ['the history', 'http://localhost:3000/patients/:id/medical-history'],
  ])("says so when %s can't be read", async (_, path) => {
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))

    render(await history())

    expect(screen.getByText('No pudimos cargar tus antecedentes')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a patient', async () => {
    signedIn(testUsers.doctor)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(history()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(history()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fprofile%2Fmedical-history;'),
    })
  })

  it('says that the history is loading, for screen readers too', () => {
    const { container } = render(<MyMedicalHistoryFallback label="Cargando tus antecedentes…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando tus antecedentes…')).toBeInTheDocument()
  })
})
