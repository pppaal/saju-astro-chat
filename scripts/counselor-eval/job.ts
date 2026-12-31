// What cli.ts hands to turns.eval.ts, what comes back, and the rules for a run that costs money.
import type { TurnMetrics } from '../../src/lib/counselor/turnMetrics'
import type { ApiCall } from './api'
import type { BlockSize } from './tokens'

export interface EvalJob {
  version: string
  scenarios: string
  only?: string
  out: string
  paid?: { maxUsd: number; book: string }
}

export interface TurnRecord {
  id: string
  scenario: string
  turn: number
  lang: 'ko' | 'en'
  route: string
  paid: boolean
  metrics: TurnMetrics
  cutOff: boolean
  sizes: BlockSize[]
  datesNotInRequest: string[]
  calls: Array<Omit<ApiCall, 'body'>>
}

type Env = Record<string, string | undefined>

/** Why a paid run may not start; nothing when it may. */
export function refusePaid(
  o: { maxUsd?: number; expectedUsd: number; reserveUsd: number; dirty: boolean },
  env: Env
): string | undefined {
  if (env.CI) return 'a paid run never starts on a build machine (CI is set)'
  if (!(o.maxUsd && o.maxUsd > 0)) return 'say the most it may cost: --max-usd <dollars>'
  if (!env.ANTHROPIC_API_KEY?.trim()) return 'ANTHROPIC_API_KEY is not set'
  if (o.dirty) return 'commit the code first: answers of a half-changed version cannot be compared'
  // The last call starts only when even its worst case fits, so the limit must hold the plan and one worst case.
  const needed = o.expectedUsd + o.reserveUsd
  if (needed > o.maxUsd)
    return `the plan needs a limit of $${needed.toFixed(2)} (about $${o.expectedUsd.toFixed(2)} and the reserve for one call), not $${o.maxUsd.toFixed(2)}`
  return undefined
}

const PASS_ON = [
  'PATH',
  'HOME',
  'TMPDIR',
  'LANG',
  'NODE_EXTRA_CA_CERTS',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NO_PROXY',
]

/** The environment of one version: only what is named here, so no real database, cache or switch can slip in. */
export function versionEnv(job: EvalJob, env: Env): Env {
  const made = 'made-up-value-of-more-than-32-letters'
  return {
    ...Object.fromEntries(PASS_ON.flatMap((k) => (env[k] ? [[k, env[k]]] : []))),
    NODE_USE_ENV_PROXY: '1',
    NODE_ENV: 'production',
    COUNSELOR_EVAL_JOB: JSON.stringify(job),
    COUNSELOR_VARIANT: job.version,
    COUNSELOR_METRICS: 'on',
    ANTHROPIC_API_KEY: job.paid ? env.ANTHROPIC_API_KEY : made,
    DATABASE_URL: 'postgresql://made-up:made-up@localhost:1/made-up',
    NEXTAUTH_SECRET: made,
    NEXTAUTH_URL: 'http://localhost:3000',
    NEXT_PUBLIC_BASE_URL: 'http://localhost:3000',
    TOKEN_ENCRYPTION_KEY: made,
  }
}
