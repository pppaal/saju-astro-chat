// What each timed job leaves behind: when it last ran and how it went. Without it, a job that never
// started and a quiet day look the same. Written last in a run, and it never stops or delays the job.
import { cacheGetManyResult, cacheSet } from '@/lib/cache/redis-cache'
import { soon } from '@/lib/sales/soon'

/** The lasting jobs: the last part of their address under /api/cron. */
export const JOBS = [
  'anomaly-check',
  'sales-ai',
  'social-learn',
  'reset-credits',
  'reconcile-activity',
  'year-report-settle',
  'daily-fortune',
  'keyday-push',
  'winback-push',
  'indexnow',
  'threads-token-refresh',
  'ig-token-refresh',
  'social-drafts',
  'social-publish',
  'social-replies',
  'social-insights',
] as const

export type Job = (typeof JOBS)[number]

const DID = ['done', 'stopped', 'failed'] as const
/** stopped: switched off or nothing to do on purpose. */
export type Did = (typeof DID)[number]

export interface Run {
  /** ISO time */
  at: string
  did: Did
  /** How many it handled, where a number says something. */
  n?: number
}

const KEEP_SECONDS = 40 * 24 * 60 * 60
const WRITE_MS = 2_000
const READ_MS = 3_000

const runKey = (job: Job) => `watch:run:${job}`

export function didOf(outcome: { ok: boolean; stopped?: boolean }): Did {
  if (!outcome.ok) return 'failed'
  return outcome.stopped ? 'stopped' : 'done'
}

/** Never throws and never takes longer than two seconds. */
export async function writeRun(
  job: Job,
  did: Did,
  n?: number,
  now: Date = new Date()
): Promise<void> {
  const run: Run = { at: now.toISOString(), did, ...(n === undefined ? {} : { n }) }
  await soon(cacheSet(runKey(job), run, KEEP_SECONDS), WRITE_MS)
}

function isRun(value: unknown): value is Run {
  const run = value as Partial<Run> | null
  return (
    typeof run === 'object' &&
    run !== null &&
    typeof run.at === 'string' &&
    Number.isFinite(Date.parse(run.at)) &&
    DID.includes(run.did as Did)
  )
}

/** 'none': no mark in the last forty days. 'unread': the store did not answer, so nothing is known. */
export async function readRuns<J extends Job>(
  jobs: readonly J[]
): Promise<Record<J, Run | 'none' | 'unread'>> {
  const found = await soon(cacheGetManyResult<unknown>(jobs.map(runKey)), READ_MS)
  const marks = found?.hit && Array.isArray(found.data) ? found.data : null
  return Object.fromEntries(
    jobs.map((job, i) => {
      const mark = marks?.[i]
      if (!marks || (mark != null && !isRun(mark))) return [job, 'unread']
      return [job, mark ?? 'none']
    })
  ) as Record<J, Run | 'none' | 'unread'>
}
