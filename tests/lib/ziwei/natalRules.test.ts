/**
 * Natal rules, one by one. Expected values are typed from docs/doctrine/ziwei.md §2-§6 as hanja
 * rows, not read from the engine's own tables.
 */
import { describe, expect, it } from 'vitest'
import type { StarId } from '@/lib/ziwei/data/stars'
import { B, castFrom, chartOf, known, mod12, S, starAt } from './support'

const BASE = { yearStem: 0, yearBranch: 0, month: 1, day: 1, hour: 0 }
const HOURS = [...B].map((_, i) => i)
const row = (text: string): string[] => text.split(' ')

describe('palaces and bureau (§2)', () => {
  it('life = 寅 + month - 1 - hour, body = 寅 + month - 1 + hour, for all 144 pairs', () => {
    for (let month = 1; month <= 12; month++) {
      for (const hour of HOURS) {
        const chart = castFrom({ ...BASE, month, hour })
        // Counted by hand on the ring: month steps forward from 寅, then hour steps back or on.
        let start = B.indexOf('寅')
        for (let i = 1; i < month; i++) start = (start + 1) % 12
        let life = start
        let body = start
        for (let i = 0; i < hour; i++) {
          life = (life + 11) % 12
          body = (body + 1) % 12
        }
        expect(chart.lifeBranch.hanja).toBe(B[life])
        expect(chart.bodyBranch.hanja).toBe(B[body])
        expect(['life', 'spouse', 'wealth', 'travel', 'career', 'fortune']).toContain(
          chart.bodyPalace.id
        )
        expect(chart.palaces.filter((p) => p.isBodyPalace).map((p) => p.id)).toEqual([
          chart.bodyPalace.id,
        ])
      }
    }
  })

  it('names the twelve palaces backward from life', () => {
    const chart = castFrom({ ...BASE, month: 3, hour: 0 })
    const names =
      '命宮 兄弟宮 夫妻宮 子女宮 財帛宮 疾厄宮 遷移宮 奴僕宮 官祿宮 田宅宮 福德宮 父母宮'
    expect(chart.palaces.map((p) => p.hanja)).toEqual(row(names))
    expect(chart.palaces.map((p) => p.branch.hanja).join('')).toBe('辰卯寅丑子亥戌酉申未午巳')
  })

  it('palace stems follow 五虎遁, and 子 丑 continue after 亥', () => {
    const tiger = { 甲: '丙', 己: '丙', 乙: '戊', 庚: '戊', 丙: '庚', 辛: '庚', 丁: '壬', 壬: '壬' }
    for (const stem of S) {
      const first = tiger[stem as keyof typeof tiger] ?? '甲'
      const chart = castFrom({ ...BASE, yearStem: S.indexOf(stem), yearBranch: S.indexOf(stem) })
      const at = new Map(chart.palaces.map((p) => [p.branch.hanja, p.stem.hanja]))
      const order = '寅卯辰巳午未申酉戌亥子丑'
      ;[...order].forEach((branch, i) => {
        expect(at.get(branch), `${stem}年 ${branch}`).toBe(S[(S.indexOf(first) + i) % 10])
      })
    }
  })

  it('bureau is the 納音 element of the life palace pillar, for all sixty pairs', () => {
    // 納音 of 甲子乙丑, 丙寅丁卯 … 壬戌癸亥.
    const nayin = '金火木土金火水土金木水土火木水金火木土金火水土金木水土火木水'
    const names: Record<string, string> = {
      水: '水二局',
      木: '木三局',
      金: '金四局',
      土: '土五局',
      火: '火六局',
    }
    const seen = new Set<string>()
    for (let stem = 0; stem < 10; stem++) {
      for (let month = 1; month <= 12; month++) {
        const chart = castFrom({ ...BASE, yearStem: stem, yearBranch: stem, month })
        const life = chart.palaces[0]
        const pair = [...Array(60).keys()].find(
          (i) => S[i % 10] === life.stem.hanja && B[i % 12] === life.branch.hanja
        )
        expect(pair).toBeDefined()
        expect(chart.bureau.hanja).toBe(names[nayin[Math.floor((pair ?? 0) / 2)]])
        expect('二三四五六'.indexOf(chart.bureau.hanja[1]) + 2).toBe(chart.bureau.number)
        seen.add(life.stem.hanja + life.branch.hanja)
      }
    }
    expect(seen.size).toBe(60)
  })

  it('life master by life branch, body master by year branch', () => {
    const lifeMasters = row('貪狼 巨門 祿存 文曲 廉貞 武曲 破軍 武曲 廉貞 文曲 祿存 巨門')
    const bodyMasters = row('火星 天相 天梁 天同 文昌 天機 火星 天相 天梁 天同 文昌 天機')
    for (const i of HOURS) {
      const chart = castFrom({ ...BASE, yearStem: i % 10, yearBranch: i, hour: i })
      expect(chart.lifeMaster.hanja).toBe(lifeMasters[B.indexOf(chart.lifeBranch.hanja)])
      expect(chart.bodyMaster.hanja).toBe(bodyMasters[i])
    }
  })
})

