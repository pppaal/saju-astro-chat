/**
 * LEAN+ 공유 헬퍼(Track A) — 순수 함수 단위 테스트.
 *
 *  A1 fullDate      — 전체 날짜, 민용 생일(평년 2/29 → 3/1), 마지막·다음 생일
 *  A3 relationTokens — 관계 없음 라벨, 십성 쌍(관살혼잡 표지)
 *  A4 monthTimeline  — 현재 월·다음 월 표지, 11개 다음 월주(D 2026-12-07)
 *  A5 natalStability — 시간 미상 일주 대안(C 1988-08-08: 00:32 전이면 甲午)
 *  D1 pickTransitHits — 느린 행성 줄은 캡 없음, 달 한 줄, 빠른 행성만 캡
 *  D6/D7 formatFast/Slow/Stations — 날짜별·쌍별 줄, R 표지, 같은 날짜 대상 묶음, 중복 제거
 *  F2/O1 ~달 범위 — inArc(0°/360° 넘는 호), 범위 창 줄 포맷(ko/en), 다수 사인 비율
 */
import { describe, it, expect } from 'vitest'
import {
  addDaysYmd,
  civilBirthdayIn,
  lastAndNextCivilBirthday,
  ymdInTz,
} from '@/lib/destiny/fullDate'
import { noRelationLabel, tenGodsPair } from '@/lib/destiny/relationTokens'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { formatPillarAlt, natalPillarStability } from '@/lib/destiny/natalStability'
import {
  dropPrintedExacts,
  formatFastExactLines,
  formatMoonArcLines,
  formatSlowExactLines,
  formatStationsLine,
  pickTransitHits,
  printedExactKeys,
} from '@/lib/destiny/counselorTiming'
import { inArc, type ExactHit, type RangeHit, type StationHit } from '@/lib/destiny/skyScan'
import { moonDayMajority, type MoonPoint } from '@/lib/destiny/natalMoonRange'

describe('A1 fullDate', () => {
  it('ymdInTz reads the civil date of an instant in the zone', () => {
    // 2027-02-06 16:00Z 금환일식 — 서울 02-07, LA 02-06.
    const t = Date.UTC(2027, 1, 6, 16, 0)
    expect(ymdInTz(t, 'Asia/Seoul')).toBe('2027-02-07')
    expect(ymdInTz(t, 'America/Los_Angeles')).toBe('2027-02-06')
  })

  it('addDaysYmd crosses month and year ends', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysYmd('2026-12-07', 365)).toBe('2027-12-07')
    expect(addDaysYmd('2028-03-01', -1)).toBe('2028-02-29')
  })

  it('civil birthday: Feb 29 births use Mar 1 in common years', () => {
    expect(civilBirthdayIn(2027, 2, 29)).toBe('2027-03-01')
    expect(civilBirthdayIn(2028, 2, 29)).toBe('2028-02-29')
  })

  it('last/next civil birthday switch on the birthday itself (D: 12-31, not 01-01)', () => {
    expect(lastAndNextCivilBirthday('1990-12-31', '2026-12-07')).toEqual({
      last: '2025-12-31',
      next: '2026-12-31',
    })
    expect(lastAndNextCivilBirthday('1990-12-31', '2026-12-31')).toEqual({
      last: '2026-12-31',
      next: '2027-12-31',
    })
    expect(lastAndNextCivilBirthday('1992-02-29', '2027-02-28')).toEqual({
      last: '2026-03-01',
      next: '2027-03-01',
    })
  })
})

describe('A3 relationTokens', () => {
  it('no-relation label is a fact, ko/en', () => {
    expect(noRelationLabel('en')).toBe('no natal relation')
    expect(noRelationLabel('ko')).toBe('원국 관계 없음')
  })

  it('ten-gods pair with the Officer-Killings Mix tag only when asked', () => {
    expect(tenGodsPair('庚', '丙', '午', 'en', { honjap: true })).toBe(
      'Seven Killings/Direct Officer = Officer-Killings Mix'
    )
    expect(tenGodsPair('庚', '丙', '午', 'en')).toBe('Seven Killings/Direct Officer')
    expect(tenGodsPair('辛', '丁', '未', 'ko')).toBe('편관/편인')
  })
})

