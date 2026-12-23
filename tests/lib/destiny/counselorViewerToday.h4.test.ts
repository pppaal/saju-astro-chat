/**
 * H4 (live hotfix) — "today" in the destiny counselor means the user's own local date.
 *
 * The context runs on ONE clock (the birth timezone — LEAN+ design, unchanged): the # Today
 * header, the pillars and every dated row use the birth-tz civil date. On origin/main the DAILY
 * "(today)"/"(tomorrow)" tags were put on the birth-tz dates while the system prompt told the
 * model that the dated lines are the user's local dates. A Seoul-born user asking from Los Angeles
 * at 2026-12-07T03:00Z (LA 12-06 19:00, Seoul 12-07 12:00) got the 12-07 row tagged "(today)".
 *
 * Now the tags follow the viewer's local date when it differs (12-06 today, 12-07 tomorrow), the
 * rows and header stay on the birth-tz clock, and the prompt states that convention (ko/en).
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, cacheGet: vi.fn(async () => null), cacheSet: vi.fn(async () => true) }
})

import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { formatTransitRows, type TransitRow } from '@/lib/destiny/counselorTiming'

const NOW = new Date('2026-12-07T03:00:00Z')
const SEOUL_BORN = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
}
const SAJU_ONLY = { saju: true, astro: false }

function dailyRows(daily: string): string[] {
  // ## DAILY rows: date + weekday (MONTHS AHEAD rows have no weekday)
  return daily
    .split('\n')
    .filter((l) => /^\d{4}-\d{2}-\d{2} (Mon|Tue|Wed|Thu|Fri|Sat|Sun|월|화|수|목|금|토|일) /.test(l))
}

describe('LA viewer of a Seoul-born user at 2026-12-07T03:00Z (H4)', () => {
  it('EN: (today) is the viewer date 12-06, (tomorrow) 12-07; header and rows stay on Seoul dates', async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'America/Los_Angeles' },
      'user-h4-en',
      'en',
      SAJU_ONLY,
      NOW
    )
    expect(dailyContext.split('\n')[0]).toBe(
      "# Today: 2026-12-07 (dates: Asia/Seoul) · viewer's local date: 2026-12-06 (America/Los_Angeles)"
    )
    const rows = dailyRows(dailyContext)
    expect(rows[0]).toMatch(/^2026-12-06 Sun \(today\) /)
    expect(rows[1]).toMatch(/^2026-12-07 Mon \(tomorrow\) /)
    expect(rows[2]).toMatch(/^2026-12-08 Tue [甲乙丙丁戊己庚辛壬癸]/)
    expect(rows.filter((r) => r.includes('(today)'))).toHaveLength(1)
    expect(dailyContext).not.toContain("viewer's today")
  })

  it('KO: (오늘) 12-06, (내일) 12-07', async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'America/Los_Angeles' },
      'user-h4-ko',
      'ko',
      SAJU_ONLY,
      NOW
    )
    const rows = dailyRows(dailyContext)
    expect(rows[0]).toMatch(/^2026-12-06 일 \(오늘\) /)
    expect(rows[1]).toMatch(/^2026-12-07 월 \(내일\) /)
    expect(dailyContext).not.toContain('보는 사람 오늘')
  })

  it('viewer in the birth zone: unchanged — (today) on the birth-tz date, no viewer clause', async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'Asia/Seoul' },
      'user-h4-seoul',
      'en',
      SAJU_ONLY,
      NOW
    )
    expect(dailyContext.split('\n')[0]).toBe('# Today: 2026-12-07 (dates: Asia/Seoul)')
    const rows = dailyRows(dailyContext)
    expect(rows[0]).toMatch(/^2026-12-07 Mon \(today\) /)
    expect(rows[1]).toMatch(/^2026-12-08 Tue \(tomorrow\) /)
  })
})

// Review follow-up: the monthly '(began today)' marker and the transit Moon '(today)' row were still
// put on the birth-tz date, so the same 12-07 read 'today' there and 'tomorrow' in DAILY.
describe('every today marker in the daily block follows the viewer date (H4 follow-up)', () => {
  const BOTH = { saju: true, astro: true }
  /** Lines that call some date "today", other than the # Today header itself. */
  const todayLines = (daily: string, re: RegExp) =>
    daily
      .split('\n')
      .slice(1)
      .filter((l) => re.test(l))

  it('EN: only viewer-date lines say today — the DAILY row and the sky line; month and Moon rows carry dates', async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'America/Los_Angeles' },
      'user-h4-both-en',
      'en',
      BOTH,
      NOW
    )
    const lines = todayLines(dailyContext, /\btoday\b/i)
    // V2: the today's-sky line is measured on the viewer's date, so it may say today too.
    expect(lines.filter((l) => /^2026-12-06 Sun \(today\) /.test(l))).toHaveLength(1)
    expect(lines.filter((l) => /^today's sky \(2026-12-06\): Moon in /.test(l))).toHaveLength(1)
    expect(lines).toHaveLength(2)
    // The month that began on the Seoul date 12-07 keeps its date, without a relative word.
    expect(dailyContext).toMatch(/^Monthly 庚子 .* from 2026-12-07 \[[^\]]+\] · next /m)
    // The Moon row (if the sky puts the Moon within 3°) is labelled by the date it was measured on.
    for (const moon of dailyContext.split('\n').filter((l) => l.startsWith('  Moon(t) '))) {
      expect(moon).toMatch(/ \(2026-12-07\)$/)
    }
  })

  it("KO: only 12-06 lines say 오늘 — the DAILY row and the '오늘 하늘' line", async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'America/Los_Angeles' },
      'user-h4-both-ko',
      'ko',
      BOTH,
      NOW
    )
    const lines = todayLines(dailyContext, /오늘/)
    expect(lines.filter((l) => /^2026-12-06 일 \(오늘\) /.test(l))).toHaveLength(1)
    expect(lines.filter((l) => /^오늘 하늘 \(2026-12-06\): 달 /.test(l))).toHaveLength(1)
    expect(lines).toHaveLength(2)
    expect(dailyContext).toMatch(/^월운 庚子 .* 2026-12-07부터 \[[^\]]+\] · 다음 /m)
  })

  it('viewer in the birth zone: unchanged — the month still began today, the Moon row says today', async () => {
    const { dailyContext } = await ensureCounselorContext(
      { ...SEOUL_BORN, userTimezone: 'Asia/Seoul' },
      'user-h4-both-seoul',
      'en',
      BOTH,
      NOW
    )
    expect(dailyContext).toMatch(
      /^Monthly 庚子 .* from 2026-12-07 \(began today\) \[[^\]]+\] · next /m
    )
    expect(dailyContext).toMatch(/^today's sky \(2026-12-07\): Moon in /m)
    for (const moon of dailyContext.split('\n').filter((l) => l.startsWith('  Moon(t) '))) {
      expect(moon).toMatch(/ \(today\)$/)
    }
  })
})

