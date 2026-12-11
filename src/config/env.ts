import { z } from 'zod'

const envSchema = z.object({
  // Where the Express API runs. Only the Next.js server talks to it: the browser always calls /api
  API_URL: z
    .url({ protocol: /^https?$/, error: 'API_URL must be an http or https URL' })
    .default('http://localhost:3000'),
  // Where visitors open the app, without a trailing path: the address of the sitemap, robots.txt
  // and the absolute links of the metadata. In production, the public https address
  SITE_URL: z
    .url({ protocol: /^https?$/, error: 'SITE_URL must be an http or https URL' })
    .default('http://localhost:3001'),
})

// Throws with every problem listed, so a wrong value stops the app before it serves anything
export const parseEnv = (vars: Record<string, string | undefined>) => {
  const result = envSchema.safeParse(vars)
  if (!result.success) {
    throw new Error('Invalid environment variables:\n' + z.prettifyError(result.error))
  }
  return result.data
}

export const env = parseEnv(process.env)
