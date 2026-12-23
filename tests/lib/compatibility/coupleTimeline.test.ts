/**
 * 커플 시기표(coupleTimeline) — 순수 부분: 커플 태그, 배우자 자리 관계(합·충·형·해), 두 일지 사이
 * 관계(삼합 완성·묶인 두 자리 흔들림), 자리 잡기 좋음, 줄 포맷과 요약 줄(가장 예민·둘 다 눌림·자리
 * 흔들림·한 사람 눌림·아무도 안 눌림·자리 잡기 좋음). 천체력이 필요 없다.
 */
import { describe, it, expect } from 'vitest'
import {
  coupleCell,
  coupleTag,
  formatCoupleMonths,
  formatCoupleYearDetail,
  formatCoupleYears,
  type CoupleMonth,
  type CoupleYear,
} from '@/lib/compatibility/coupleTimeline'
import type { LifeVerdict } from '@/lib/destiny/lifeMap'

const v = (tone: LifeVerdict['tone'], love: LifeVerdict['love'] = [], areas = {}): LifeVerdict => ({
  tone,
  voidHit: false,
  areas,
  love,
})
// 辰(A 일지)·酉(B 일지) — 辰酉 육합으로 묶인 두 자리.
const SEATS = { dayA: '辰', dayB: '酉' }

describe('coupleTag', () => {
  it('names who is pressed, and good only when no one is pressed and one side is warm', () => {
    expect(coupleTag(v('pressing'), v('pressing'))).toBe('pressedBoth')
    expect(coupleTag(v('pressing'), v('supportive'))).toBe('pressedA')
    expect(coupleTag(v('mixed'), v('pressing'))).toBe('pressedB')
    expect(coupleTag(v('supportive'), v('steady'))).toBe('good')
    expect(coupleTag(v('steady'), v('supportive'))).toBe('good')
    expect(coupleTag(v('supportive'), v('mixed'))).toBe('clear')
    expect(coupleTag(v('steady'), v('steady'))).toBe('clear')
  })
})

describe('coupleCell', () => {
  it('reads what the period branch does to each spouse seat', () => {
    // 戌: 辰戌 충(A), 酉戌 해(B).
    const c = coupleCell('庚', '戌', v('pressing'), v('pressing'), SEATS)
    expect(c.seats).toEqual([
      { who: 'A', kind: 'clash' },
      { who: 'B', kind: 'harm' },
    ])
    // 두 일지가 辰酉 합으로 묶였는데 그 하나를 충 → 묶인 두 자리 흔들림.
    expect(c.pair).toEqual(['tieShaken'])
    // 辰: 辰辰 자형(A), 辰酉 합(B).
    expect(coupleCell('甲', '辰', v('mixed'), v('mixed'), SEATS).seats).toEqual([
      { who: 'A', kind: 'punishment' },
      { who: 'B', kind: 'union' },
    ])
  })

  it('marks a pair trine when the branch completes a trine with both day branches', () => {
    // 申子辰 — A 일지 子, B 일지 辰, 그해 申.
    const c = coupleCell('戊', '申', v('mixed'), v('mixed'), { dayA: '子', dayB: '辰' })
    expect(c.pair).toContain('trine')
    expect(c.pair).not.toContain('tieShaken')
  })

  it('commit needs a partner sign or seat tie on both sides and nothing that shakes the seats', () => {
    const p = ['partner'] as LifeVerdict['love']
    // 乙巳 — 일지와 관계 없음, 두 사람 다 배우자 별.
    expect(coupleCell('乙', '巳', v('mixed', p), v('pressing', p), SEATS).commit).toBe(true)
    // 한쪽만 배우자 별 → 아님.
    expect(coupleCell('乙', '巳', v('mixed', p), v('mixed'), SEATS).commit).toBe(false)
    // 둘 다 눌림 → 아님.
    expect(coupleCell('乙', '巳', v('pressing', p), v('pressing', p), SEATS).commit).toBe(false)
    // 배우자 자리 형(辰辰) → 아님.
    expect(coupleCell('甲', '辰', v('mixed', p), v('mixed', p), SEATS).commit).toBe(false)
    // 일지 충 신호 → 아님.
    expect(
      coupleCell('乙', '巳', v('mixed', ['partner', 'shake']), v('mixed', p), SEATS).commit
    ).toBe(false)
    // 두 일지와 삼합을 이루면 배우자 별이 없어도 묶인 것으로 본다.
    expect(coupleCell('戊', '申', v('mixed'), v('mixed'), { dayA: '子', dayB: '辰' }).commit).toBe(
      true
    )
  })
})

function year(y: number, stem: string, branch: string, a: LifeVerdict, b: LifeVerdict): CoupleYear {
  return { year: y, ageA: y - 1990, ageB: y - 1988, ...coupleCell(stem, branch, a, b, SEATS) }
}

