/**
 * 이 표가 그 사람, 그때의 것인가 — 줄 수는 맞는데 다른 사람의 표이거나 날짜와 간지가 어긋난 표를 알아본다(check.ts).
 *
 * 표를 만드는 계산을 다시 부르지 않는다. 태어난 날에서 손으로 셀 수 있는 것만 쓴다: 그날의 일주(밤 11시와 태양시 때문에
 * 앞뒤 하루까지), 그해의 연주(입춘 전이면 앞 해), 태양의 자리(하루에 1도). 시기의 줄이 부르는 원국의 글자('day 庚
 * clash')는 그 원국에 있어야 한다. 트랜짓, 회귀, 일식의 줄에는 태어난 자리가 적혀 있지 않아 누구의 것인지 글로는 모른다.
 */
import { formatLongitude } from '@/lib/astrology/foundation/utils'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import type { TableNeed } from '@/lib/destiny/rawTables/manifest'
import { bodyName, pillarName } from '@/lib/destiny/rawTables/words'
import { SHEET_PILLARS, signWords, type SheetPillar } from '@/lib/destiny/sheetWords'
import { BRANCHES, STEMS } from '@/lib/saju/constants'

const stems = STEMS.map((s) => s.name)
const branches = BRANCHES.map((b) => b.name)
const LETTERS = [...stems, ...branches].join('')
const PAIR = new RegExp(`[${stems.join('')}][${branches.join('')}]`)
const cellsOf = (row: string) => row.split(' | ')

// ─── 육십갑자 ──────────────────────────────────────────────────────────────────────────

/** 육십갑자의 몇 번째인가 — 글에 간지가 없으면 NaN. */
export const pairNo = (text = ''): number => {
  const pair = PAIR.exec(text)?.[0]
  if (!pair) return NaN
  return (6 * stems.indexOf(pair[0]) - 5 * branches.indexOf(pair[1]) + 60) % 60
}
const pairOf = (no: number) => {
  const n = ((no % 60) + 60) % 60
  return stems[n % 10] + branches[n % 12]
}
/** 1970년 1월 1일은 辛巳. */
const dayPair = (ymd: string) =>
  pairOf(Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000) + 17)
const yearPair = (y: number) => pairOf(y - 4)
/** 절기로 시작하는 달 — 첫날은 늘 그 달력 달의 3일에서 9일 사이다. 寅월의 천간은 해의 천간이 정한다. */
const monthPair = (from: string) => {
  const [y, m] = from.split('-').map(Number)
  return pairOf(12 * (y - 4) + m)
}
/** 자미두수의 궁은 달과 같은 차례로 간지를 얻는다 — 寅궁이 정월이고 子와 丑은 그 뒤를 잇는다. */
const palacePair = (year: number, branch: string) =>
  pairOf(12 * (year - 4) + 2 + ((branches.indexOf(branch) + 10) % 12))
/** 줄의 날짜와 간지가 맞나 — '2027 age 39', '2027-02-04~2027-03-05', '2027-02-11(목)'. */
const PAIR_OF_TIME: Partial<Record<TableNeed['table'], (time: string) => string>> = {
  years: (t) => yearPair(Number(t.slice(0, 4))),
  months: (t) => monthPair(t.slice(0, 10)),
  days: (t) => dayPair(t.slice(0, 10)),
}

// ─── 원국의 글자 ────────────────────────────────────────────────────────────────────────

const PLACE = new Map<string, SheetPillar>(
  SHEET_PILLARS.flatMap((k) => (['en', 'ko'] as const).map((l) => [pillarName(k, l), k] as const))
)
const where = `(?:${[...PLACE.keys()].join('|')})`
/** 'year·day 庚 clash', '월 辰 반합', 'day 戊寅 Indirect Resource'. */
const CALLED = new RegExp(`(?<![가-힣\\w])(${where}(?:·${where})*) ([${LETTERS}]{1,2})`, 'g')
const PILLAR_ROW = new RegExp(`^(${where})주?: ([${LETTERS}]{2})`)

/** 기둥마다 있을 수 있는 간지 — 원국이 있으면 그것, 없으면 태어난 날에서 센 것(시주와 월주는 모른다). */
type Pillars = Partial<Record<SheetPillar, string[]>>
const pillarsBorn = (born: string): Pillars => {
  const year = Number(born.slice(0, 4))
  return {
    year: [yearPair(year), yearPair(year - 1)],
    day: [-1, 0, 1].map((d) => dayPair(addDaysYmd(born, d))),
  }
}
const pillarsIn = (natal: readonly string[]): Pillars =>
  Object.fromEntries(
    natal.flatMap((row) => {
      const hit = PILLAR_ROW.exec(row)
      return hit ? [[PLACE.get(hit[1]), [hit[2]]]] : []
    })
  )
/** 줄이 부르는 글자가 모두 그 기둥에 있나. */
const callsOnly = (row: string, pillars: Pillars): boolean =>
  [...row.matchAll(CALLED)].every(([, places, letters]) =>
    places.split('·').every((place) => {
      const own = pillars[PLACE.get(place)!]
      return !own || own.some((pair) => pair.includes(letters))
    })
  )

// ─── 태양의 자리 ────────────────────────────────────────────────────────────────────────

