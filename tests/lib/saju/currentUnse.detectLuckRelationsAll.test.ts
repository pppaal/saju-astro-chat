/**
 * detectLuckRelationsAll — 운(대운·세운·월운·일진) 간지 × 본명 기둥의 관계 *전부*(S32·S34·S31).
 *
 * 판정 없이 표 조회만 한다: 천간합·천간충(4쌍)·지지충·육합·형·파·해·원진·반합(왕지 짝, 빠진
 * 지지 명시)·삼합(국 완성)·공망. 캘린더 saju-hyeongchung 추출기(일진 전용)와 같은 표를 쓰므로
 * 같은 간지면 같은 관계가 나와야 한다(방합만 제외 — 운 교차 줄엔 싣지 않는다).
 */
import { describe, it, expect } from 'vitest'
import {
  detectLuckRelationsAll,
  type LuckRelation,
  type NatalStemBranchPillars,
} from '@/lib/saju/currentUnse'
import extractor from '@/lib/calendar-engine/extractors/saju-hyeongchung'
import { computeDayBranch, computeDayStem } from '@/lib/calendar-engine/extractors/saju-shinsal'
import type { ActiveSignal, ExtractorContext } from '@/lib/calendar-engine/types'

const sb = (s: string) => ({ stem: s[0], branch: s[1] })
const natal = (y: string, m: string, d: string, t: string | null): NatalStemBranchPillars => ({
  year: sb(y),
  month: sb(m),
  day: sb(d),
  time: t ? sb(t) : null,
})
const brief = (rels: LuckRelation[]) =>
  rels.map((r) => `${r.kind}:${r.natalPillar}:${r.luckChar}${r.natalChar}`)

// 1990-05-15 14:30 여 서울 — 庚午 辛巳 庚辰 癸未, 공망 申酉.
const A = natal('庚午', '辛巳', '庚辰', '癸未')
// 1988-08-08 시간 미상 서울 — 戊辰 庚申 乙未(삼주), 공망 辰巳.
const C = natal('戊辰', '庚申', '乙未', null)

describe('detectLuckRelationsAll — case A (庚午 辛巳 庚辰 癸未)', () => {
  it('daeun 丁丑: harm+resentment with year, break with day, stem clash + branch clash with hour', () => {
    expect(brief(detectLuckRelationsAll(A, '丁', '丑'))).toEqual([
      '지지해:year:丑午',
      '원진:year:丑午',
      '지지파:day:丑辰',
      '천간충:time:丁癸',
      '지지충:time:丑未',
    ])
  })

  it('seun 丙午: self-punishment with year, stem combine (Water) with month, union with hour', () => {
    const rels = detectLuckRelationsAll(A, '丙', '午')
    expect(brief(rels)).toEqual(['지지형:year:午午', '천간합:month:丙辛', '지지육합:time:午未'])
    expect(rels[1].extra?.element).toBe('수')
  })

  it('wolun 庚子: clash with year, half-trine with day (申 absent), harm+resentment with hour', () => {
    const rels = detectLuckRelationsAll(A, '庚', '子')
    expect(brief(rels)).toEqual([
      '지지충:year:子午',
      '반합:day:子辰',
      '지지해:time:子未',
      '원진:time:子未',
    ])
    const half = rels.find((r) => r.kind === '반합')!
    expect(half.extra).toMatchObject({ element: '수', missing: '申' })
    expect(half.extra?.trio).toEqual(['申', '子', '辰'])
  })

  it('includeHour=false drops every hour-pillar relation (time unknown, CONVENTIONS §5)', () => {
    const rels = detectLuckRelationsAll(A, '庚', '子', { includeHour: false })
    expect(rels.some((r) => r.natalPillar === 'time')).toBe(false)
    expect(brief(rels)).toEqual(['지지충:year:子午', '반합:day:子辰'])
  })

  it('iljin 庚申 falls in the day-pillar void pair 申酉 → one 공망 entry at the end', () => {
    const rels = detectLuckRelationsAll(A, '庚', '申', { voidBranches: ['申', '酉'] })
    expect(rels.at(-1)).toEqual({
      kind: '공망',
      luckChar: '申',
      natalPillar: 'day',
      natalChar: '申酉',
    })
    expect(rels.filter((r) => r.kind === '공망')).toHaveLength(1)
  })
})

