/**
 * counselorTiming — 상담사 점성 타이밍 줄의 순수 포매터 (A13 트랜짓 · A08 ZR · A21 생애주기).
 *
 * 판정 없이 날짜 달린 사실만: 접근/분리, 정지 날짜와 그 뒤의 접근/분리, 가장 가까운 날,
 * 오브 안 마지막 날, ZR 기간, 생애주기 통과. 날짜는 하나의 타임라인 — 보는 사람의 해 안이면
 * MM-DD, 아니면 YYYY-MM-DD. 실제 천체력 값은 counselorTiming.real.node 에서 본다.
 */
import { describe, it, expect } from 'vitest'
import {
  formatLifecycleLine,
  formatTransitRows,
  formatZrLine,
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
    closest: '2026-12-07',
    inOrbTo: '2027-04-11',
  },
  {
    transit: 'Saturn',
    natal: 'Uranus',
    type: 'square',
    orb: 1.24,
    applying: false,
    station: { day: '2026-12-11', applyingAfter: true },
    closest: '2027-01-17',
    inOrbTo: '2027-03-18',
  },
  {
    transit: 'Saturn',
    natal: 'Neptune',
    type: 'square',
    orb: 0.1,
    applying: true,
    station: { day: '2026-12-11', applyingAfter: false },
    closest: '2026-12-11',
    inOrbTo: '2027-03-07',
  },
  {
    transit: 'Sun',
    natal: 'Venus',
    type: 'trine',
    orb: 2.5,
    applying: false,
    inOrbTo: '2026-12-09',
  },
]

/** 판정어 — 좋다/나쁘다·강약·점수·길흉. 중립 기술 라벨([square]·applying)은 사실이라 괜찮다. */
const VERDICT_EN =
  /\b(good|bad|favou?rable|unfavou?rable|strong|weak|lucky|unlucky|benefic|malefic|positive|negative|score|grade)\b/i
const VERDICT_KO = /좋|나쁜|나쁨|강한|약한|유리|불리|길하|흉하|점수|등급/

describe('formatTransitRows (A13)', () => {
  it('EN — status, station, closest, in-orb end on one timeline; Moon tagged (today) only', () => {
    expect(formatTransitRows(ROWS, 'en', TODAY)).toEqual([
      'transits (orb≤3°):',
      '  Moon(t) [sextile] Moon 0.0° (today)',
      '  Node(t) [square] Fortune 0.1° separating · closest 12-07 · in orb to 2027-04-11',
      '  Saturn(t) [square] Uranus 1.2° separating, applying after station 12-11 · closest 2027-01-17 · in orb to 2027-03-18',
      '  Saturn(t) [square] Neptune 0.1° applying, separating after station 12-11 · closest 12-11 · in orb to 2027-03-07',
      '  Sun(t) [trine] Venus 2.5° separating · in orb to 12-09',
    ])
  })

  it('KO — 접근/분리 · 정지 후 · 가장 가까움 · 까지 오브 내', () => {
    expect(formatTransitRows(ROWS, 'ko', TODAY)).toEqual([
      '트랜짓 (오브≤3°):',
      '  달(t) [협력] 달 0.0° (오늘)',
      '  북교점(t) [긴장] 포르투나 0.1° 분리 · 가장 가까움 12-07 · 2027-04-11까지 오브 내',
      '  토성(t) [긴장] 천왕성 1.2° 분리, 12-11 정지 후 다시 접근 · 가장 가까움 2027-01-17 · 2027-03-18까지 오브 내',
      '  토성(t) [긴장] 해왕성 0.1° 접근, 12-11 정지 후 분리 · 가장 가까움 12-11 · 2027-03-07까지 오브 내',
      '  태양(t) [조화] 금성 2.5° 분리 · 12-09까지 오브 내',
    ])
  })

  it('a row without a calendar run keeps orb + status only', () => {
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

describe('formatZrLine (A08)', () => {
  const periods = [
    {
      level: 1 as const,
      sign: 'Aquarius',
      start: '2017-05-15',
      end: '2047-05-15',
      peak: false,
      loosing: false,
    },
    {
      level: 2 as const,
      sign: 'Leo',
      start: '2026-07-15',
      end: '2028-02-13',
      peak: true,
      loosing: false,
    },
  ]

  it('EN/KO — L1 · L2 with start~end, peak tag', () => {
    expect(formatZrLine(periods, 'en', TODAY)).toBe(
      'ZR Spirit: L1 Aquarius 2017-05-15~2047-05-15 · L2 Leo 07-15~2028-02-13 (peak)'
    )
    expect(formatZrLine(periods, 'ko', TODAY)).toBe(
      'ZR 영혼: L1 물병 2017-05-15~2047-05-15 · L2 사자 07-15~2028-02-13 (정점)'
    )
  })

  it('loosing of the bond is a tag on the same period', () => {
    const line = formatZrLine([{ ...periods[1], peak: true, loosing: true }], 'en', TODAY)
    expect(line).toBe('ZR Spirit: L2 Leo 07-15~2028-02-13 (peak, loosing of the bond)')
    expect(formatZrLine([{ ...periods[1], peak: false, loosing: true }], 'ko', TODAY)).toBe(
      'ZR 영혼: L2 사자 07-15~2028-02-13 (결 풀림)'
    )
  })

  it('no period → null', () => {
    expect(formatZrLine([], 'en', TODAY)).toBeNull()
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
    ).toBe('life cycle: 3rd Jupiter return 2027-07-22 (in orb 2027-07-17~2027-07-26)')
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
      'life cycle: 1st Saturn return 12-20, last pass 2027-08-30 (in orb 12-01~2027-09-20) · Neptune square natal Neptune 2028-05-09, last pass 2029-03-10 (in orb 2028-04-10~2029-04-06)'
    )
    const ko = formatLifecycleLine(entries, 'ko', TODAY)
    expect(ko).toBe(
      '생애주기: 첫 토성 회귀 12-20, 마지막 통과 2027-08-30 (오브 12-01~2027-09-20) · 해왕성 본명 사각 2028-05-09, 마지막 통과 2029-03-10 (오브 2028-04-10~2029-04-06)'
    )
    expect(ko).not.toMatch(VERDICT_KO)
  })

  it('no entry → null', () => {
    expect(formatLifecycleLine([], 'ko', TODAY)).toBeNull()
  })
})
