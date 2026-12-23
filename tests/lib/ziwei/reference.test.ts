/**
 * The engine against stored charts that it did not make (docs/doctrine/ziwei.md §11):
 * - iztro 2.7.1: 36 synthetic births with every natal item and the five period charts,
 * - ziwei-lite 1.3.1: 26 synthetic births with the default options, from clock time to star,
 * - 30 charts printed in the 全書, the only source here that is not a program.
 */
import { describe, expect, it } from 'vitest'
import {
  ziweiHourAt,
  ziweiLayersAt,
  type ZiweiChart,
  type ZiweiLayer,
  type ZiweiRing,
} from '@/lib/ziwei'
import type { StarId } from '@/lib/ziwei/data/stars'
import book from './fixtures/book-charts.json'
import reference from './fixtures/iztro-charts.json'
import lite from './fixtures/ziwei-lite-charts.json'
import { B, castFrom, chartOf, known, S, starAt } from './support'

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

describe('iztro: 36 charts', () => {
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

const MAIN: readonly StarId[] = [
  'ziwei',
  'tianji',
  'taiyang',
  'wuqu',
  'tiantong',
  'lianzhen',
  'tianfu',
  'taiyin',
  'tanlang',
  'jumen',
  'tianxiang',
  'tianliang',
  'qisha',
  'pojun',
]
const HELPERS: readonly StarId[] = [
  'zuofu',
  'youbi',
  'wenchang',
  'wenqu',
  'tiankui',
  'tianyue_noble',
  'lucun',
  'tianma',
  'qingyang',
  'tuoluo',
  'huoxing',
  'lingxing',
  'dikong',
  'dijie',
]
const places = (chart: ZiweiChart, ids: readonly StarId[]) =>
  ids.map((id) => starAt(chart, id)).join('')
const changes = (chart: ZiweiChart) => chart.transformations.map((t) => t.star.hanja).join(' ')

describe('ziwei-lite: 26 charts with the default options', () => {
  it.each(lite.charts.map((c) => [c.row.split(' | ')[0], c.why, c.row] as const))(
    '%s (%s)',
    (_birth, _why, row) => {
      const [birth, ...want] = row.split(' | ')
      const [birthDate, birthTime, timezone, longitude, gender] = birth.split(' ')
      const chart = chartOf({
        birthDate,
        birthTime,
        timezone,
        longitude: Number(longitude),
        gender,
      })
      const { lunar, hour, yearPillar } = chart.birth
      const life = chart.palaces[0]
      const decades = known(chart.decades)
      const swap = ([...text]: string) => {
        // 辛 years: this program has 魁 寅 鉞 午 (§3). Every other cell must be equal.
        if (yearPillar.stem.hanja === '辛') [text[4], text[5]] = [text[5], text[4]]
        return text.join('')
      }
      want[3] = swap(want[3])
      expect([
        `${lunar.year}-${lunar.month}-${lunar.day}${lunar.leap ? ' leap' : ''} ${hour.hanja}`,
        `${life.stem.hanja}${life.branch.hanja} ${chart.bodyBranch.hanja} ${chart.bureau.number}`,
        places(chart, MAIN),
        places(chart, HELPERS),
        changes(chart),
        [0, 1, 11]
          .map((i) => decades[i])
          .map((d) => `${d.ages.from}-${d.ages.to} ${d.stem.hanja}${d.branch.hanja}`)
          .join(' '),
      ]).toEqual(want)
    }
  )
})

describe('全書 卷六: 30 printed charts', () => {
  /**
   * The school disputes of §5: the book has 天同 科 and 天相 忌 for 庚, 天府 科 for 壬. There the
   * engine keeps its own default, written out here.
   */
  const OWN_DEFAULT: Record<string, string> = {
    庚: '太陽 武曲 太陰 天同',
    壬: '天梁 紫微 左輔 武曲',
  }

  it.each(book.charts)('%s', (row) => {
    const [birth, want] = row.split(' | ')
    const [, year, month, day, hour, gender] = birth.split(' ')
    const [life, body, bureau, ziwei, ...changed] = want.split(' ')
    const chart = castFrom({
      yearStem: S.indexOf(year[0]),
      yearBranch: B.indexOf(year[1]),
      month: Number(month),
      day: Number(day),
      hour: B.indexOf(hour),
      gender: gender === 'male' ? 'male' : 'female',
    })
    expect([
      chart.palaces[0].branch.hanja,
      chart.bodyBranch.hanja,
      String(chart.bureau.number),
      starAt(chart, 'ziwei'),
    ]).toEqual([life, body, bureau, ziwei])
    expect(changes(chart)).toBe(OWN_DEFAULT[year[0]] ?? changed.join(' '))
  })
})