const lovePlus = { people: { mark: 'warmth' as const, light: false } }
const homeMinus = { home: { mark: 'friction' as const, light: false } }
const ROWS: CoupleYear[] = [
  year(2025, '乙', '巳', v('mixed', ['partner']), v('pressing', ['partner'])),
  year(2026, '丙', '午', v('supportive', [], lovePlus), v('steady')),
  year(2027, '丁', '未', v('mixed'), v('mixed')),
  year(2028, '戊', '申', v('pressing'), v('pressing', [], homeMinus)),
  year(2029, '己', '酉', v('pressing'), v('mixed')),
  year(2030, '庚', '戌', v('pressing'), v('pressing')),
]

describe('formatCoupleYears', () => {
  const text = formatCoupleYears(ROWS, 'en')
  const lines = text.split('\n')

  it('heads the block as decided in code, with a legend', () => {
    expect(lines[0]).toBe('== COUPLE YEARS (decided in code) ==')
    expect(lines[1]).toMatch(/^\(saju year turns at Ipchun.*both\+ good for both.*commit: /)
  })

  it('prints one row per year; pressing shows only in the tag', () => {
    expect(lines[2]).toBe('2025 乙巳 35/37 B- · A mixed partner · B partner · commit')
    expect(lines[3]).toBe('2026 丙午 36/38 both+ · A supportive love+ · B steady')
    expect(lines[4]).toBe('2027 丁未 37/39 clear · A mixed · B mixed')
    expect(lines[5]).toBe('2028 戊申 38/40 both- · B home-')
    expect(lines[7]).toBe('2030 庚戌 40/42 both- · seat A clash, B harm · tie shaken')
  })

  it('code picks the hardest, the pressed and the open runs', () => {
    const summary = lines.filter((l) => l.startsWith('summary (code)'))
    expect(summary).toEqual([
      'summary (code) · hardest (both pressed + spouse seat shaken): 2030 (A clash, tie shaken)',
      'summary (code) · both pressed: 2028, 2030',
      'summary (code) · spouse seat shaken: 2029~2030',
      'summary (code) · one pressed: A 2029 · B 2025',
      'summary (code) · no one pressed (+ = good for both inside): 2026~2027 (+)',
      'summary (code) · commit: 2025 (B pressed)',
    ])
  })

  it('KO keeps the same rows with Korean words', () => {
    const ko = formatCoupleYears(ROWS, 'ko').split('\n')
    expect(ko[0]).toBe('== 커플 해마다 (코드가 판정) ==')
    expect(ko[2]).toBe('2025 乙巳 35/37 B- · A 섞임 배우자 별 · B 배우자 별 · 자리 잡기 좋음')
    expect(ko).toContain(
      '요약(코드) · 가장 예민(둘 다 눌림 + 배우자 자리 흔들림): 2030 (A 충, 묶인 자리 흔들림)'
    )
  })

  it('no rows, no block', () => {
    expect(formatCoupleYears([], 'en')).toBe('')
  })
})

describe('formatCoupleMonths / formatCoupleYearDetail', () => {
  const month = (from: string, through: string, a: LifeVerdict, b: LifeVerdict): CoupleMonth => ({
    from,
    through,
    ...coupleCell('庚', '子', a, b, SEATS),
  })
  const MONTHS = [
    month('2026-12-06', '2027-01-04', v('pressing'), v('pressing')),
    month('2027-01-05', '2027-02-03', v('pressing'), v('pressing')),
    month('2027-02-04', '2027-03-05', v('supportive'), v('mixed')),
  ]

  it('marks the current month and gives from~through spans in the summary', () => {
    const lines = formatCoupleMonths(MONTHS, 'en', '2026-12-23').split('\n')
    expect(lines[0]).toBe('== COUPLE MONTHS (decided in code) ==')
    expect(lines[2]).toBe('2026-12-06 庚子 (now) both-')
    expect(lines[3]).toBe('2027-01-05 庚子 both-')
    expect(lines).toContain('summary (code) · both pressed: 2026-12-06~2027-02-03')
    expect(lines).toContain(
      'summary (code) · no one pressed (+ = good for both inside): 2027-02-04~2027-03-05'
    )
  })

  it('year detail heads with the year, EN and KO', () => {
    expect(formatCoupleYearDetail(2023, MONTHS, 'en').split('\n')[0]).toBe(
      '## COUPLE YEAR DETAIL 2023 (decided in code)'
    )
    expect(formatCoupleYearDetail(2023, MONTHS, 'ko').split('\n')[0]).toBe(
      '## 커플 그해 달마다 2023 (코드가 판정)'
    )
    expect(formatCoupleYearDetail(2023, [], 'en')).toBe('')
  })
})
