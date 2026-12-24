/**
 * counselorTiming — 상담사 점성 타이밍 줄의 순수 포매터 (A13 트랜짓 · A08 ZR · A21 생애주기).
 *
 * 판정 없이 날짜 달린 사실만: 접근/분리, 오늘 뒤 3° 창 안의 정확·정지(그 뒤 접근/분리) 날짜,
 * 3° 를 벗어나는 날, ZR 기간, 생애주기 통과. 날짜는 하나의 타임라인 — 보는 사람의 해 안이면
 * MM-DD, 아니면 YYYY-MM-DD. 실제 천체력 값은 counselorTiming.real.node 에서 본다.
 */
import { describe, it, expect } from 'vitest'
import {
  formatLifecycleLine,
  formatTransitRows,
  formatZrLine,
  periodDaysIn,
  type TransitRow,
} from '@/lib/destiny/counselorTiming'

const TODAY = '2026-12-07'

const ROWS: TransitRow[] = [
  { transit: 'Moon', natal: 'Moon', type: 'sextile', orb: 0.04, applying: true },
  {
    transit: 'True Node',
    natal: 'PartOfFortune',
    type: 'square',
    orb: 0.12,
    applying: false,
    inOrbTo: '2027-03-11',
  },
  {
    // 역행 중 분리 → 정지 → 다시 접근해 정확 → 3° 이탈
    transit: 'Saturn',
    natal: 'Uranus',
    type: 'square',
    orb: 1.24,
    applying: false,
    events: [
      { kind: 'station', day: '2026-12-11', applyingAfter: true, orb: 1.25 },
      { kind: 'exact', day: '2027-01-17' },
    ],
    inOrbTo: '2027-02-21',
  },
  {
    // 정확각에 못 미치고 정지 → 분리: 그 순간의 오브가 이 통과의 최소
    transit: 'Saturn',
    natal: 'Neptune',
    type: 'square',
    orb: 0.1,
    applying: true,
    events: [{ kind: 'station', day: '2026-12-11', applyingAfter: false, orb: 0.08 }],
    inOrbTo: '2027-02-08',
  },
  {
    // 정확 통과 → 정지 → 다시 정확 (다중 통과 — 다가오는 정확을 빠뜨리지 않는다)
    transit: 'Uranus',
    natal: 'Jupiter',
    type: 'conjunction',
    orb: 0.6,
    applying: true,
    events: [
      { kind: 'exact', day: '2026-12-21' },
      { kind: 'station', day: '2027-02-08', applyingAfter: true, orb: 0.97 },
      { kind: 'exact', day: '2027-03-28' },
    ],
    inOrbTo: '2027-05-25',
  },
  {
    // 교점의 흔들림 — 이어지는 정확 통과는 한 항목
    transit: 'True Node',
    natal: 'Lilith',
    type: 'square',
    orb: 1.8,
    applying: true,
    events: [
      { kind: 'exact', day: '2026-12-26' },
      { kind: 'exact', day: '2026-12-29' },
      { kind: 'exact', day: '2027-01-01' },
    ],
    inOrbTo: '2027-04-10',
  },
  {
    // 출생시각 미상 — 하루 ≥0.5° 움직이는 본명 점은 '~'
    transit: 'Sun',
    natal: 'Sun',
    natalVaries: true,
    type: 'trine',
    orb: 0.7,
    applying: true,
    events: [{ kind: 'exact', day: '2026-12-08' }],
    inOrbTo: '2026-12-11',
  },
  {
    transit: 'Sun',
    natal: 'Venus',
    type: 'trine',
    orb: 2.5,
    applying: false,
    inOrbTo: '2026-12-07',
  },
]

/** 판정어 — 좋다/나쁘다·강약·점수·길흉. 중립 기술 라벨([square]·applying)은 사실이라 괜찮다. */
const VERDICT_EN =
  /\b(good|bad|favou?rable|unfavou?rable|strong|weak|lucky|unlucky|benefic|malefic|positive|negative|score|grade)\b/i
const VERDICT_KO = /좋|나쁜|나쁨|강한|약한|유리|불리|길하|흉하|점수|등급/

