import { describe, it, expect, vi } from 'vitest'
import {
  etWindow,
  isMissingColumnError,
  loadVisitSourceBreakdown,
  PAGEVIEW_SOURCE_DDL,
} from '@/lib/admin/visitSourceBreakdown'

function sqlText(q: unknown): { text: string; values: unknown[] } {
  const s = q as { strings: string[]; values: unknown[] }
  return { text: s.strings.join('?'), values: s.values }
}

describe('etWindow (America/New_York days)', () => {
  it('uses ET calendar days, not KST/UTC', () => {
    // 2026-12-10 03:00 UTC = 2026-12-09 22:00 EST — ET 로는 아직 9일.
    const w = etWindow(7, new Date('2026-12-10T03:00:00Z'))
    expect(w.today).toBe('2026-12-09')
    expect(w.fromDay).toBe('2026-12-03')
    // 거친 하한 = fromDay 의 UTC 자정(ET 자정 04/05 UTC 보다 이르다).
    expect(w.coarseSince.toISOString()).toBe('2026-12-03T00:00:00.000Z')
  })

  it('days=1 is just today (ET)', () => {
    const w = etWindow(1, new Date('2026-07-04T16:00:00Z'))
    expect(w).toMatchObject({ today: '2026-07-04', fromDay: '2026-07-04' })
  })

  it("'all' has no day bound", () => {
    const w = etWindow('all', new Date('2026-12-10T15:00:00Z'))
    expect(w.fromDay).toBeNull()
    expect(w.coarseSince.getTime()).toBe(0)
  })
})

describe('loadVisitSourceBreakdown', () => {
  it('maps rows to site / free / today counts per bucket', async () => {
    const $queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        { src: 'threads', visits: 12n, free_visits: 9n, today_visits: 3n, today_free_visits: 2n },
        { src: 'instagram', visits: 7n, free_visits: 5n, today_visits: 1n, today_free_visits: 1n },
        { src: 'tiktok', visits: 6n, free_visits: 6n, today_visits: 2n, today_free_visits: 2n },
        { src: 'youtube', visits: 3n, free_visits: 2n, today_visits: 0n, today_free_visits: 0n },
        { src: 'other', visits: 4n, free_visits: 1n, today_visits: 0n, today_free_visits: 0n },
        { src: 'direct', visits: 30n, free_visits: 2n, today_visits: 5n, today_free_visits: 0n },
        { src: 'bogus', visits: 99n, free_visits: 99n, today_visits: 99n, today_free_visits: 99n },
      ])
      .mockResolvedValueOnce([
        { app: 'none', visits: 40n },
        { app: 'instagram', visits: 7n },
        { app: 'threads', visits: 6n },
        { app: 'unknown', visits: 3n },
      ])
      .mockResolvedValueOnce([
        { source: 'threads', medium: 'bio', campaign: null, visits: 8n },
        { source: 'share', medium: 'tarot', campaign: null, visits: 2n },
      ])

    const out = await loadVisitSourceBreakdown({ $queryRaw } as never, {
      days: 30,
      now: new Date('2026-12-10T15:00:00Z'),
    })
    expect(out.timeZone).toBe('America/New_York')
    expect(out.today).toBe('2026-12-10')
    expect(out.fromDay).toBe('2026-11-11')
    expect(out.site).toEqual({
      threads: 12,
      instagram: 7,
      tiktok: 6,
      youtube: 3,
      other: 4,
      direct: 30,
    })
    expect(out.free).toEqual({
      threads: 9,
      instagram: 5,
      tiktok: 6,
      youtube: 2,
      other: 1,
      direct: 2,
    })
    expect(out.todaySite).toEqual({
      threads: 3,
      instagram: 1,
      tiktok: 2,
      youtube: 0,
      other: 0,
      direct: 5,
    })
    expect(out.todayFree).toEqual({
      threads: 2,
      instagram: 1,
      tiktok: 2,
      youtube: 0,
      other: 0,
      direct: 0,
    })
    expect(out.inApp[1]).toEqual({ app: 'instagram', visits: 7 })
    expect(out.topUtm[0]).toEqual({ source: 'threads', medium: 'bio', campaign: null, visits: 8 })

    // SQL: ET 날짜 키(UTC→America/New_York), 첫 '출처 있는' 페이지뷰로 방문자-일 귀속, /free 열.
    const attribution = sqlText($queryRaw.mock.calls[0][0])
    expect(attribution.text).toContain(`AT TIME ZONE 'UTC') AT TIME ZONE ?::text`)
    expect(attribution.values).toContain('America/New_York')
    expect(attribution.text).toContain('DISTINCT ON ("visitorId", day)')
    expect(attribution.text).toContain(`ORDER BY "visitorId", day, (src = 'direct'), "createdAt"`)
    expect(attribution.values).toContain('/free')
    expect(attribution.values).toContain('2026-11-11')
    expect(attribution.values).toContain('2026-12-10')
    expect(attribution.text).not.toContain('Asia/Seoul')
  })

  it('tolerates empty / undefined results', async () => {
    const $queryRaw = vi.fn().mockResolvedValue(undefined)
    const out = await loadVisitSourceBreakdown({ $queryRaw } as never, {
      days: 'all',
      now: new Date('2026-12-10T15:00:00Z'),
    })
    expect(out.site).toEqual({
      threads: 0,
      instagram: 0,
      tiktok: 0,
      youtube: 0,
      other: 0,
      direct: 0,
    })
    expect(out.inApp).toEqual([])
    expect(out.topUtm).toEqual([])
    expect(out.fromDay).toBeNull()
    // 전체 기간 = 날짜 하한 없음(가장 작은 키).
    expect(sqlText($queryRaw.mock.calls[0][0]).values).toContain('0000-00-00')
  })
})

describe('isMissingColumnError / PAGEVIEW_SOURCE_DDL', () => {
  it('recognises Prisma P2022 and Postgres 42703', () => {
    expect(isMissingColumnError({ code: 'P2022' })).toBe(true)
    expect(isMissingColumnError({ code: '42703' })).toBe(true)
    expect(isMissingColumnError(new Error('column "utmSource" does not exist'))).toBe(true)
    expect(isMissingColumnError({ code: '42P01' })).toBe(false)
    expect(isMissingColumnError(new Error('timeout'))).toBe(false)
    expect(isMissingColumnError(null)).toBe(false)
  })

  it('self-heal DDL is idempotent and covers the four new columns', () => {
    expect(PAGEVIEW_SOURCE_DDL).toHaveLength(4)
    for (const stmt of PAGEVIEW_SOURCE_DDL) expect(stmt).toContain('ADD COLUMN IF NOT EXISTS')
    expect(PAGEVIEW_SOURCE_DDL.join(' ')).toMatch(/utmSource.*utmMedium.*utmCampaign.*inApp/)
  })
})
