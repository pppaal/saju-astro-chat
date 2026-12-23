/**
 * The engine against stored charts of another program (iztro 2.7.1), which it does not use. The
 * fixture holds 36 synthetic births with leap months, lunar new year and 23:30 births among them.
 */
import { describe, expect, it } from 'vitest'
import { ziweiHourAt, ziweiLayersAt, type ZiweiLayer, type ZiweiRing } from '@/lib/ziwei'
import reference from './fixtures/iztro-charts.json'
import { B, chartOf, known } from './support'

/** Names that differ between the two programs, or that two of our stars share. */
const SAME: Record<string, string> = {
  截路: 'jiekong',
  空亡: 'jiekong',
  劫殺: 'jiesha',
  天鉞: 'tianyue_noble',
  天月: 'tianyue_ill',
}
const layerRow = (l: ZiweiLayer): string =>
  `${l.lifeBranch.hanja} ${l.pillar.hanja} ${l.transformations.map((t) => t.star.hanja).join(' ')}`

describe('36 stored charts', () => {
  it.each(reference.charts.map((c) => [`${c.date} ${c.time} ${c.gender}`, c] as const))(
    '%s',
    (_name, want) => {
      const chart = chartOf(
        {
          birthDate: want.date,
          birthTime: want.time,
          gender: want.gender === 'male' ? 'male' : 'female',
          timezone: 'Asia/Shanghai',
        },
        { timeBasis: 'clock', lunarCalendar: 'chinese' }
      )
      const { year, month, day, leap } = chart.birth.lunar
      expect(`${year}-${month}-${day}${leap ? ' leap' : ''}`).toBe(want.lunar)
      expect(chart.bureau.hanja).toBe(want.bureau)
      expect(chart.lifeMaster.hanja).toBe(want.lifeMaster)
      expect(chart.bodyMaster.hanja).toBe(want.bodyMaster)
      expect(chart.bodyBranch.hanja).toBe(want.bodyPalace)

      for (const row of want.palaces) {
        const [facts, starText] = row.split(' | ')
        const [pillar, name, firstAge, ...rings] = facts.split(' ')
        const palace = chart.palaces.find((p) => p.stem.hanja + p.branch.hanja === pillar)
        expect(palace, pillar).toBeDefined()
        if (!palace) continue
        if (name !== '僕役') expect(palace.hanja.startsWith(name.slice(0, 2))).toBe(true)
        const here = palace.branch.id
        const decade = known(chart.decades).find((d) => d.branch.id === here)
        expect(decade?.ages.from).toBe(Number(firstAge))
        const at = (ring: ZiweiRing) => ring.items.find((i) => i.branch.id === here)?.hanja
        const { changsheng, boshi, suiqian, jiangqian } = chart.rings
        expect([known(changsheng), known(boshi), suiqian, jiangqian].map(at)).toEqual(
          // This program writes 歲破 for the ring's 大耗.
          rings.map((r) => (r === '歲破' ? '大耗' : r))
        )
        for (const token of starText.split(' ').filter(Boolean)) {
          const [hanja, change = ''] = token.split(':')
          const star = palace.stars.find((s) =>
            SAME[hanja] ? s.id === SAME[hanja] || s.id === `${SAME[hanja]}_aux` : s.hanja === hanja
          )
          // Its single 旬空 can be the cell this engine marks as paired.
          const paired = hanja === '旬空' && palace.stars.some((s) => s.id === 'xunkong_aux')
          expect(Boolean(star) || paired, `${hanja} in ${pillar}`).toBe(true)
          if (star) expect(star.transformation?.hanja[1] ?? '').toBe(change)
        }
      }

      const layers = ziweiLayersAt(chart, want.target)
      const hour = ziweiHourAt(chart, want.target, B.indexOf(want.targetHour))
      expect(layers.year.countAge).toBe(want.countAge)
      expect(known(layers.year.minorYear).branch.hanja).toBe(want.minorYear)
      const { year: y, month: m, day: d } = layers
      expect([y, m, d, hour].map(layerRow)).toEqual([
        want.layers.year,
        want.layers.month,
        want.layers.day,
        want.layers.hour,
      ])
      const decade = known(layers.decade)
      if (decade.phase === 'decade') expect(layerRow(decade.layer)).toBe(want.layers.decade)
      if (decade.phase === 'childhood') {
        expect(want.layers.decade[0]).toBe(decade.childhood.branch.hanja)
      }
    }
  )
})