describe('main stars (§3)', () => {
  /** Printed grid of 紫微 by bureau, lunar days 1-30. */
  const GRID: Record<string, string> = {
    水二局: '丑寅寅卯卯辰辰巳巳午午未未申申酉酉戌戌亥亥子子丑丑寅寅卯卯辰',
    木三局: '辰丑寅巳寅卯午卯辰未辰巳申巳午酉午未戌未申亥申酉子酉戌丑戌亥',
    金四局: '亥辰丑寅子巳寅卯丑午卯辰寅未辰巳卯申巳午辰酉午未巳戌未申午亥',
    土五局: '午亥辰丑寅未子巳寅卯申丑午卯辰酉寅未辰巳戌卯申巳午亥辰酉午未',
    火六局: '酉午亥辰丑寅戌未子巳寅卯亥申丑午卯辰子酉寅未辰巳丑戌卯申巳午',
  }

  it('places 紫微 as in the printed grid for every bureau and lunar day', () => {
    const seen = new Set<string>()
    for (let stem = 0; stem < 10; stem += 2) {
      for (let month = 1; month <= 12; month++) {
        for (let day = 1; day <= 30; day++) {
          const chart = castFrom({ ...BASE, yearStem: stem, month, day })
          expect(starAt(chart, 'ziwei')).toBe(GRID[chart.bureau.hanja][day - 1])
          seen.add(`${chart.bureau.hanja}${day}`)
        }
      }
    }
    expect(seen.size).toBe(150)
  })

  it('counts the other thirteen from 紫微 and 天府', () => {
    const back: [StarId, number][] = [
      ['tianji', 1],
      ['taiyang', 3],
      ['wuqu', 4],
      ['tiantong', 5],
      ['lianzhen', 8],
    ]
    const on: [StarId, number][] = [
      ['taiyin', 1],
      ['tanlang', 2],
      ['jumen', 3],
      ['tianxiang', 4],
      ['tianliang', 5],
      ['qisha', 6],
      ['pojun', 10],
    ]
    // 天府 mirrors 紫微 across the 寅-申 line.
    const mirror = '辰卯寅丑子亥戌酉申未午巳'
    for (let day = 1; day <= 30; day++) {
      const chart = castFrom({ ...BASE, day })
      const ziwei = B.indexOf(starAt(chart, 'ziwei') ?? '')
      const tianfu = B.indexOf(starAt(chart, 'tianfu') ?? '')
      expect(B[tianfu]).toBe(mirror[ziwei])
      for (const [id, n] of back) expect(starAt(chart, id), id).toBe(B[mod12(ziwei - n)])
      for (const [id, n] of on) expect(starAt(chart, id), id).toBe(B[mod12(tianfu + n)])
    }
  })
})

