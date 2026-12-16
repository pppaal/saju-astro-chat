/**
 * Day grade fix v21 (cal3 cross-v2-spec, correctness §5.7) — three saju scoring rules:
 *
 *   A. A combination (삼합·방합·천간합·육합·반합) that forms an element this chart avoids
 *      (yongsin.avoid) scores −|p| and its text says so. Other combinations stay positive.
 *   B. Element-flow lines take their sign from yongsin: useful element +|p|, avoided −|p|,
 *      no line when the element is neither.
 *   C. At most one symbolic star (shinsal) in the day score's top 8.
 */
import { describe, it, expect } from 'vitest'
import hyeongchung from '@/lib/calendar-engine/extractors/saju-hyeongchung'
import elementFlow from '@/lib/calendar-engine/extractors/saju-element-flow'
import {
  deriveLayeredScores,
  topDayContributors,
} from '@/lib/calendar-engine/derivers/layeredScore'
import { computeBaseRates } from '@/lib/calendar-engine/derivers/surprise'
import { STEMS } from '@/lib/saju/constants'
import type {
  ActiveSignal,
  CalendarCell,
  ExtractorContext,
  Polarity,
  SignalKind,
} from '@/lib/calendar-engine/types'

const BR = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
const ST = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
// 2026-01-06 = 庚辰 일(JDN 앵커).
const offset = (n: number) => Math.round((Date.UTC(2026, 0, n) - Date.UTC(2026, 0, 6)) / 86_400_000)
const branchOn = (n: number) => BR[(((4 + offset(n)) % 12) + 12) % 12]
const stemOn = (n: number) => ST[(((6 + offset(n)) % 10) + 10) % 10]
const dayRange = (n: number) => {
  const iso = new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10)
  return { start: `${iso}T00:00:00.000Z`, end: `${iso}T23:59:59.999Z` }
}
const dayWith = (pred: (n: number) => boolean) => {
  for (let n = 1; n <= 60; n++) if (pred(n)) return dayRange(n)
  throw new Error('no day')
}

interface Yongsin {
  primary?: string
  secondary?: string
  avoid?: string[]
}

function sajuCtx(
  branches: [string, string, string, string],
  stems: [string, string, string, string],
  range: { start: string; end: string },
  yongsin?: Yongsin
): ExtractorContext {
  const p = (i: number) => {
    const stem = STEMS.find((s) => s.name === stems[i])!
    return {
      heavenlyStem: { name: stems[i], element: stem.element, yin_yang: stem.yin_yang },
      earthlyBranch: { name: branches[i] },
    }
  }
  return {
    natal: {
      saju: {
        pillars: { year: p(0), month: p(1), day: p(2), time: p(3) },
        ...(yongsin ? { yongsin } : {}),
      },
    },
    range: { ...range, granularity: 'day' },
    cache: { get: () => undefined, set: () => undefined },
  } as unknown as ExtractorContext
}

const labelOf = (s: ActiveSignal) => (s.evidence.detail as { kindLabel: string }).kindLabel

describe('grade fix A — a combination that forms an avoided element weighs down', () => {
  // 亥 + 未 natal, 卯 day → 亥卯未 wood frame.
  const branches: [string, string, string, string] = ['亥', '未', '丑', '午']
  const stems: [string, string, string, string] = ['丁', '癸', '戊', '丁']
  const range = dayWith((n) => branchOn(n) === '卯')

  it('wood avoided (earth day master) → the 삼합 scores −3 and says it can feel heavy', () => {
    const out = hyeongchung.extract(
      sajuCtx(branches, stems, range, { primary: '화', avoid: ['목', '수'] })
    )
    const s = out.find((x) => labelOf(x) === '삼합')!
    expect(s.polarity).toBe(-3)
    const d = s.evidence.detail as Record<string, unknown>
    expect(d.formedElement).toBe('목')
    expect(d.formedElementAvoided).toBe(true)
    expect(s.english).toContain('Rabbit')
    expect(s.english).toMatch(/hard one to use, so it can feel heavy rather than smooth\.$/)
    expect(s.korean).toMatch(/버겁게 느껴질 수 있어요\.$/)
  })

  it('the same day stays +3 when wood is not avoided, and without yongsin at all', () => {
    for (const ys of [{ primary: '목', avoid: ['금'] }, undefined]) {
      const out = hyeongchung.extract(sajuCtx(branches, stems, range, ys))
      const s = out.find((x) => labelOf(x) === '삼합')!
      expect(s.polarity).toBe(3)
      expect((s.evidence.detail as Record<string, unknown>).formedElementAvoided).toBe(false)
      expect(s.english).not.toContain('hard one to use')
    }
  })

  it('육합 uses its formed element too: 寅亥 forms wood', () => {
    const r = dayWith((n) => branchOn(n) === '寅')
    const hard = hyeongchung
      .extract(sajuCtx(['亥', '丑', '午', '午'], stems, r, { avoid: ['목'] }))
      .find((x) => labelOf(x) === '육합')!
    expect(hard.polarity).toBe(-2)
    expect((hard.evidence.detail as Record<string, unknown>).formedElement).toBe('목')
    const easy = hyeongchung
      .extract(sajuCtx(['亥', '丑', '午', '午'], stems, r, { avoid: ['금'] }))
      .find((x) => labelOf(x) === '육합')!
    expect(easy.polarity).toBe(2)
  })

  it('clashes keep their own sign (the fix touches combinations only)', () => {
    const r = dayWith((n) => branchOn(n) === '子')
    const clashes = (ys?: Yongsin) =>
      hyeongchung
        .extract(sajuCtx(['午', '丑', '寅', '辰'], stems, r, ys))
        .filter((x) => labelOf(x) === '지지충')
        .map((x) => x.polarity)
    expect(clashes({ avoid: ['수', '화'] })).toEqual(clashes())
    expect(clashes().every((p) => p < 0)).toBe(true)
  })
})