describe('formatTransitRows (A13)', () => {
  it('EN — status, then exact/station events in time order, 3° exit; full dates; Moon tagged (today) only', () => {
    expect(formatTransitRows(ROWS, 'en', TODAY)).toEqual([
      'transits (orb≤3°):',
      '  Moon(t) [sextile] Moon 0.0° (today)',
      '  Node(t) [square] Fortune 0.1° separating · leaves orb 2027-03-11',
      '  Saturn(t) [square] Uranus 1.2° separating · station 2026-12-11 → applying · exact 2027-01-17 · leaves orb 2027-02-21',
      '  Saturn(t) [square] Neptune 0.1° applying · station 2026-12-11 (0.1°) → separating · leaves orb 2027-02-08',
      '  Uranus(t) [conjunction] Jupiter 0.6° applying · exact 2026-12-21 · station 2027-02-08 → applying · exact 2027-03-28 · leaves orb 2027-05-25',
      '  Node(t) [square] Lilith 1.8° applying · exact 2026-12-26, 2026-12-29, 2027-01-01 · leaves orb 2027-04-10',
      '  Sun(t) [trine] ~Sun 0.7° applying · exact 2026-12-08 · leaves orb 2026-12-11',
      '  Sun(t) [trine] Venus 2.5° separating · leaves orb 2026-12-07',
    ])
  })

  it('KO — 접근/분리 · 정확 · 정지 → 접근/분리 · 오브 이탈', () => {
    expect(formatTransitRows(ROWS, 'ko', TODAY)).toEqual([
      '트랜짓 (오브≤3°):',
      '  달(t) [협력] 달 0.0° (오늘)',
      '  북교점(t) [긴장] 포르투나 0.1° 분리 · 2027-03-11 오브 이탈',
      '  토성(t) [긴장] 천왕성 1.2° 분리 · 정지 2026-12-11 → 접근 · 정확 2027-01-17 · 2027-02-21 오브 이탈',
      '  토성(t) [긴장] 해왕성 0.1° 접근 · 정지 2026-12-11 (0.1°) → 분리 · 2027-02-08 오브 이탈',
      '  천왕성(t) [결합] 목성 0.6° 접근 · 정확 2026-12-21 · 정지 2027-02-08 → 접근 · 정확 2027-03-28 · 2027-05-25 오브 이탈',
      '  북교점(t) [긴장] 릴리스 1.8° 접근 · 정확 2026-12-26, 2026-12-29, 2027-01-01 · 2027-04-10 오브 이탈',
      '  태양(t) [조화] ~태양 0.7° 접근 · 정확 2026-12-08 · 2026-12-11 오브 이탈',
      '  태양(t) [조화] 금성 2.5° 분리 · 2026-12-07 오브 이탈',
    ])
  })

  it('a row with no event and no exit found keeps orb + status only', () => {
    const [, row] = formatTransitRows(
      [{ transit: 'Mars', natal: 'Ascendant', type: 'trine', orb: 1.04, applying: true }],
      'en',
      TODAY
    )
    expect(row).toBe('  Mars(t) [trine] ASC 1.0° applying')
  })

  it('no rows → no header', () => {
    expect(formatTransitRows([], 'en', TODAY)).toEqual([])
  })

  it('carries no verdict words', () => {
    expect(formatTransitRows(ROWS, 'en', TODAY).join('\n')).not.toMatch(VERDICT_EN)
    expect(formatTransitRows(ROWS, 'ko', TODAY).join('\n')).not.toMatch(VERDICT_KO)
  })
})

describe('formatZrLine (A08 · D3)', () => {
  const periods = [
    {
      level: 1 as const,
      sign: 'Aquarius',
      start: '2017-05-15',
      peak: false,
      loosing: false,
    },
    {
      level: 2 as const,
      sign: 'Leo',
      start: '2026-07-15',
      peak: true,
      loosing: false,
      next: { sign: 'Virgo', start: '2028-02-14' },
    },
  ]

  it('EN/KO — L1 · L2 from their start, peak tag, next L2 sign from its start date (no inclusive end)', () => {
    expect(formatZrLine(periods, 'en', TODAY)).toBe(
      'ZR Spirit: L1 Aquarius from 2017-05-15 · L2 Leo from 2026-07-15 (peak) · next L2 Virgo from 2028-02-14'
    )
    expect(formatZrLine(periods, 'ko', TODAY)).toBe(
      'ZR 영혼: L1 물병 2017-05-15부터 · L2 사자 2026-07-15부터 (정점) · 다음 L2 처녀 2028-02-14부터'
    )
  })

  it('D (1990-12-31 Seoul): L2 Gemini peak, next L2 Cancer from 2027-09-01', () => {
    expect(
      formatZrLine(
        [
          {
            level: 2,
            sign: 'Gemini',
            start: '2025-12-31',
            peak: true,
            loosing: false,
            next: { sign: 'Cancer', start: '2027-09-01' },
          },
        ],
        'en'
      )
    ).toBe('ZR Spirit: L2 Gemini from 2025-12-31 (peak) · next L2 Cancer from 2027-09-01')
  })

  it('loosing of the bond is a tag on the same period', () => {
    const l2 = { ...periods[1], next: undefined }
    const line = formatZrLine([{ ...l2, peak: true, loosing: true }], 'en', TODAY)
    expect(line).toBe('ZR Spirit: L2 Leo from 2026-07-15 (peak, loosing of the bond)')
    expect(formatZrLine([{ ...l2, peak: false, loosing: true }], 'ko', TODAY)).toBe(
      'ZR 영혼: L2 사자 2026-07-15부터 (순서 건너뜀)'
    )
  })

  it('no period → null', () => {
    expect(formatZrLine([], 'en', TODAY)).toBeNull()
  })
})