describe('helper, difficult and small stars (§3)', () => {
  const byStem = (id: StarId, expected: string) =>
    it(`${id} by year stem`, () => {
      const got = [...S].map((_, i) =>
        starAt(castFrom({ ...BASE, yearStem: i, yearBranch: i }), id)
      )
      expect(got.join('')).toBe(expected)
    })
  const byYearBranch = (id: StarId, expected: string) =>
    it(`${id} by year branch`, () => {
      const got = HOURS.map((i) =>
        starAt(castFrom({ ...BASE, yearStem: i % 2, yearBranch: i }), id)
      )
      expect(got.join('')).toBe(expected)
    })
  const byMonth = (id: StarId, expected: string) =>
    it(`${id} by lunar month`, () => {
      expect(HOURS.map((i) => starAt(castFrom({ ...BASE, month: i + 1 }), id)).join('')).toBe(
        expected
      )
    })
  const byHour = (id: StarId, expected: string, yearBranch = 0) =>
    it(`${id} by hour, ${B[yearBranch]} year`, () => {
      const got = HOURS.map((hour) =>
        starAt(castFrom({ ...BASE, yearStem: yearBranch % 2, yearBranch, hour }), id)
      )
      expect(got.join('')).toBe(expected)
    })

  byStem('lucun', '寅卯巳午巳午申酉亥子')
  byStem('qingyang', '卯辰午未午未酉戌子丑')
  byStem('tuoluo', '丑寅辰巳辰巳未申戌亥')
  byStem('tiankui', '丑子亥亥丑子丑午卯卯')
  byStem('tianyue_noble', '未申酉酉未申未寅巳巳')
  byStem('tianguan', '未辰巳寅卯酉亥酉戌午')
  byStem('tianfu_luck', '酉申子亥卯寅午巳午巳')
  byStem('tianchu', '巳午子巳午申寅午酉亥')
  // 甲己 申酉, 乙庚 午未, 丙辛 辰巳, 丁壬 寅卯, 戊癸 子丑. Main cell = the stem's own yin or yang.
  byStem('jiekong', '申未辰卯子酉午巳寅丑')
  byStem('jiekong_aux', '酉午巳寅丑申未辰卯子')

  byYearBranch('tianma', '寅亥申巳寅亥申巳寅亥申巳')
  byYearBranch('hongluan', '卯寅丑子亥戌酉申未午巳辰')
  byYearBranch('tianxi', '酉申未午巳辰卯寅丑子亥戌')
  byYearBranch('tianku', '午巳辰卯寅丑子亥戌酉申未')
  byYearBranch('tianxu', '午未申酉戌亥子丑寅卯辰巳')
  byYearBranch('longchi', '辰巳午未申酉戌亥子丑寅卯')
  byYearBranch('fengge', '戌酉申未午巳辰卯寅丑子亥')
  byYearBranch('nianjie', '戌酉申未午巳辰卯寅丑子亥')
  byYearBranch('guchen', '寅寅巳巳巳申申申亥亥亥寅')
  byYearBranch('guasu', '戌戌丑丑丑辰辰辰未未未戌')
  byYearBranch('huagai', '辰丑戌未辰丑戌未辰丑戌未')
  byYearBranch('xianchi', '酉午卯子酉午卯子酉午卯子')
  byYearBranch('jiesha', '巳寅亥申巳寅亥申巳寅亥申')
  byYearBranch('posui', '巳丑酉巳丑酉巳丑酉巳丑酉')
  byYearBranch('feilian', '申酉戌巳午未寅卯辰亥子丑')
  byYearBranch('dahao', '未午酉申亥戌丑子卯寅巳辰')
  byYearBranch('tiande', '酉戌亥子丑寅卯辰巳午未申')
  byYearBranch('yuede', '巳午未申酉戌亥子丑寅卯辰')
  byYearBranch('tiankong', '丑寅卯辰巳午未申酉戌亥子')

  byMonth('zuofu', '辰巳午未申酉戌亥子丑寅卯')
  byMonth('youbi', '戌酉申未午巳辰卯寅丑子亥')
  byMonth('tianxing', '酉戌亥子丑寅卯辰巳午未申')
  byMonth('tianyao', '丑寅卯辰巳午未申酉戌亥子')
  byMonth('jieshen_month', '申申戌戌子子寅寅辰辰午午')
  byMonth('tianwu', '巳申寅亥巳申寅亥巳申寅亥')
  byMonth('tianyue_ill', '戌巳辰寅未卯亥未寅午戌寅')
  byMonth('yinsha', '寅子戌申午辰寅子戌申午辰')

  byHour('wenchang', '戌酉申未午巳辰卯寅丑子亥')
  byHour('wenqu', '辰巳午未申酉戌亥子丑寅卯')
  byHour('dikong', '亥戌酉申未午巳辰卯寅丑子')
  byHour('dijie', '亥子丑寅卯辰巳午未申酉戌')
  byHour('taifu', '午未申酉戌亥子丑寅卯辰巳')
  byHour('fenggao', '寅卯辰巳午未申酉戌亥子丑')
  // 火星 starts 寅 子 group, 卯 丑 group, 丑 寅 group, 酉 卯 group; 鈴星 starts 戌, and 卯 in the 寅 group.
  byHour('huoxing', '寅卯辰巳午未申酉戌亥子丑', 0)
  byHour('huoxing', '卯辰巳午未申酉戌亥子丑寅', 1)
  byHour('huoxing', '丑寅卯辰巳午未申酉戌亥子', 2)
  byHour('huoxing', '酉戌亥子丑寅卯辰巳午未申', 3)
  byHour('lingxing', '戌亥子丑寅卯辰巳午未申酉', 0)
  byHour('lingxing', '戌亥子丑寅卯辰巳午未申酉', 1)
  byHour('lingxing', '卯辰巳午未申酉戌亥子丑寅', 2)
  byHour('lingxing', '戌亥子丑寅卯辰巳午未申酉', 3)

  it('旬空 covers the two branches left out of the year’s ten', () => {
    for (let i = 0; i < 60; i++) {
      const chart = castFrom({ ...BASE, yearStem: i % 10, yearBranch: i % 12 })
      const ten = Math.floor(i / 10) * 10
      const used = [...Array(10).keys()].map((k) => B[(ten + k) % 12])
      const left = [...B].filter((b) => !used.includes(b))
      const pair = [starAt(chart, 'xunkong') ?? '', starAt(chart, 'xunkong_aux') ?? '']
      expect([...pair].sort()).toEqual([...left].sort())
      // The main cell shares the year's yin or yang.
      expect(B.indexOf(pair[0]) % 2).toBe(i % 2)
    }
  })

  it('day stars count from 左輔 右弼 文昌 文曲; 天才 天壽 count from life and body', () => {
    for (const [day, month, hour, yearBranch] of [
      [1, 1, 0, 0],
      [17, 5, 5, 6],
      [30, 12, 11, 10],
    ]) {
      const chart = castFrom({ yearStem: 0, yearBranch, month, day, hour })
      const at = (id: StarId): number => B.indexOf(starAt(chart, id) ?? '')
      expect(at('santai')).toBe(mod12(at('zuofu') + day - 1))
      expect(at('bazuo')).toBe(mod12(at('youbi') - (day - 1)))
      expect(at('enguang')).toBe(mod12(at('wenchang') + day - 2))
      expect(at('tiangui')).toBe(mod12(at('wenqu') + day - 2))
      expect(at('tiancai')).toBe(mod12(B.indexOf(chart.lifeBranch.hanja) + yearBranch))
      expect(at('tianshou')).toBe(mod12(B.indexOf(chart.bodyBranch.hanja) + yearBranch))
    }
  })

  it('天傷 sits in Friends and 天使 in Health', () => {
    const chart = castFrom({ ...BASE, hour: 4 })
    const palaceOf = (id: StarId) => chart.palaces.find((p) => p.stars.some((s) => s.id === id))?.id
    expect(palaceOf('tianshang')).toBe('friends')
    expect(palaceOf('tianshi')).toBe('health')
  })
})