describe('formatTransitRows — Moon row label (H4 follow-up)', () => {
  const moonRow = {
    transit: 'Moon',
    type: 'sextile',
    natal: 'Sun',
    orb: 0.2,
    applying: true,
  } as unknown as TransitRow

  it('dated when the viewer date differs from the computed date', () => {
    expect(formatTransitRows([moonRow], 'en', '2026-12-07', '2026-12-06')[1]).toMatch(
      / \(2026-12-07\)$/
    )
    expect(formatTransitRows([moonRow], 'ko', '2026-12-07', '2026-12-06')[1]).toMatch(
      / \(2026-12-07\)$/
    )
  })

  it('(today) when the dates agree or no viewer date is given (unchanged)', () => {
    expect(formatTransitRows([moonRow], 'en', '2026-12-07', '2026-12-07')[1]).toMatch(/ \(today\)$/)
    expect(formatTransitRows([moonRow], 'en', '2026-12-07')[1]).toMatch(/ \(today\)$/)
    expect(formatTransitRows([moonRow], 'ko', '2026-12-07')[1]).toMatch(/ \(오늘\)$/)
  })
})

describe('destiny system prompt states the date convention truthfully (H4)', () => {
  it('EN: dated lines are birth-timezone dates; the user today is the viewer date, which the tags follow', () => {
    const p = buildDestinyCounselorPrompt('en', { saju: true, astro: true })
    expect(p).not.toContain("(the user's local dates)")
    expect(p).toContain(
      'Saju and astrology rows share one timeline, in the birth time zone the data names.'
    )
    expect(p).toContain(
      'Today is the "# Today" date, or the viewer\'s local date if that line shows one, and the (today)/(tomorrow) tags follow it.'
    )
  })

  it('KO: same rule, paired', () => {
    const p = buildDestinyCounselorPrompt('ko', { saju: true, astro: true })
    expect(p).not.toContain('(사용자 현지 날짜)')
    expect(p).toContain('자료가 적은 출생 시간대 기준의 한 타임라인이에요')
    expect(p).toContain(
      "오늘은 '# 오늘' 줄의 날짜, 그 줄에 보는 사람의 현지 날짜가 있으면 그 날짜이고, (오늘)/(내일) 표시도 그걸 따라요."
    )
  })
})
