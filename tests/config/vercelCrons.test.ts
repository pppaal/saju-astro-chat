// tests/config/vercelCrons.test.ts
//
// vercel.json 크론 가드 — Hobby 플랜에서도 안전한 표현만 쓴다(하루 1회/주 1회
// 고정 시각: 분·시는 단일 숫자, 일·월은 '*', 요일은 '*' 또는 한 자리 숫자 —
// '*/n'·범위·목록 금지). 같은 경로를 여러 번 등록해 하루 여러 번 돌린다.
// 소셜 스케줄은 발행 슬롯 상수(schedule.ts)와 1:1, 전체 개수는 100 이하.

import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(async () => []),
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))

import { PUBLISH_SLOT_HOURS_UTC } from '@/lib/social/schedule'

interface CronEntry {
  path: string
  schedule: string
}

const ROOT = path.resolve(__dirname, '..', '..')
const config = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as {
  crons: CronEntry[]
}
const crons = config.crons

function schedulesFor(p: string): string[] {
  return crons
    .filter((c) => c.path === p)
    .map((c) => c.schedule)
    .sort()
}

describe('vercel.json crons — Hobby-safe expressions', () => {
  it('every schedule is "M H * * D" with single-number minute/hour and dow * or one digit', () => {
    for (const { path: p, schedule } of crons) {
      const fields = schedule.trim().split(/\s+/)
      expect(fields, `${p} "${schedule}"`).toHaveLength(5)
      const [min, hour, dom, month, dow] = fields
      expect(min, `${p} minute`).toMatch(/^\d{1,2}$/)
      expect(Number(min)).toBeLessThanOrEqual(59)
      expect(hour, `${p} hour`).toMatch(/^\d{1,2}$/)
      expect(Number(hour)).toBeLessThanOrEqual(23)
      expect(dom, `${p} day-of-month`).toBe('*')
      expect(month, `${p} month`).toBe('*')
      expect(dow, `${p} day-of-week`).toMatch(/^(\*|[0-6])$/)
    }
  })

  it('no duplicate (path, schedule) pairs', () => {
    const seen = new Set<string>()
    for (const c of crons) {
      const k = `${c.path} ${c.schedule}`
      expect(seen.has(k), k).toBe(false)
      seen.add(k)
    }
  })

  // Vercel 문서(2026-12): 어느 플랜이든 프로젝트마다 100개. counselor-compare 30개는 답을 다 읽으면 지운다.
  it('total entries ≤ 100, and ≤ 40 without the counselor comparison', () => {
    expect(crons.length).toBeLessThanOrEqual(100)
    const lasting = crons.filter((c) => c.path !== '/api/cron/counselor-compare')
    expect(lasting.length).toBeLessThanOrEqual(40)
  })

  it('counselor-compare: ten runs in each of three hours, six minutes apart', () => {
    const runs = schedulesFor('/api/cron/counselor-compare').map((s) => s.split(' ').map(Number))
    const hours = [...new Set(runs.map(([, hour]) => hour))]
    expect(hours).toHaveLength(3)
    for (const hour of hours) {
      const minutes = runs.filter((r) => r[1] === hour).map(([minute]) => minute)
      expect(minutes.sort((a, b) => a - b)).toEqual([3, 9, 15, 21, 27, 33, 39, 45, 51, 57])
    }
  })

  it('every cron path points at an existing route file', () => {
    for (const p of new Set(crons.map((c) => c.path))) {
      const file = path.join(ROOT, 'src', 'app', ...p.split('/').filter(Boolean), 'route.ts')
      expect(existsSync(file), `${p} → ${file}`).toBe(true)
    }
  })

  it('keyday-push has time to work out the month of every birth that one run takes on', () => {
    const src = readFileSync(path.join(ROOT, 'src/app/api/cron/keyday-push/route.ts'), 'utf8')
    const value = (name: string) => Number(src.match(new RegExp(`const ${name} = (\\d+)`))?.[1])
    // 새 달의 첫날과 릴리스 다음 실행에는 저장된 달이 없어 모두 새로 계산한다 — 본명 하나에 CPU ~0.4초.
    expect(value('maxDuration')).toBeGreaterThan(value('MAX_BIRTHS') * 0.4)
  })
})