describe('rings of twelve (§3)', () => {
  const ringRow = (items: readonly { hanja: string; branch: { hanja: string } }[]): string =>
    items.map((i) => i.branch.hanja).join('')

  it('長生 starts by bureau; 長生 and 博士 turn with yang-year men and yin-year women', () => {
    const start: Record<string, string> = { 水: '申', 木: '亥', 金: '巳', 土: '申', 火: '寅' }
    for (const [yearStem, gender, forward] of [
      [0, 'male', true],
      [0, 'female', false],
      [1, 'male', false],
      [1, 'female', true],
    ] as const) {
      const seen = new Set<string>()
      for (let month = 1; month <= 12; month++) {
        const chart = castFrom({ ...BASE, yearStem, yearBranch: yearStem, month, gender })
        const turn = (from: number) =>
          HOURS.map((i) => B[mod12(from + (forward ? i : -i))]).join('')
        const first = B.indexOf(start[chart.bureau.hanja[0]])
        expect(ringRow(known(chart.rings.changsheng).items)).toBe(turn(first))
        expect(ringRow(known(chart.rings.boshi).items)).toBe(
          turn(B.indexOf(starAt(chart, 'lucun') ?? ''))
        )
        expect(chart.rings.changsheng).toMatchObject({
          direction: { id: forward ? 'forward' : 'backward' },
          gender: { id: gender },
        })
        seen.add(chart.bureau.hanja)
      }
      expect(seen.size).toBeGreaterThan(3)
    }
  })

  it('歲前 starts at the year branch and 將前 at the peak of its trine, always forward', () => {
    const peak = '子酉午卯子酉午卯子酉午卯'
    for (const i of HOURS) {
      for (const gender of ['male', 'female'] as const) {
        const { rings } = castFrom({ ...BASE, yearStem: i % 2, yearBranch: i, gender })
        const from = (b: string) => HOURS.map((k) => B[(B.indexOf(b) + k) % 12]).join('')
        expect(ringRow(rings.suiqian.items)).toBe(from(B[i]))
        expect(ringRow(rings.jiangqian.items)).toBe(from(peak[i]))
      }
    }
  })

  it('lists the ring names in order', () => {
    const { rings } = castFrom(BASE)
    const names = (items: readonly { hanja: string }[]) => items.map((i) => i.hanja).join(' ')
    expect(names(known(rings.changsheng).items)).toBe(
      '長生 沐浴 冠帶 臨官 帝旺 衰 病 死 墓 絕 胎 養'
    )
    expect(names(known(rings.boshi).items)).toBe(
      '博士 力士 青龍 小耗 將軍 奏書 飛廉 喜神 病符 大耗 伏兵 官府'
    )
    expect(names(rings.suiqian.items)).toBe(
      '歲建 晦氣 喪門 貫索 官符 小耗 大耗 龍德 白虎 天德 弔客 病符'
    )
    expect(names(rings.jiangqian.items)).toBe(
      '將星 攀鞍 歲驛 息神 華蓋 劫煞 災煞 天煞 指背 咸池 月煞 亡神'
    )
  })
})

