import { vi } from 'vitest'

// What a file upload sends: the path, the headers and the FormData as the app hands them to fetch
export type SentUpload = { path: string; headers: Headers; body: FormData }

// MSW intercepts requests at the connection, after fetch encodes them, and a multipart body does
// not reach the handlers in every Node.js version. Uploads are checked where they leave the app
// instead: the fetch call, answered with `answer`. Every other request still goes to MSW, and the
// spy is undone after each test
export const fetchUploads = (answer: () => Response | Promise<Response>) => {
  const sent: SentUpload[] = []
  const fetchOfMsw = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (!(init?.body instanceof FormData)) return fetchOfMsw(input, init)
    sent.push({
      path: new URL(String(input)).pathname,
      headers: new Headers(init.headers),
      body: init.body,
    })
    return answer()
  })
  return sent
}