describe('periodDaysIn (A08 — ZR instants → birth-tz dates, inclusive end)', () => {
  // ZR 경계 = 생일 정오 UTC + 년 × 365.25일. 1990-05-15 생: L1 27세 = 2017-05-15T06:00Z,
  // 57세 = 2047-05-15T18:00Z(서울 2047-05-16 03:00 — 다음 기간의 첫날).
  it('Seoul: start = civil date of the start instant; end = the day before the next period starts', () => {
    expect(
      periodDaysIn('2017-05-15T06:00:00.000Z', '2047-05-15T18:00:00.000Z', 'Asia/Seoul')
    ).toEqual({ start: '2017-05-15', end: '2047-05-15' })
  })

  it('not the UTC date slice — the same instants read in Los Angeles', () => {
    // 2017-05-15T06:00Z = LA 05-14 23:00, 2047-05-15T18:00Z = LA 05-15 11:00 → 끝은 05-14.
    expect(
      periodDaysIn('2017-05-15T06:00:00.000Z', '2047-05-15T18:00:00.000Z', 'America/Los_Angeles')
    ).toEqual({ start: '2017-05-14', end: '2047-05-14' })
  })

  it('consecutive periods tile the calendar with no shared day (same ~ meaning as saju windows)', () => {
    const l1 = periodDaysIn('2017-05-15T06:00:00.000Z', '2047-05-15T18:00:00.000Z', 'Asia/Seoul')
    const next = periodDaysIn('2047-05-15T18:00:00.000Z', '2072-05-15T00:00:00.000Z', 'Asia/Seoul')
    expect(next.start).toBe('2047-05-16')
    expect(l1.end < next.start).toBe(true)
  })
})

describe('formatLifecycleLine (A21)', () => {
  it('single pass → exact date + in-orb window; no "last pass"', () => {
    expect(
      formatLifecycleLine(
        [
          {
            kind: 'jupiter_return_3',
            exact: '2027-07-22',
            lastExact: '2027-07-22',
            windowStart: '2027-07-17',
            windowEnd: '2027-07-26',
          },
        ],
        'en',
        TODAY
      )
    ).toBe(
      'life cycle: 3rd Jupiter return 2027-07-22 (within 1° from 2027-07-17 · leaves 2027-07-26)'
    )
  })

  it('multi-pass → last pass; several entries joined (EN/KO)', () => {
    const entries = [
      {
        kind: 'saturn_return_1' as const,
        exact: '2026-12-20',
        lastExact: '2027-08-30',
        windowStart: '2026-12-01',
        windowEnd: '2027-09-20',
      },
      {
        kind: 'neptune_square' as const,
        exact: '2028-05-09',
        lastExact: '2029-03-10',
        windowStart: '2028-04-10',
        windowEnd: '2029-04-06',
      },
    ]
    expect(formatLifecycleLine(entries, 'en', TODAY)).toBe(
      'life cycle: 1st Saturn return 2026-12-20, last pass 2027-08-30 (within 1° from 2026-12-01 · leaves 2027-09-20) · Neptune square natal Neptune 2028-05-09, last pass 2029-03-10 (within 1° from 2028-04-10 · leaves 2029-04-06)'
    )
    const ko = formatLifecycleLine(entries, 'ko', TODAY)
    expect(ko).toBe(
      '생애주기: 첫 토성 회귀 2026-12-20, 마지막 통과 2027-08-30 (1° 안 2026-12-01부터 · 2027-09-20 이탈) · 해왕성 본명 사각 2028-05-09, 마지막 통과 2029-03-10 (1° 안 2028-04-10부터 · 2029-04-06 이탈)'
    )
    expect(ko).not.toMatch(VERDICT_KO)
  })

  it('no entry → null', () => {
    expect(formatLifecycleLine([], 'ko', TODAY)).toBeNull()
  })
})