describe('brightness (§4)', () => {
  /** 全書 卷二, as printed: per branch the stars at 廟, 旺, 得, 利, 平, 不, 陷. 祿 is always 廟. */
  const PRINTED = [
    '機府月相梁破 武同貪巨殺 昌曲 - 紫廉 - 日羊火鈴',
    '紫武府月貪相殺昌曲羊陀 梁破 火鈴 廉 - 日同巨 機',
    '廉府巨相梁殺火鈴 紫日月 機武破 同 貪曲 - 昌陀',
    '日巨梁 紫機殺曲 府 武貪昌火鈴 同廉 - 月相破羊',
    '武府貪梁殺羊陀 日破 紫相昌曲 機廉 同 - 月巨火鈴',
    '同昌曲 紫日巨 府相火鈴 - 機武殺破 - 廉月貪梁陀',
    '紫機相梁破火鈴 日武府貪巨殺 - - 廉 月 同昌曲羊',
    '紫武府貪殺羊陀 梁破曲 日相 廉昌火鈴 - 同月巨 機',
    '廉巨相殺 紫同 機日武府破昌曲 月 貪 - 梁陀火鈴',
    '巨昌曲 紫機府月殺 梁火鈴 武貪 日同廉 - 相破羊',
    '武府貪梁殺羊陀火鈴 月破 紫相 機廉 同 日 巨昌曲',
    '同月 紫巨曲 府相 昌火鈴 機武殺破 - 日廉貪梁陀',
  ]
  const SHORT: Record<string, StarId> = {
    紫: 'ziwei',
    機: 'tianji',
    日: 'taiyang',
    武: 'wuqu',
    同: 'tiantong',
    廉: 'lianzhen',
    府: 'tianfu',
    月: 'taiyin',
    貪: 'tanlang',
    巨: 'jumen',
    相: 'tianxiang',
    梁: 'tianliang',
    殺: 'qisha',
    破: 'pojun',
    昌: 'wenchang',
    曲: 'wenqu',
    火: 'huoxing',
    鈴: 'lingxing',
    羊: 'qingyang',
    陀: 'tuoluo',
  }

  it('equals the printed table in all 232 cells a star can reach', () => {
    const printed = new Map<string, string>()
    PRINTED.forEach((line, branch) =>
      line.split(' ').forEach((stars, level) => {
        for (const c of stars)
          if (c !== '-') printed.set(`${SHORT[c]}${branch}`, '廟旺得利平不陷'[level])
      })
    )
    expect(printed.size).toBe(232)
    const seen = new Set<string>()
    for (let i = 0; i < 1440; i++) {
      const chart = castFrom({
        yearStem: i % 10,
        yearBranch: i % 12,
        month: (Math.floor(i / 12) % 12) + 1,
        day: (i % 30) + 1,
        hour: (i + Math.floor(i / 60)) % 12,
      })
      for (const star of chart.palaces.flatMap((p) => p.stars)) {
        const cell = `${star.id}${star.branch.index}`
        expect(star.brightness?.hanja, cell).toBe(printed.get(cell))
        if (star.brightness) seen.add(cell)
      }
    }
    expect(seen.size).toBe(232)
  })
})