describe('A4 monthTimeline (D8 rows)', () => {
  it('2026-12-07 Seoul: current 庚子 from today, next 辛丑 from 2027-01-05, then monthly to 2027-11-08', () => {
    const ws = monthTimelineWindows('2026-12-07', 'Asia/Seoul')
    expect(ws[0]).toMatchObject({
      startDate: '2026-12-07',
      stem: '庚',
      branch: '子',
      isCurrent: true,
    })
    expect(ws[1]).toMatchObject({ startDate: '2027-01-05', stem: '辛', branch: '丑', isNext: true })
    const ahead = ws.filter((w) => !w.isCurrent && w.startDate > '2026-12-07')
    expect(ahead).toHaveLength(11)
    expect(ahead.at(-1)).toMatchObject({ startDate: '2027-11-08', stem: '辛', branch: '亥' })
    expect(ws.filter((w) => w.isNext)).toHaveLength(1)
  })

  it('the day before the solar term: current is 己亥, next 庚子 starts 2026-12-07', () => {
    const ws = monthTimelineWindows('2026-12-06', 'Asia/Seoul')
    expect(ws[0]).toMatchObject({ stem: '己', branch: '亥', isCurrent: true })
    expect(ws[1]).toMatchObject({ startDate: '2026-12-07', stem: '庚', branch: '子', isNext: true })
  })
})

describe('A5 natalPillarStability (critic gap 1)', () => {
  it('C 1988-08-08 Seoul (KDT): day pillar 乙未 at noon, 甲午 if born before 00:32', () => {
    const st = natalPillarStability({
      birthDate: '1988-08-08',
      gender: 'female',
      timeZone: 'Asia/Seoul',
      longitude: 126.978,
    })
    expect(st.pillars).toEqual([
      { pillar: 'day', noon: '乙未', alt: '甲午', switchHm: '00:32', altBefore: true },
    ])
    expect(st.daeunStartAge).toBeNull()
    expect(formatPillarAlt(st.pillars[0], 'en')).toBe('甲午 if born before 00:32')
    expect(formatPillarAlt(st.pillars[0], 'ko')).toBe('00:32 이전 출생이면 甲午')
  })

  it('1990-12-31 Seoul: the late zi hour turns the day at 23:32; daeun start age moves too', () => {
    const st = natalPillarStability({
      birthDate: '1990-12-31',
      gender: 'female',
      timeZone: 'Asia/Seoul',
      longitude: 126.978,
    })
    expect(st.pillars).toEqual([
      { pillar: 'day', noon: '庚午', alt: '辛未', switchHm: '23:32', altBefore: false },
    ])
    expect(formatPillarAlt(st.pillars[0], 'en')).toBe('辛未 if born 23:32 or later')
    expect(st.daeunStartAge).toMatchObject({ noon: 7, alt: 8, altBefore: false })
  })

  it('is memoized and pure (same input → same object)', () => {
    const a = natalPillarStability({
      birthDate: '1988-08-08',
      gender: 'female',
      timeZone: 'Asia/Seoul',
      longitude: 126.978,
    })
    const b = natalPillarStability({
      birthDate: '1988-08-08',
      gender: 'female',
      timeZone: 'Asia/Seoul',
      longitude: 126.978,
    })
    expect(b).toBe(a)
  })
})

describe('D1 pickTransitHits — slow rows are never capped', () => {
  const slow = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'True Node'])
  it('slow rows all stay; Moon/fast rows only while their orb rank is inside the top 10; one Moon row', () => {
    // 오브 순: 0.05 Moon · 0.1 Sun · 0.15 Moon · 0.2..2.4 slow ×12 · 그 뒤 fast ×3
    const hits = [
      { transitPlanet: 'Moon', orb: 0.05 },
      { transitPlanet: 'Sun', orb: 0.1 },
      { transitPlanet: 'Moon', orb: 0.15 },
      ...Array.from({ length: 12 }, (_, i) => ({
        transitPlanet: [...slow][i % 6],
        orb: 0.2 + i * 0.2,
      })),
      { transitPlanet: 'Mercury', orb: 2.6 },
      { transitPlanet: 'Venus', orb: 2.8 },
      { transitPlanet: 'Mars', orb: 2.9 },
    ]
    const picked = pickTransitHits(hits, slow, 10)
    expect(picked.filter((h) => slow.has(h.transitPlanet))).toHaveLength(12)
    expect(picked.filter((h) => h.transitPlanet === 'Moon')).toEqual([
      { transitPlanet: 'Moon', orb: 0.05 },
    ])
    // 빠른 행성: 순위 2위(Sun)만 — 12개 느린 줄 뒤의 Mercury/Venus/Mars 는 순위 밖.
    expect(
      picked.filter((h) => ['Sun', 'Mercury', 'Venus', 'Mars'].includes(h.transitPlanet))
    ).toEqual([{ transitPlanet: 'Sun', orb: 0.1 }])
    expect(picked).toHaveLength(14)
  })

  it('with few slow rows the cap is the old top-10 by orb', () => {
    const hits = Array.from({ length: 14 }, (_, i) => ({
      transitPlanet: i === 3 ? 'Saturn' : i % 2 ? 'Sun' : 'Mercury',
      orb: i * 0.2,
    }))
    const picked = pickTransitHits(hits, slow, 10)
    expect(picked).toHaveLength(10)
    expect(picked.map((h) => h.orb)).toEqual(hits.slice(0, 10).map((h) => h.orb))
  })
})