describe('grade fix B — element-flow lines follow yongsin', () => {
  // Earth day master (戊). Useful: Metal (output, base −1) and Fire (resource, base +2).
  // Avoided: Wood (officer, base −2) and Water. Earth itself is neutral here.
  const stems: [string, string, string, string] = ['丁', '癸', '戊', '丁']
  const branches: [string, string, string, string] = ['亥', '未', '丑', '午']
  const ys: Yongsin = { primary: '금', secondary: '화', avoid: ['목', '수'] }
  const stemLine = (range: { start: string; end: string }, y?: Yongsin) =>
    elementFlow
      .extract(sajuCtx(branches, stems, range, y))
      .find((s) => (s.evidence.detail as { source: string }).source === 'stem')

  it('a useful element is positive even when the old table sign was negative (Metal: −1 → +1)', () => {
    const r = dayWith((n) => ['庚', '辛'].includes(stemOn(n)))
    expect(stemLine(r, ys)?.polarity).toBe(1)
  })

  it('a useful resource stays positive (Fire: +2)', () => {
    const r = dayWith((n) => ['丙', '丁'].includes(stemOn(n)))
    expect(stemLine(r, ys)?.polarity).toBe(2)
  })

  it('an avoided element is negative (Wood: −2)', () => {
    const r = dayWith((n) => ['甲', '乙'].includes(stemOn(n)))
    expect(stemLine(r, ys)?.polarity).toBe(-2)
  })

  it('a neutral element gives no line (Earth), and so does a chart with no yongsin', () => {
    const earth = dayWith((n) => ['戊', '己'].includes(stemOn(n)))
    expect(stemLine(earth, ys)).toBeUndefined()
    const fire = dayWith((n) => ['丙', '丁'].includes(stemOn(n)))
    expect(stemLine(fire, undefined)).toBeUndefined()
  })
})

describe('grade fix C — at most one symbolic star in the day top 8', () => {
  let seq = 0
  const sig = (kind: SignalKind, polarity: Polarity, name = `s${seq++}`): ActiveSignal => ({
    id: name,
    source: 'saju',
    kind,
    name,
    polarity,
    layer: 'daily',
    active: {
      start: '2026-01-01T00:00:00.000Z',
      peak: '2026-01-01T12:00:00.000Z',
      end: '2026-01-01T23:59:59.999Z',
    },
    weight: 1,
    evidence: { module: 'test', detail: {} },
  })
  const cell = (date: string, signals: ActiveSignal[]): CalendarCell =>
    ({
      datetime: `${date}T00:00:00.000Z`,
      signals,
      derivedScore: 50,
      salience: 0,
      matchedPatterns: [],
      topReasons: [],
    }) as unknown as CalendarCell

  it('four rare stars on one day count as one; the next signals take the other seats', () => {
    const stars = [1, 2, 3, 4].map((i) => sig('shinsal', 3, `star${i}`))
    const rest = [1, 2, 3, 4].map((i) => sig('pillar-sibsin', -1, `plain${i}`))
    const filler = Array.from({ length: 9 }, (_, i) =>
      cell(`2026-01-${String(i + 2).padStart(2, '0')}`, [sig('pillar-sibsin', 1, 'common')])
    )
    const cells = [cell('2026-01-01', [...stars, ...rest]), ...filler]
    const rates = computeBaseRates(cells)
    const top = topDayContributors(cells[0].signals, rates)
    expect(top.filter((t) => t.kind === 'shinsal')).toHaveLength(1)
    expect(top.filter((t) => t.kind === 'pillar-sibsin')).toHaveLength(4)

    // Uncapped, four +3 stars would outweigh four −1 lines (4×3 vs 4×1 at the same rarity).
    // Capped, one star (+3) against four −1 lines leans the other way, and the grade uses
    // the same capped list.
    const signed = top.reduce((a, t) => a + Math.sign(t.polarity) * t.importance, 0)
    expect(signed).toBeLessThan(0)
    expect(deriveLayeredScores(cells).daily.get('2026-01-01')!.score).toBeLessThan(50)
  })
})