describe('four transformations and flights (§5)', () => {
  const TABLE = [
    '廉貞 破軍 武曲 太陽',
    '天機 天梁 紫微 太陰',
    '天同 天機 文昌 廉貞',
    '太陰 天同 天機 巨門',
    '貪狼 太陰 右弼 天機',
    '武曲 貪狼 天梁 文曲',
    '太陽 武曲 太陰 天同',
    '巨門 太陽 文曲 文昌',
    '天梁 紫微 左輔 武曲',
    '破軍 巨門 太陰 貪狼',
  ]

  it('follows the common table for all ten year stems and marks the stars', () => {
    TABLE.forEach((expected, yearStem) => {
      const chart = castFrom({ ...BASE, yearStem, yearBranch: yearStem })
      expect(chart.transformations.map((t) => t.star.hanja).join(' ')).toBe(expected)
      expect(chart.transformations.map((t) => t.transformation.hanja)).toEqual(
        row('化祿 化權 化科 化忌')
      )
      const marked = chart.palaces.flatMap((p) => p.stars).filter((s) => s.transformation)
      expect(marked).toHaveLength(4)
      for (const t of chart.transformations) {
        const star = marked.find((s) => s.id === t.star.id)
        expect(star?.transformation?.id).toBe(t.transformation.id)
        expect(star?.palace.id).toBe(t.palace.id)
      }
      expect(chart.transformationTable.id).toBe('common')
    })
  })

  it('other schools change only the disputed stems', () => {
    const rowOf = (yearStem: number, transformations: 'zhongzhou' | 'gengTongYin') =>
      castFrom({ ...BASE, yearStem, yearBranch: yearStem }, { transformations })
        .transformations.map((t) => t.star.hanja)
        .join(' ')
    for (let stem = 0; stem < 10; stem++) {
      const zhongzhou: Record<number, string> = {
        4: '貪狼 太陰 太陽 天機',
        6: '太陽 武曲 天府 天同',
        8: '天梁 紫微 天府 武曲',
      }
      expect(rowOf(stem, 'zhongzhou')).toBe(zhongzhou[stem] ?? TABLE[stem])
      expect(rowOf(stem, 'gengTongYin')).toBe(stem === 6 ? '太陽 武曲 天同 太陰' : TABLE[stem])
    }
  })

  it('each palace stem sends four; the kind says self, opposite or other', () => {
    const chart = chartOf()
    expect(chart.flights).toHaveLength(48)
    const kinds = new Set<string>()
    for (const flight of chart.flights) {
      const from = chart.palaces.find((p) => p.id === flight.from.id)
      const to = chart.palaces.find((p) => p.id === flight.to.id)
      const four = TABLE[from?.stem.index ?? -1].split(' ')
      expect(four['祿權科忌'.indexOf(flight.transformation.hanja[1])]).toBe(flight.star.hanja)
      expect(to?.stars.map((s) => s.id)).toContain(flight.star.id)
      const distance = mod12((to?.branch.index ?? 0) - (from?.branch.index ?? 0))
      expect(flight.kind.id).toBe(distance === 0 ? 'self' : distance === 6 ? 'opposite' : 'other')
      kinds.add(flight.kind.id)
    }
    expect(kinds.size).toBe(3)
  })
})

