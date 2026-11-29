// @vitest-environment node
/**
 * src/lib/logger/sentryInitOptions.ts — the privacy baseline every Sentry.init uses.
 *
 * @sentry/nextjs 11 collects cookies, request/response bodies, headers, GenAI
 * prompts/completions and user IPs unless `dataCollection` says otherwise. Our
 * request bodies and LLM prompts carry birth data, so each runtime must pass the
 * v10 baseline. These tests pin the baseline and make sure no Sentry.init call in
 * the instrumentation files goes without it (or overrides it afterwards).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

import { SENTRY_PRIVACY_OPTIONS } from '@/lib/logger/sentryInitOptions'

const ROOT = join(__dirname, '..', '..', '..')
const V10_PII_DENYLIST = ['forwarded', '-ip', 'remote-', 'via', '-user']

describe('SENTRY_PRIVACY_OPTIONS', () => {
  it('is the v10 default from the Sentry v10→v11 migration guide', () => {
    expect(SENTRY_PRIVACY_OPTIONS).toEqual({
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: {
          request: { deny: V10_PII_DENYLIST },
          response: { deny: V10_PII_DENYLIST },
        },
        httpBodies: [],
        urlQueryParams: { deny: V10_PII_DENYLIST },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
        databaseQueryData: false,
        queues: false,
        graphQL: { document: false, variables: false },
      },
      attachStacktrace: false,
    })
  })

  it('never sends request or response bodies, cookies, user info or LLM text', () => {
    const dc = SENTRY_PRIVACY_OPTIONS.dataCollection
    // An omitted httpBodies means "all bodies" in v11, so it must be an explicit empty list.
    expect(dc?.httpBodies).toEqual([])
    expect(dc?.cookies).toBe(false)
    expect(dc?.userInfo).toBe(false)
    expect(dc?.genAI).toEqual({ inputs: false, outputs: false })
    expect(dc?.mcp).toEqual({ inputs: false, outputs: false })
  })
})

describe('instrumentation files', () => {
  const files = ['src/instrumentation.ts', 'src/instrumentation-client.ts']

  it.each(files)('%s spreads the baseline into every Sentry.init', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8')
    const inits = src.split('Sentry.init(').slice(1)
    expect(inits.length).toBeGreaterThan(0)
    for (const call of inits) {
      // The options object of this call ends at the first line that closes it.
      const body = call.slice(0, call.search(/\n\s*\}\)/))
      expect(body).toContain('...SENTRY_PRIVACY_OPTIONS')
      // Nothing after the spread may weaken it.
      const afterSpread = body.slice(body.indexOf('...SENTRY_PRIVACY_OPTIONS'))
      expect(afterSpread).not.toMatch(/\b(dataCollection|attachStacktrace|sendDefaultPii)\s*:/)
    }
  })
})