describe('D6 / D7 exact and station lines', () => {
  const hit = (over: Partial<ExactHit>): ExactHit => ({
    body: 'Mercury',
    aspect: 'trine',
    target: 'Jupiter',
    varies: false,
    instantMs: Date.UTC(2026, 11, 14, 3),
    ymd: '2026-12-14',
    retro: false,
    ...over,
  })

  it('fast exacts: one line per date, R on retrograde passes, ~ on varying targets (EN/KO)', () => {
    const hits = [
      hit({}),
      hit({ body: 'Venus', target: 'Moon', ymd: '2026-12-15', instantMs: Date.UTC(2026, 11, 15) }),
      hit({
        body: 'Sun',
        aspect: 'conjunction',
        target: 'Mercury',
        varies: true,
        ymd: '2026-12-15',
        instantMs: Date.UTC(2026, 11, 15, 5),
      }),
      hit({
        body: 'Mars',
        aspect: 'square',
        target: 'Sun',
        retro: true,
        ymd: '2026-12-20',
        instantMs: Date.UTC(2026, 11, 20),
      }),
    ]
    expect(formatFastExactLines(hits, 'en')).toEqual([
      'fast exacts (14 days):',
      '  2026-12-14 Mercury(t) [trine] Jupiter',
      '  2026-12-15 Venus(t) [trine] Moon · Sun(t) [conjunction] ~Mercury',
      '  2026-12-20 Mars(t) [square] Sun R',
    ])
    expect(formatFastExactLines(hits, 'ko')[0]).toBe('빠른 행성 정확각 (14일):')
    expect(formatFastExactLines([], 'en')).toEqual([])
  })

  it('slow exacts: one row per body, every date per aspect/target, R passes; same dates merge targets', () => {
    const t = (m: number, d: number) => ({
      instantMs: Date.UTC(2027, m - 1, d),
      ymd: `2027-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    })
    const hits = [
      hit({ body: 'Saturn', aspect: 'square', target: 'Venus', ...t(6, 3) }),
      hit({ body: 'Saturn', aspect: 'square', target: 'Venus', retro: true, ...t(10, 20) }),
      hit({ body: 'Jupiter', aspect: 'square', target: 'Pluto', retro: true, ...t(3, 2) }),
      hit({ body: 'Jupiter', aspect: 'square', target: 'Pluto', ...t(5, 25) }),
      hit({ body: 'Jupiter', aspect: 'trine', target: 'Sun', ...t(9, 9) }),
      hit({ body: 'Jupiter', aspect: 'trine', target: 'Uranus', ...t(9, 9) }),
    ]
    expect(formatSlowExactLines(hits, 'en')).toEqual([
      'slow exacts (12 months, by body; R = retrograde pass):',
      '  Jupiter(t): [square] Pluto 2027-03-02 R, 2027-05-25 · [trine] Sun/Uranus 2027-09-09',
      '  Saturn(t): [square] Venus 2027-06-03, 2027-10-20 R',
    ])
    expect(formatSlowExactLines(hits, 'ko')[0]).toBe(
      '느린 행성 정확각 (12개월, 천체별; R = 역행 통과):'
    )
    expect(formatSlowExactLines([], 'en')).toEqual([])
  })

  it('stations: one line in time order, R/D legend in the header (EN/KO)', () => {
    const st = (body: string, kind: 'R' | 'D', ymd: string): StationHit => ({
      body,
      kind,
      ymd,
      instantMs: Date.parse(`${ymd}T00:00:00Z`),
      lon: 0,
    })
    const line = formatStationsLine(
      [st('Jupiter', 'R', '2026-12-13'), st('Saturn', 'D', '2026-12-11')],
      'en'
    )
    expect(line).toBe(
      'stations (12 months; R/D = turns retrograde/direct): Saturn D 2026-12-11 · Jupiter R 2026-12-13'
    )
    expect(formatStationsLine([st('Saturn', 'D', '2026-12-11')], 'ko')).toBe(
      '정지 (12개월; R/D = 역행/순행 시작): 토성 D 2026-12-11'
    )
    expect(formatStationsLine([], 'en')).toBeNull()
  })

  it('exacts already printed on an in-orb row (or today for an in-orb pair) are dropped', () => {
    const rows = [
      {
        transit: 'Mercury',
        natal: 'Ascendant',
        type: 'sextile' as const,
        orb: 0.1,
        applying: true,
        events: [{ kind: 'exact' as const, day: '2026-12-07' }],
      },
      { transit: 'Sun', natal: 'Jupiter', type: 'conjunction' as const, orb: 0.1, applying: false },
    ]
    const printed = printedExactKeys(rows, '2026-12-06')
    const hits = [
      hit({ body: 'Mercury', aspect: 'sextile', target: 'Ascendant', ymd: '2026-12-07' }),
      hit({ body: 'Sun', aspect: 'conjunction', target: 'Jupiter', ymd: '2026-12-06' }),
      hit({ body: 'Sun', aspect: 'conjunction', target: 'Jupiter', ymd: '2027-12-01' }),
      hit({}),
    ]
    expect(dropPrintedExacts(hits, printed).map((h) => `${h.body}|${h.ymd}`)).toEqual([
      'Sun|2027-12-01',
      'Mercury|2026-12-14',
    ])
  })
})

describe('F2 / O1 — time-unknown ~Moon range', () => {
  it('inArc: forward arc from start to end, including one that wraps past 0°', () => {
    expect(inArc(80, { startLon: 79.5, endLon: 92.1 })).toBe(true)
    expect(inArc(79.4, { startLon: 79.5, endLon: 92.1 })).toBe(false)
    expect(inArc(92.2, { startLon: 79.5, endLon: 92.1 })).toBe(false)
    // Pisces 25° → Aries 7°
    expect(inArc(357, { startLon: 355, endLon: 7 })).toBe(true)
    expect(inArc(3, { startLon: 355, endLon: 7 })).toBe(true)
    expect(inArc(10, { startLon: 355, endLon: 7 })).toBe(false)
    expect(inArc(350, { startLon: 355, endLon: 7 })).toBe(false)
  })

  it('formatMoonArcLines: legend + one row per body/aspect, slow-body order, full dates, R on retro', () => {
    const hits: RangeHit[] = [
      {
        body: 'Saturn',
        aspect: 'sextile',
        inAtStart: false,
        events: [
          { kind: 'enter', instantMs: 3, ymd: '2027-04-23' },
          { kind: 'noonExact', instantMs: 4, ymd: '2027-06-21', retro: false },
          { kind: 'noonExact', instantMs: 5, ymd: '2027-09-29', retro: true },
        ],
      },
      {
        body: 'Jupiter',
        aspect: 'square',
        inAtStart: true,
        events: [{ kind: 'leave', instantMs: 2, ymd: '2027-01-25' }],
      },
    ]
    const en = formatMoonArcLines(hits, 'en')
    expect(en[0]).toMatch(/^slow transits to ~Moon \(12 months; in range = exact to some point/)
    expect(en.slice(1)).toEqual([
      '  Jupiter(t) [square] ~Moon: in range now · leaves range 2027-01-25',
      '  Saturn(t) [sextile] ~Moon: enters range 2027-04-23 · noon exact 2027-06-21 · noon exact 2027-09-29 R',
    ])
    const ko = formatMoonArcLines(hits, 'ko', 'A')
    expect(ko[0]).toMatch(/^A ~달 느린 트랜짓 \(12개월;/)
    expect(ko[1]).toContain('지금 범위 안 · 범위 이탈 2027-01-25')
    expect(ko[2]).toContain('범위 진입 2027-04-23 · 정오 정확 2027-06-21 · 정오 정확 2027-09-29 R')
    expect(formatMoonArcLines([], 'en')).toEqual([])
    // raw rows only — no verdict words
    expect(en.join('\n')).not.toMatch(/\b(good|bad|lucky|favorable|auspicious|strong)\b/i)
  })

  it('moonDayMajority: the sign holding most of the birth-day range, by arc share', () => {
    const pt = (lon: number): MoonPoint => ({
      sign: ['Gemini', 'Cancer'][Math.floor(lon / 30) - 2],
      degree: Math.floor(lon % 30),
      minute: 0,
      longitude: lon,
    })
    // Gemini 19°32' → Cancer 2°08': 10.47° of 12.6° in Gemini
    expect(moonDayMajority({ start: pt(79.533), end: pt(92.133), noon: pt(85.87) })).toEqual({
      sign: 'Gemini',
      pct: 83,
    })
    // Gemini 29°10' → Cancer 11°12': almost all in Cancer
    expect(moonDayMajority({ start: pt(89.167), end: pt(101.2), noon: pt(95.17) })).toEqual({
      sign: 'Cancer',
      pct: 93,
    })
    // same sign all day → nothing to add
    expect(moonDayMajority({ start: pt(92), end: pt(105), noon: pt(98) })).toBeNull()
  })
})