describe('detectLuckRelationsAll — case C (戊辰 庚申 乙未, hour unknown)', () => {
  it('daeun 丙辰: self-punishment with year and natal void 辰巳', () => {
    expect(
      brief(
        detectLuckRelationsAll(C, '丙', '辰', { includeHour: false, voidBranches: ['辰', '巳'] })
      )
    ).toEqual(['지지형:year:辰辰', '공망:day:辰辰巳'])
  })

  it('wolun 子 with natal 辰+申 completes 申子辰 → trine per holder, no half-trine duplicates', () => {
    const rels = detectLuckRelationsAll(C, '庚', '子', { includeHour: false })
    expect(brief(rels)).toEqual([
      '천간합:day:庚乙',
      '지지해:day:子未',
      '원진:day:子未',
      '지지삼합:year:子辰',
      '지지삼합:month:子申',
    ])
    expect(rels.some((r) => r.kind === '반합')).toBe(false)
    const trine = rels.find((r) => r.kind === '지지삼합')!
    expect(trine.extra).toMatchObject({ element: '수', trio: ['申', '子', '辰'] })
  })

  it('a 生-墓 pair (申辰) is not a half-trine', () => {
    const rels = detectLuckRelationsAll(natal('甲申', '甲午', '甲午', null), '甲', '辰')
    expect(rels.some((r) => r.kind === '반합' || r.kind === '지지삼합')).toBe(false)
  })
})

// ── 캘린더 일진 추출기와 같은 표인지 — 60갑자 전부 × 본명 몇 개 ──
const KIND_OF: Record<string, LuckRelation['kind']> = {
  천간합: '천간합',
  천간충: '천간충',
  육합: '지지육합',
  반합: '반합',
  삼합: '지지삼합',
  지지충: '지지충',
  지지형: '지지형',
  원진: '원진',
  파: '지지파',
  해: '지지해',
}

function extractorRows(n: NatalStemBranchPillars, iso: string): string[] {
  const p = (x: { stem: string; branch: string }) => ({
    heavenlyStem: { name: x.stem },
    earthlyBranch: { name: x.branch },
  })
  const ctx = {
    natal: {
      saju: {
        pillars: {
          year: p(n.year),
          month: p(n.month),
          day: p(n.day),
          time: n.time ? p(n.time) : null,
        },
      },
    },
    range: { start: `${iso}T00:00:00.000Z`, end: `${iso}T23:59:59.999Z`, granularity: 'day' },
    cache: { get: () => undefined, set: () => undefined },
  } as unknown as ExtractorContext
  const out = extractor.extract(ctx) as ActiveSignal[]
  const rows: string[] = []
  for (const s of out) {
    const d = s.evidence.detail as {
      kindLabel: string
      natalPillar?: string
      natalPillars?: string[]
    }
    if (d.kindLabel === '방합') continue
    const kind = KIND_OF[d.kindLabel]
    expect(kind, d.kindLabel).toBeTruthy()
    for (const pillar of d.natalPillars ?? [d.natalPillar]) rows.push(`${kind}:${pillar}`)
  }
  return rows.sort()
}

