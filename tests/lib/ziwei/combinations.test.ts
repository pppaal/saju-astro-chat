/** Well-known combinations and the facts behind them (docs/doctrine/ziwei.md §8). */
import { describe, expect, it } from 'vitest'
import type { ZiweiChart, ZiweiCombination } from '@/lib/ziwei'
import { COMBINATIONS } from '@/lib/ziwei/data/combinations'
import { B, castFrom, mod12, seeded, starAt } from './support'

const DIFFICULT = ['qingyang', 'tuoluo', 'huoxing', 'lingxing', 'dikong', 'dijie']

/** Synthetic charts spread over every input the rules read. */
function* charts(count: number): Generator<ZiweiChart> {
  const next = seeded(42)
  for (let i = 0; i < count; i++) {
    const year = next(60)
    yield castFrom({
      yearStem: year % 10,
      yearBranch: year % 12,
      month: next(12) + 1,
      day: next(30) + 1,
      hour: next(12),
    })
  }
}
const SAMPLE = [...charts(6000)]
const found = (id: string): { chart: ZiweiChart; hit: ZiweiCombination }[] =>
  SAMPLE.flatMap((chart) => {
    const hit = chart.combinations.find((c) => c.id === id)
    return hit ? [{ chart, hit }] : []
  })
/** Offsets from the life palace at which a star sits. */
const offset = (chart: ZiweiChart, star: Parameters<typeof starAt>[1]): number =>
  mod12(B.indexOf(starAt(chart, star) ?? '') - chart.lifeBranch.index)

describe('table', () => {
  it('has 34 combinations, each labelled with how far it was checked', () => {
    expect(COMBINATIONS).toHaveLength(34)
    const count = (e: string) => COMBINATIONS.filter((c) => c.evidence === e).length
    expect([count('condition-seen'), count('name-seen'), count('common-definition')]).toEqual([
      7, 7, 20,
    ])
  })

  it('every combination occurs, about as often as the table says', () => {
    for (const rule of COMBINATIONS) {
      const share = (100 * found(rule.name.id).length) / SAMPLE.length
      const p = rule.foundInPctOfCharts
      expect(share, rule.name.id).toBeGreaterThan(0)
      // Five standard deviations of a sample this size.
      const margin = 5 * Math.sqrt((p * (100 - p)) / SAMPLE.length)
      expect(Math.abs(share - p), rule.name.id).toBeLessThan(margin)
    }
  })
})

describe('conditions, checked against the chart by hand', () => {
  const same = (id: string, holds: (chart: ZiweiChart) => boolean) =>
    it(id, () => {
      for (const chart of SAMPLE) {
        expect(chart.combinations.some((c) => c.id === id)).toBe(holds(chart))
      }
    })
  const seen = [0, 4, 6, 8]

  same('ziFuTongGong', (c) => offset(c, 'ziwei') === 0 && offset(c, 'tianfu') === 0)
  same('ziFuJiaMing', (c) => {
    const pair = [offset(c, 'ziwei'), offset(c, 'tianfu')].sort((a, b) => a - b)
    return pair[0] === 1 && pair[1] === 11
  })
  same('riZhaoLeiMen', (c) => c.lifeBranch.hanja === '卯' && starAt(c, 'taiyang') === '卯')
  same('kongJieJiaMing', (c) => {
    const pair = [offset(c, 'dikong'), offset(c, 'dijie')].sort((a, b) => a - b)
    return pair[0] === 1 && pair[1] === 11
  })
  same('mingWuZhengYao', (c) => c.palaces[0].borrowed !== null)
  same('huoTan', (c) => offset(c, 'huoxing') === 0 && offset(c, 'tanlang') === 0)
  same('sanQi', (c) =>
    c.transformations.slice(0, 3).every((t) => seen.includes(offset(c, t.star.id as 'ziwei')))
  )
  same('zuoGuiXiangGui', (c) => {
    const pair = [offset(c, 'tiankui'), offset(c, 'tianyue_noble')].sort((a, b) => a - b)
    return pair[0] === 0 && pair[1] === 6
  })
  same('luMaJiaoChi', (c) => {
    const wealth = [offset(c, 'lucun'), offset(c, c.transformations[0].star.id as 'ziwei')]
    return seen.includes(offset(c, 'tianma')) && wealth.some((o) => seen.includes(o))
  })
})

describe('facts and broken combinations', () => {
  it('returns what formed it, with the palace and the place seen from life', () => {
    const [{ chart, hit }] = found('fuXiangChaoYuan')
    expect(hit.formedBy.map((f) => f.star?.id)).toEqual(['tianfu', 'tianxiang'])
    for (const fact of hit.formedBy) {
      expect(fact.place).toBe('trine')
      expect(['wealth', 'career']).toContain(fact.palace.id)
      const natal = chart.palaces.find((p) => p.id === fact.palace.id)
      expect(natal?.branch.id).toBe(fact.branch.id)
    }
  })

  it('only a good combination breaks, and only when something hits a palace that forms it', () => {
    let broken = 0
    for (const chart of SAMPLE.slice(0, 2000)) {
      const obstacle = chart.transformations[3].star.id
      for (const c of chart.combinations) {
        const cells = new Set([chart.lifeBranch.id, ...c.formedBy.map((f) => f.branch.id)])
        const own = c.formedBy.map((f) => f.star?.id)
        const expected = chart.palaces
          .filter((p) => cells.has(p.branch.id))
          .flatMap((p) => p.stars)
          .flatMap((s) => [
            ...(DIFFICULT.includes(s.id) && !own.includes(s.id) ? [s.id] : []),
            ...(s.id === obstacle ? [`${s.id}+ji`] : []),
          ])
        const got = c.hitBy.map((f) => `${f.star?.id}${f.transformation ? '+ji' : ''}`)
        expect([...got].sort()).toEqual([...expected].sort())
        const exempt = c.id === 'huoTan' || c.id === 'lingTan'
        const breaks = c.kind.id === 'good' && !exempt && got.length > 0
        expect(c.status.id).toBe(breaks ? 'broken' : 'formed')
        if (breaks) broken++
      }
    }
    expect(broken).toBeGreaterThan(100)
  })

  it('火貪 and 鈴貪 stay formed when hit, and still list what hits them', () => {
    const hits = [...found('huoTan'), ...found('lingTan')]
    expect(hits.length).toBeGreaterThan(20)
    expect(hits.every(({ hit }) => hit.status.id === 'formed')).toBe(true)
    expect(hits.some(({ hit }) => hit.hitBy.length > 0)).toBe(true)
    expect(
      hits.every(
        ({ hit }) => !hit.hitBy.some((f) => f.star?.id === 'huoxing' && hit.id === 'huoTan')
      )
    ).toBe(true)
  })
})
