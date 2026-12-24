// @vitest-environment node
/**
 * The jobs that run by themselves (vercel.json) reset credits, pay back money, post to social
 * accounts and send notices. Anybody can type their addresses, so each must refuse a caller
 * without CRON_SECRET. The check is its own copy in every job; this test goes through all of
 * them, a new one included.
 */
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
// A job that got past the check would ask the database first.
vi.mock('@/lib/db/prisma', () => ({
  prisma: new Proxy(
    {},
    { get: (_, name) => expect.fail(`the database was asked (${String(name)})`) }
  ),
}))

const root = process.cwd()
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
  crons: { path: string }[]
}
const jobs = [...new Set(vercel.crons.map((cron) => cron.path))]
const SECRET = 'the-secret-of-this-test'

type Handler = (request: Request) => Promise<Response>

afterEach(() => vi.unstubAllEnvs())

describe('scheduled jobs', () => {
  it('are all started by vercel.json', () => {
    const folders = fs.readdirSync(path.join(root, 'src/app/api/cron'))
    expect(folders.map((name) => `/api/cron/${name}`).sort()).toEqual([...jobs].sort())
  })

  it.each(jobs)(
    '%s refuses a caller without the secret',
    async (job) => {
      const route = (await import(path.join(root, `src/app${job}/route.ts`))) as {
        GET: Handler
        POST: Handler
      }
      const status = async (handler: Handler, authorization?: string) => {
        const headers = authorization ? { authorization } : undefined
        return (await handler(new Request(`http://localhost:3000${job}`, { headers }))).status
      }
      for (const handler of [route.GET, route.POST]) {
        vi.stubEnv('CRON_SECRET', SECRET)
        expect(await status(handler)).toBe(401)
        expect(await status(handler, 'Bearer something-else')).toBe(401)
        expect(await status(handler, SECRET)).toBe(401)
        // Without a secret on the server nobody may start a job, an empty one included.
        vi.stubEnv('CRON_SECRET', '')
        expect(await status(handler, 'Bearer ')).toBe(401)
        expect(await status(handler, 'Bearer undefined')).toBe(401)
      }
    },
    60_000
  )
})