/** 그날 정오(UTC)의 태양 — 천문력의 간단한 식, 0.03도까지 맞는다. */
function sunOn(ymd: string): number {
  const days = Date.parse(`${ymd}T12:00:00Z`) / 86_400_000 - 10_957.5
  const g = ((357.528 + 0.9856003 * days) * Math.PI) / 180
  return 280.46 + 0.9856474 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)
}
/** 태어난 시각과 시간대로 하루까지 어긋난다. */
const SUN_SLACK = 1.5
const isNear = (a: number, b: number, slack: number) =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180) <= slack

const SIGN_NO = new Map<string, number>(
  Array.from({ length: 12 }, (_, i) => formatLongitude(i * 30 + 1).sign).flatMap((sign, i) =>
    (['en', 'ko'] as const).map((l) => [signWords(sign, l), i] as const)
  )
)
const SIGN = `(${[...SIGN_NO.keys()].join('|')})`
const AT = new RegExp(`${SIGN} (\\d+)°(\\d+)′`)
const placeIn = (text = ''): number => {
  const hit = AT.exec(text)
  return hit ? 30 * SIGN_NO.get(hit[1])! + Number(hit[2]) + Number(hit[3]) / 60 : NaN
}
const suns = (['en', 'ko'] as const).map((l) => bodyName('Sun', l)).join('|')
const risings = (['en', 'ko'] as const).map((l) => bodyName('Ascendant', l)).join('|')
const SUN_ROW = new RegExp(`^(?:${suns}): `)
const SUN_SIGN = new RegExp(`(?:${suns}) ${SIGN}`)
const RISING_ROW = new RegExp(`^(?:${risings}): `)

/** 해마다의 하우스는 상승점의 별자리에서 하나씩 나아간다. */
function isHouseOf(row: string, chart: readonly string[] | undefined): boolean {
  const rising = placeIn(chart?.find((r) => RISING_ROW.test(r)))
  const [, house = '', sign = ''] = row.split(' | ')
  if (Number.isNaN(rising)) return true
  return SIGN_NO.get(sign) === (Math.floor(rising / 30) + Number(/\d+/.exec(house)?.[0]) - 1) % 12
}

// ─── 표마다 ───────────────────────────────────────────────────────────────────────────

/** 같은 글에 있는 그 사람의 원국과 출생 차트 — 덧붙는 표에는 없다. */
export interface Birth {
  natal?: readonly string[]
  chart?: readonly string[]
}

/** 다른 사람의 표이거나 날짜와 간지가 어긋난 표인가 — 글로 알 수 없으면 아니다. */
export function isStrange(
  { table, born }: TableNeed,
  [, ...rows]: readonly string[],
  { natal, chart }: Birth
): boolean {
  if (!born) return false
  const cells = rows.map(cellsOf)
  const pillars = natal ? pillarsIn(natal) : pillarsBorn(born)
  const sunAt = (days: number) => sunOn(addDaysYmd(born, days))
  switch (table) {
    case 'natal': {
      const [own, could] = [pillarsIn(rows), pillarsBorn(born)]
      return (['year', 'day'] as const).some((k) => !!own[k] && !could[k]!.includes(own[k][0]))
    }
    case 'cycles':
      return !rows.every((r) => callsOnly(r, pillars))
    case 'years':
    case 'months':
    case 'days': {
      const right = PAIR_OF_TIME[table]!
      return cells.some(
        ([time, pair = ''], i) =>
          (PAIR.test(pair) && !pair.startsWith(right(time))) || !callsOnly(rows[i], pillars)
      )
    }
    case 'chart': {
      const sun = placeIn(rows.find((r) => SUN_ROW.test(r)))
      return !Number.isNaN(sun) && !isNear(sun, sunAt(0), SUN_SLACK)
    }
    case 'progressions':
    case 'progressions now':
      return cells.some(([age, , sun]) => {
        const at = placeIn(sun)
        return !Number.isNaN(at) && !isNear(at, sunAt(parseInt(age, 10)), SUN_SLACK)
      })
    case 'yearly house':
      return !rows.every((r) => isHouseOf(r, chart))
    case 'ziwei birth': {
      // 음력 해의 천간이 열두 궁의 간지를 정한다 — 설 전에 태어났으면 앞 해다.
      const palaces = rows.flatMap((r) =>
        r.includes(' | ') ? (PAIR.exec(cellsOf(r)[0]) ?? []) : []
      )
      const year = Number(born.slice(0, 4))
      return ![year, year - 1].some((y) => palaces.every((x) => x === palacePair(y, x[1])))
    }
    case 'ziwei years':
      return cells.some(([year, , , pair = '']) => !pair.startsWith(yearPair(parseInt(year, 10))))
    case 'solar return':
      return rows.some((r) => {
        const sign = SUN_SIGN.exec(r)?.[1]
        return !!sign && !isNear(30 * SIGN_NO.get(sign)! + 15, sunAt(0), 15 + SUN_SLACK)
      })
    default:
      return false
  }
}

/** 두 사람 사이의 줄이 부르는 기둥이 그 사람의 것인가. */
export const callsPillarsOf = (row: string, natal: readonly string[] | undefined): boolean =>
  !natal || callsOnly(row, pillarsIn(natal))