describe('vercel.json crons — social schedules', () => {
  it('social-drafts: 5 runs ≈ 3:35–5:35am ET (EST), all before the first publish slot', () => {
    const drafts = schedulesFor('/api/cron/social-drafts')
    expect(drafts).toEqual(
      ['35 8 * * *', '5 9 * * *', '35 9 * * *', '5 10 * * *', '35 10 * * *'].sort()
    )
    const firstPublishHour = Math.min(...PUBLISH_SLOT_HOURS_UTC.filter((h) => h >= 8))
    for (const d of drafts) expect(Number(d.split(' ')[1]), d).toBeLessThan(firstPublishHour)
  })

  it('social-publish: one run per publish slot, at minute 5', () => {
    const expected = PUBLISH_SLOT_HOURS_UTC.map((h) => `5 ${h} * * *`).sort()
    expect(schedulesFor('/api/cron/social-publish')).toEqual(expected)
    expect(expected).toHaveLength(9)
  })

  it('social-replies: 8×/day, every ~2 hours ≈ 8:40am–10:40pm ET (EST), at :40', () => {
    const replies = schedulesFor('/api/cron/social-replies')
    expect(replies).toEqual(
      [
        '40 13 * * *',
        '40 15 * * *',
        '40 17 * * *',
        '40 19 * * *',
        '40 21 * * *',
        '40 23 * * *',
        '40 1 * * *',
        '40 3 * * *',
      ].sort()
    )
    // 발행(:05)과 같은 분에 겹치지 않는다 — 같은 시각 항목이 없다.
    const publish = new Set(schedulesFor('/api/cron/social-publish'))
    for (const r of replies) expect(publish.has(r)).toBe(false)
    // 미국 동부(EST = UTC-5) 기준 오전 8시 ~ 밤 11시 안.
    for (const r of replies) {
      const et = (Number(r.split(' ')[1]) + 24 - 5) % 24
      expect(et, r).toBeGreaterThanOrEqual(8)
      expect(et, r).toBeLessThanOrEqual(22)
    }
  })

  it('social-learn: Monday, plus Thursday (runs only while the spend governor boosts)', () => {
    expect(schedulesFor('/api/cron/social-learn')).toEqual(['20 10 * * 1', '20 10 * * 4'])
  })

  it('unchanged entries stay exactly as they were', () => {
    const unchanged: Array<[string, string]> = [
      ['/api/cron/reset-credits', '0 15 * * *'],
      ['/api/cron/reconcile-activity', '0 17 * * *'],
      ['/api/cron/anomaly-check', '0 6 * * *'],
      ['/api/cron/threads-token-refresh', '30 20 * * 1'],
      ['/api/cron/ig-token-refresh', '40 20 * * 1'],
      ['/api/cron/social-insights', '30 22 * * *'],
      // A quarter past midnight in New York: the daily texts have just changed.
      ['/api/cron/indexnow', '15 5 * * *'],
    ]
    for (const [p, s] of unchanged) expect(schedulesFor(p), p).toEqual([s])
  })
})

describe('vercel.json crons — sales AI', () => {
  // 06:10 UTC 는 뉴욕의 여름에도 겨울에도 자정이 지난 뒤 — 어제가 끝난 숫자로 세고, 월요일은 뉴욕의 월요일이다.
  it('sales-ai: once a day, after midnight in New York', () => {
    expect(schedulesFor('/api/cron/sales-ai')).toEqual(['10 6 * * *'])
  })
})

describe('vercel.json crons — year report settle', () => {
  // 신년 리포트 멈춘 시도 정리(실패 + 1회 환불) — 탭을 닫고 돌아오지 않는 사람도 하루 안에 환불.
  it('year-report-settle: 4×/day, every 6 hours at :50', () => {
    expect(schedulesFor('/api/cron/year-report-settle')).toEqual(
      ['50 0 * * *', '50 6 * * *', '50 12 * * *', '50 18 * * *'].sort()
    )
  })
})

describe('vercel.json crons — push schedules (US audience)', () => {
  // 영어 전용·미국 대상 — 운세·큰 날 푸시는 미국 동부 아침(13:00/13:10 UTC = 8–9am ET),
  // 윈백은 미국 낮(17:00 UTC = 12–1pm ET). 예전 22:00/22:10/04:00 UTC 는 한국 시간 기준이었다.
  it('daily-fortune 13:00, keyday-push 13:10, winback-push 17:00 UTC', () => {
    expect(schedulesFor('/api/cron/daily-fortune')).toEqual(['0 13 * * *'])
    expect(schedulesFor('/api/cron/keyday-push')).toEqual(['10 13 * * *'])
    expect(schedulesFor('/api/cron/winback-push')).toEqual(['0 17 * * *'])
  })

  it('morning pushes land between 5am and 10am in every continental US zone', () => {
    // EST(-5)/EDT(-4) … PST(-8)/PDT(-7) — 시각만 본다(분 무시).
    for (const p of ['/api/cron/daily-fortune', '/api/cron/keyday-push']) {
      const hourUtc = Number(schedulesFor(p)[0].split(' ')[1])
      for (const offset of [-4, -5, -6, -7, -8]) {
        const local = (hourUtc + offset + 24) % 24
        expect(local, `${p} @ UTC${offset}`).toBeGreaterThanOrEqual(5)
        expect(local, `${p} @ UTC${offset}`).toBeLessThanOrEqual(10)
      }
    }
  })
})