describe('relations and an empty palace (§8)', () => {
  it('names the opposite, trine and neighbour palaces', () => {
    const [life] = castFrom(BASE).palaces
    expect(life).toMatchObject({
      opposite: 'travel',
      trines: ['career', 'wealth'],
      neighbours: ['parents', 'siblings'],
    })
  })

  it('a palace without a main star borrows from the opposite palace and says so', () => {
    let empty = 0
    for (let day = 1; day <= 30; day++) {
      const chart = castFrom({ ...BASE, day })
      for (const palace of chart.palaces) {
        const own = palace.stars.filter((s) => s.group === 'major')
        if (own.length) {
          expect(palace.borrowed).toBeNull()
          continue
        }
        empty++
        const across = chart.palaces.find((p) => p.id === palace.opposite)
        expect(palace.borrowed?.from.id).toBe(palace.opposite)
        const lent = across?.stars.filter((s) => s.group === 'major')
        expect(palace.borrowed?.stars).toEqual(lent)
        // Still the star's own palace and brightness.
        for (const star of palace.borrowed?.stars ?? []) {
          expect(star.palace.id).toBe(palace.opposite)
        }
      }
    }
    expect(empty).toBeGreaterThan(20)
  })
})

describe('ten-year periods and childhood palaces (§6)', () => {
  it('start on the life palace at the bureau number and turn with year stem and gender', () => {
    for (const [yearStem, gender, step] of [
      [0, 'male', 1],
      [0, 'female', -1],
      [1, 'male', -1],
      [1, 'female', 1],
    ] as const) {
      for (let month = 1; month <= 12; month++) {
        const chart = castFrom({ ...BASE, yearStem, yearBranch: yearStem, month, gender })
        const decades = known(chart.decades)
        const life = chart.lifeBranch.index
        expect(decades.map((d) => d.branch.index)).toEqual(HOURS.map((i) => mod12(life + step * i)))
        expect(decades.map((d) => d.ages.from)).toEqual(
          HOURS.map((i) => chart.bureau.number + 10 * i)
        )
        for (const d of decades) {
          expect(d.ages.to - d.ages.from).toBe(9)
          expect(d.lunarYears.from).toBe(1984 + d.ages.from - 1)
          const palace = chart.palaces.find((p) => p.branch.index === d.branch.index)
          expect(d.stem.id).toBe(palace?.stem.id)
          expect(d.palace.id).toBe(palace?.id)
        }
      }
    }
  })

  it('ages below the bureau number have a childhood palace, in the fixed order', () => {
    const order = ['life', 'wealth', 'health', 'spouse', 'fortune']
    const lengths = new Set<number>()
    for (let month = 1; month <= 12; month++) {
      const chart = castFrom({ ...BASE, month })
      expect(chart.childhood.map((c) => c.palace.id)).toEqual(
        order.slice(0, chart.bureau.number - 1)
      )
      expect(chart.childhood.map((c) => c.age)).toEqual(chart.childhood.map((_, i) => i + 1))
      expect(chart.childhood[0].lunarYear).toBe(1984)
      lengths.add(chart.childhood.length)
    }
    expect(lengths.size).toBeGreaterThan(3)
  })
})

describe('worked example of the doctrine (§11)', () => {
  it('1990-06-15 10:30 Seoul, male', () => {
    const chart = chartOf()
    expect(chart.birth.lunar).toMatchObject({ year: 1990, month: 5, day: 23, leap: false })
    expect(chart.birth.hour.hanja).toBe('巳')
    expect(chart.birth.yearPillar.hanja).toBe('庚午')
    const life = chart.palaces[0]
    expect(life.stem.hanja + life.branch.hanja).toBe('己丑')
    expect(chart.bodyBranch.hanja).toBe('亥')
    expect(chart.bureau.hanja).toBe('火六局')
    expect(starAt(chart, 'ziwei')).toBe('辰')
    expect(starAt(chart, 'tianfu')).toBe('子')
    expect(life.stars.slice(0, 3).map((s) => s.hanja + (s.brightness?.hanja ?? ''))).toEqual([
      '太陽不',
      '太陰廟',
      '天魁',
    ])
    expect(known(chart.decades)[0]).toMatchObject({ ages: { from: 6, to: 15 } })
    expect(
      known(chart.decades)
        .slice(0, 2)
        .map((d) => d.branch.hanja)
    ).toEqual(['丑', '寅'])
    expect(chart.lifeMaster.hanja).toBe('巨門')
    expect(chart.bodyMaster.hanja).toBe('火星')
  })
})
