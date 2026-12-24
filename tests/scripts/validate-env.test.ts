// @vitest-environment node
/** `npm run check:env` stops a build whose settings are incomplete, and asks for nothing else. */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const script = path.join(process.cwd(), 'scripts/validate-env.js')
const LONG = 'x'.repeat(32)
const COMPLETE = {
  NEXTAUTH_SECRET: LONG,
  NEXTAUTH_URL: 'http://localhost:3000',
  NEXT_PUBLIC_BASE_URL: 'http://localhost:3000',
  ADMIN_API_TOKEN: 'a',
  CRON_SECRET: 'b',
  DATABASE_URL: 'postgresql://localhost/x',
  TOKEN_ENCRYPTION_KEY: LONG,
  PUBLIC_API_TOKEN: 'c',
}

// The script also reads .env and .env.local where it is started: an empty folder has none.
let folder: string
beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-env-'))
})
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }))

const check = (env: Record<string, string>) =>
  spawnSync(process.execPath, [script], {
    cwd: folder,
    encoding: 'utf8',
    env: { NODE_ENV: 'development', ...env } as NodeJS.ProcessEnv,
  })

describe('check:env', () => {
  it('is content with the required settings', () => {
    const { status, stderr } = check(COMPLETE)
    expect(stderr).toContain('OK')
    expect(status).toBe(0)
  })

  it('names what is missing; a placeholder counts as missing', () => {
    const { status, stderr } = check({ ...COMPLETE, DATABASE_URL: '', CRON_SECRET: 'replace_me' })
    expect(status).toBe(1)
    expect(stderr).toContain('Missing required: CRON_SECRET, DATABASE_URL')
  })

  it('refuses secrets that are too short', () => {
    const { status, stderr } = check({
      ...COMPLETE,
      NEXTAUTH_SECRET: 'x',
      TOKEN_ENCRYPTION_KEY: 'x',
    })
    expect(status).toBe(1)
    expect(stderr).toContain('NEXTAUTH_SECRET must be at least 32')
    expect(stderr).toContain('TOKEN_ENCRYPTION_KEY must be at least 32')
  })

  it('asks for money, limits, the model and the cookie domain only in production', () => {
    const { status, stderr } = check({ ...COMPLETE, NODE_ENV: 'production' })
    expect(status).toBe(1)
    for (const name of [
      'UPSTASH_REDIS_REST_URL',
      'STRIPE_WEBHOOK_SECRET',
      'ANTHROPIC_API_KEY',
      'NEXTAUTH_COOKIE_DOMAIN',
      'NEXTAUTH_URL must use https',
    ]) {
      expect(stderr).toContain(name)
    }
  })

  it('says when the sign-in by email code cannot work', () => {
    const { stderr } = check({ ...COMPLETE, AUTH_EMAIL_CODE: 'on' })
    expect(stderr).toContain('RESEND_API_KEY, AUTH_EMAIL_FROM missing; email sign-in stays off')
  })

  it('asks only for names that .env.example explains', () => {
    const example = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8')
    const known = [...example.matchAll(/^#?\s?([A-Z][A-Z0-9_]*)=/gm)].map(([, name]) => name)
    const asked = [...fs.readFileSync(script, 'utf8').matchAll(/"([A-Z][A-Z0-9]*_[A-Z0-9_]+)"/g)]
    const unknown = asked.map(([, name]) => name).filter((name) => !known.includes(name))
    expect(unknown).toEqual([])
  })
})
