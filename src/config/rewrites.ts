// The browser only talks to this app: /api/... is forwarded to the Express API by the Next.js
// server. Both share one origin, so no CORS is needed and the session cookie works as is.

// The chat's live connection (Socket.IO), also through this app so it carries the session
// cookie. The client asks for it without the final slash, which Next.js would redirect away,
// and the API listens on /socket.io/
export const SOCKET_PATH = '/api/socket.io'

export const apiRewrites = (apiUrl: string) => {
  const api = apiUrl.replace(/\/+$/, '')
  return [
    // First: the first rewrite that matches wins. The query (?EIO=4&transport=…) goes along
    { source: SOCKET_PATH, destination: `${api}/socket.io/` },
    { source: '/api/:path*', destination: `${api}/:path*` },
  ]
}
