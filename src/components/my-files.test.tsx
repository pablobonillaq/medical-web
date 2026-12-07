import { testAttachmentPage } from '@mocks/medical-records'
import { server } from '@mocks/node'
import { testProfile } from '@mocks/patients'
import { fakeToken, testUsers } from '@mocks/session'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { cookies, headers } from 'next/headers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { es } from '@/i18n/dictionaries/es'
import { StoreProvider } from '@/store/store-provider'
import { MyFiles, MyFilesFallback } from './my-files'

// Outside a Next.js request: the session, the language and the router are set by hand
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {} }),
}))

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

const myFiles = (query: Record<string, string> = {}) =>
  MyFiles({
    locale: 'es',
    labels: es.myFilesPage,
    files: es.attachments,
    roles: es.account.roles,
    searchParams: Promise.resolve(query),
  })

const renderFiles = async (query?: Record<string, string>) =>
  render(
    <StoreProvider>
      <ToastProvider>{await myFiles(query)}</ToastProvider>
    </StoreProvider>,
  )

describe('MyFiles', () => {
  it("shows the patient's own files to download, and the form to upload more", async () => {
    let asked: { id: string; query: URLSearchParams } | undefined
    server.use(
      http.get('http://localhost:3000/patients/:id/attachments', ({ request, params }) => {
        asked = { id: params.id as string, query: new URL(request.url).searchParams }
        return HttpResponse.json(testAttachmentPage)
      }),
    )

    await renderFiles()

    expect(asked?.id).toBe(testProfile.id)
    // The voided ones are the doctor's only
    expect(asked?.query.has('includeVoided')).toBe(false)
    const list = screen.getByRole('region', { name: 'Archivos del expediente' })
    const [first] = within(list).getAllByRole('listitem')
    expect(within(first).getByRole('link', { name: 'Descargar biometria.pdf' })).toBeVisible()
    // Only the doctor reviews and voids
    expect(within(list).queryByRole('button')).not.toBeInTheDocument()
    const upload = screen.getByRole('region', { name: 'Subir un archivo' })
    expect(upload).toHaveTextContent('Lo que subas lo revisará tu médico.')
    expect(screen.getByRole('link', { name: 'Volver a mi perfil' })).toHaveAttribute(
      'href',
      '/es/profile',
    )
  })

  it('reads the page in the URL, and says so when there are no files', async () => {
    let asked: URLSearchParams | undefined
    server.use(
      http.get('http://localhost:3000/patients/:id/attachments', ({ request }) => {
        asked = new URL(request.url).searchParams
        return HttpResponse.json({ attachments: [], page: 2, pageSize: 10, total: 15 })
      }),
    )

    await renderFiles({ page: '2' })

    expect(asked?.get('page')).toBe('2')
    expect(screen.getByText('Todavía no hay archivos.')).toBeInTheDocument()
    const pages = screen.getByRole('navigation', { name: 'Páginas de los archivos' })
    expect(within(pages).getByRole('link', { name: 'Más recientes' })).toHaveAttribute(
      'href',
      '/es/profile/files',
    )
  })

  it.each([
    ['the profile', 'http://localhost:3000/patients/me'],
    ['the files', 'http://localhost:3000/patients/:id/attachments'],
  ])("says so when %s can't be read", async (_, path) => {
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))

    await renderFiles()

    expect(screen.getByText('No pudimos cargar tus archivos')).toBeInTheDocument()
  })

  it('answers 403 to anyone who is not a patient', async () => {
    signedIn(testUsers.employee)
    // forbidden() only works with experimental.authInterrupts, which sets this variable
    process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true'

    try {
      await expect(myFiles()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;403' })
    } finally {
      delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS
    }
  })

  it('sends a visitor without a session to sign in, and back here', async () => {
    signedIn(null)

    await expect(myFiles()).rejects.toMatchObject({
      digest: expect.stringContaining(';/es/login?next=%2Fes%2Fprofile%2Ffiles;'),
    })
  })

  it('says that the files are loading, for screen readers too', () => {
    const { container } = render(<MyFilesFallback label="Cargando tus archivos…" />)

    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Cargando tus archivos…')).toBeInTheDocument()
  })
})
