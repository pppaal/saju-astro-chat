/**
 * Shared Sentry.init options for every runtime (browser, Node, Edge).
 *
 * @sentry/nextjs 11 made data collection opt-OUT: with `dataCollection` unset it
 * sends cookies, full request/response bodies, request headers, GenAI prompts and
 * completions, database query data and user IP addresses. Our request bodies carry
 * birth date, time and place, and our LLM prompts embed the same chart data, so the
 * SDK must keep the v10 default (`sendDefaultPii` off) on all three runtimes.
 * This object is the v10 baseline from Sentry's v10→v11 migration guide
 * ("If you want to keep the v10 default behavior").
 *
 * `attachStacktrace: false` also keeps v10 behaviour: v11 attaches a synthetic stack
 * trace to captureMessage events, which regroups those issues in Sentry and would
 * open duplicate GitHub issues through the Sentry → GitHub webhook.
 *
 * Imported by src/instrumentation.ts and src/instrumentation-client.ts, so it must
 * stay free of Node-only imports.
 */
import type { BrowserOptions } from '@sentry/nextjs'

/** Header / query keys Sentry's v10 PII scrubbing removed (client IPs, proxies, user ids). */
const V10_PII_DENYLIST = ['forwarded', '-ip', 'remote-', 'via', '-user']

export const SENTRY_PRIVACY_OPTIONS: Pick<BrowserOptions, 'dataCollection' | 'attachStacktrace'> = {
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
}