describe('detectLuckRelationsAll = saju-hyeongchung extractor (same tables, 60 jiazi)', () => {
  const NATALS: Array<[string, NatalStemBranchPillars]> = [
    ['A', A],
    ['C (three pillars)', C],
    ['D 庚午 戊子 辛未 戊子', natal('庚午', '戊子', '辛未', '戊子')],
    ['B3 乙亥 己卯 庚子 辛巳', natal('乙亥', '己卯', '庚子', '辛巳')],
  ]
  for (const [label, n] of NATALS) {
    it(`${label}: every day pillar of 60 consecutive days gives the same relation set`, () => {
      const seen = new Set<string>()
      for (let i = 0; i < 60; i++) {
        const date = new Date(Date.UTC(2026, 0, 1 + i))
        const iso = date.toISOString().slice(0, 10)
        const stem = computeDayStem(date)!
        const branch = computeDayBranch(date)!
        seen.add(stem + branch)
        const mine = detectLuckRelationsAll(n, stem, branch, { includeHour: !!n.time })
          .map((r) => `${r.kind}:${r.natalPillar}`)
          .sort()
        expect(mine, `${iso} ${stem}${branch}`).toEqual(extractorRows(n, iso))
      }
      expect(seen.size).toBe(60)
    })
  }
})

describe('detectLuckRelationsAll — includeRepeats (G7: same stem / branch / pillar, 反吟)', () => {
  it('monthly 辛丑 × luck 丁丑 → one 동일지지 丑 entry (opt-in only)', () => {
    const luck = natal('丁丑', '丁丑', '丁丑', null)
    // 본명 대신 운 기둥 하나를 대상으로 — period × period 도 같은 함수.
    const target: NatalStemBranchPillars = { year: sb('丁丑'), month: sb('丁丑'), day: sb('丁丑') }
    void luck
    const rels = detectLuckRelationsAll(target, '辛', '丑', { includeRepeats: true })
    expect(
      rels.filter((r) => r.kind === '동일지지').map((r) => `${r.luckChar}${r.natalChar}`)
    ).toEqual(['丑丑', '丑丑', '丑丑'])
    expect(rels.some((r) => r.kind === '동일천간' || r.kind === '복음')).toBe(false)
  })

  it('luck 庚辰 × natal day 庚辰 → 복음 (伏吟) with the two-character pillar, not same stem/branch', () => {
    const rels = detectLuckRelationsAll(A, '庚', '辰', { includeRepeats: true })
    const day = rels.filter((r) => r.natalPillar === 'day')
    expect(day.map((r) => r.kind)).toContain('복음')
    expect(day.find((r) => r.kind === '복음')).toMatchObject({
      luckChar: '庚辰',
      natalChar: '庚辰',
    })
    expect(day.some((r) => r.kind === '동일천간' || r.kind === '동일지지')).toBe(false)
    // 년주 庚午 — 천간만 같다.
    expect(rels.find((r) => r.natalPillar === 'year' && r.kind === '동일천간')).toMatchObject({
      luckChar: '庚',
      natalChar: '庚',
    })
  })

  it('luck 丁丑 × natal hour 癸未 → 반음 (stem clash + branch clash on one pillar), clash rows kept', () => {
    const rels = detectLuckRelationsAll(A, '丁', '丑', { includeRepeats: true })
    const hour = rels.filter((r) => r.natalPillar === 'time')
    expect(hour.map((r) => r.kind)).toEqual(['천간충', '지지충', '반음'])
    expect(hour[2]).toMatchObject({ luckChar: '丁丑', natalChar: '癸未' })
  })

  it('default output is unchanged (no repeat kinds without the flag)', () => {
    for (const [s, b] of [
      ['庚', '辰'],
      ['丁', '丑'],
      ['辛', '丑'],
    ]) {
      const plain = detectLuckRelationsAll(A, s, b)
      const withFlag = detectLuckRelationsAll(A, s, b, { includeRepeats: true })
      expect(plain.some((r) => ['동일천간', '동일지지', '복음', '반음'].includes(r.kind))).toBe(
        false
      )
      expect(
        withFlag.filter((r) => !['동일천간', '동일지지', '복음', '반음'].includes(r.kind))
      ).toEqual(plain)
    }
  })

  it('respects includeHour=false for repeats too', () => {
    const rels = detectLuckRelationsAll(A, '癸', '未', { includeRepeats: true, includeHour: false })
    expect(rels.some((r) => r.natalPillar === 'time')).toBe(false)
  })
})
