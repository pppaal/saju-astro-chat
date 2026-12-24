/**
 * 자동화 상태 화면의 목록은 실제로 도는 작업(vercel.json crons)과 한 줄도 다르면 안 된다.
 *
 * 이 파일이 실패했다면: vercel.json 의 작업을 더하거나 시간을 바꾸거나 없앤 뒤
 * src/lib/admin/automationJobs.ts 를 고치지 않은 것이다.
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { AUTOMATION_JOBS, cronTimesKst } from '@/lib/admin/automationJobs'

interface CronEntry {
  path: string
  schedule: string
}

const vercelCrons = (
  JSON.parse(readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')) as {
    crons: CronEntry[]
  }
).crons

/** 경로 → 시간표(정렬). */
function byPath(crons: readonly CronEntry[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const c of crons) (out[c.path] ??= []).push(c.schedule)
  for (const schedules of Object.values(out)) schedules.sort()
  return out
}

const listed = byPath(
  AUTOMATION_JOBS.flatMap((job) =>
    job.crons.map((schedule) => ({ path: `/api/cron/${job.id}`, schedule }))
  )
)

const job = (id: string) => {
  const found = AUTOMATION_JOBS.find((j) => j.id === id)
  if (!found) throw new Error(`no job ${id}`)
  return found
}

describe('automation job list', () => {
  it('has exactly the jobs of vercel.json with exactly their times', () => {
    expect(listed).toEqual(byPath(vercelCrons))
  })

  it('would fail for a new job, a removed job and a changed time', () => {
    const newJob = [...vercelCrons, { path: '/api/cron/new-job', schedule: '0 1 * * *' }]
    const oneMoreRun = [...vercelCrons, { path: '/api/cron/indexnow', schedule: '0 1 * * *' }]
    const removed = vercelCrons.filter((c) => c.path !== '/api/cron/indexnow')
    const moved = vercelCrons.map((c) =>
      c.path === '/api/cron/indexnow' ? { ...c, schedule: '31 22 * * *' } : c
    )
    for (const changed of [newJob, oneMoreRun, removed, moved]) {
      expect(listed).not.toEqual(byPath(changed))
    }
  })

  it('names every job once, in words the owner can read', () => {
    const labels = AUTOMATION_JOBS.map((j) => j.label)
    expect(new Set(labels).size).toBe(labels.length)
    for (const { id, label, what } of AUTOMATION_JOBS) {
      // 이름 붙은 회사(Stripe)와 AI 말고는 영어·설정 이름이 없다.
      const text = `${label} ${what}`.replace(/Stripe|AI/g, '')
      expect(text, id).not.toMatch(/[A-Za-z_]/)
      expect(what, id).toMatch(/요\.$/)
    }
  })

  it('never says that a job checks Stripe — none of them does', () => {
    const mentions = AUTOMATION_JOBS.filter((j) => /Stripe|결제/.test(`${j.label} ${j.what}`))
    expect(mentions.map((j) => j.id)).toEqual(['reconcile-activity'])
    expect(job('reconcile-activity').what).toContain('Stripe 결제는 보지 않아요')
    for (const id of AUTOMATION_JOBS.map((j) => j.id)) {
      const source = readFileSync(
        path.join(process.cwd(), 'src/app/api/cron', id, 'route.ts'),
        'utf8'
      )
      expect(source, id).not.toMatch(/from '@\/lib\/(payments|stripe)|from 'stripe'/)
    }
  })
})

describe('cronTimesKst — UTC schedule to Korean time', () => {
  it('shows the real jobs at their Korean times', () => {
    expect(cronTimesKst(job('reset-credits').crons)).toBe('매일 00:00 (한국 시간)')
    expect(cronTimesKst(job('daily-fortune').crons)).toBe('매일 22:00 (한국 시간)')
    expect(cronTimesKst(job('anomaly-check').crons)).toBe('매일 15:00 (한국 시간)')
    expect(cronTimesKst(job('social-drafts').crons)).toBe(
      '매일 5번, 17:35 · 18:05 · 18:35 · 19:05 · 19:35 (한국 시간)'
    )
    expect(cronTimesKst(job('social-learn').crons)).toBe('매주 월·목요일 19:20 (한국 시간)')
    // UTC 월요일 20:30 은 한국에서 화요일이다.
    expect(cronTimesKst(job('threads-token-refresh').crons)).toBe('매주 화요일 05:30 (한국 시간)')
  })

  it('moves the weekday when Korea is already in the next day, also over the weekend', () => {
    expect(cronTimesKst(['0 14 * * 0'])).toBe('매주 일요일 23:00 (한국 시간)')
    expect(cronTimesKst(['0 15 * * 0'])).toBe('매주 월요일 00:00 (한국 시간)')
    expect(cronTimesKst(['30 20 * * 6'])).toBe('매주 일요일 05:30 (한국 시간)')
  })

  it('sorts the times of one day by the Korean clock and the days from Monday', () => {
    expect(cronTimesKst(['5 3 * * *', '5 21 * * *', '5 15 * * *'])).toBe(
      '매일 3번, 00:05 · 06:05 · 12:05 (한국 시간)'
    )
    expect(cronTimesKst(['0 1 * * 0', '0 1 * * 5', '0 1 * * 1'])).toBe(
      '매주 월·금·일요일 10:00 (한국 시간)'
    )
  })

  it('refuses a schedule it cannot put into one true sentence', () => {
    for (const crons of [
      ['*/5 * * * *'],
      ['0 6 1 * *'],
      ['0 6 * * 1-5'],
      ['0 24 * * *'],
      ['60 6 * * *'],
      ['0 6 * * *', '0 6 * * 1'],
      ['0 6 * * 1', '0 7 * * 2'],
      [],
    ]) {
      expect(() => cronTimesKst(crons), crons.join(', ')).toThrow('unsupported schedule')
    }
  })
})
