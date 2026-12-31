/**
 * 서양 점성술의 관계 줄 — 출생 차트 표에 따로따로 있는 하우스, 행성, 각도를 지배성으로 잇는다: 어느 하우스를 맡은
 * 행성이 어디에 있고 무슨 각을 받나. 계산한 사실만 적는다. 풀이도, 좋고 나쁨도 없다.
 *
 * 각도와 오브는 출생 차트 표가 쓰는 것 그대로이고(astroFacts, 5도 안), 접근과 분리는 엔진이 두 행성의 빠르기(역행은
 * 음수)로 센 것이다. 태어난 시간이나 곳을 모르면 하우스에 기대는 것이 없고, 시간을 모르면 달의 각도 없다(chartTable 과
 * 같다). 오늘에 기대는 것은 없다.
 */
import { findNatalAspects } from '@/lib/astrology/foundation/aspects'
import { DOMICILE, SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'
import { ASPECT_ANGLES, type AspectHit } from '@/lib/astrology/foundation/types'
import { shortestAngle, ZODIAC_SIGNS } from '@/lib/astrology/foundation/utils'
import type { AstroFacts } from '@/lib/destiny/astroFacts'
import { hasHouses, type RawPerson } from '@/lib/destiny/rawTables/load'
import type { Rows } from '@/lib/destiny/rawTables/person'
import {
  aspectName,
  bodyName,
  houseName,
  houseSystemName,
  isRawAspect,
  L,
  NONE,
} from '@/lib/destiny/rawTables/words'
import { sheetLine, type SheetView } from '@/lib/destiny/sheetRows'
import { signWords, type SheetLang } from '@/lib/destiny/sheetWords'

/** 별자리의 주인이 되는 행성 — 전통의 일곱(프로펙션 표와 같은 dignities 의 표). */
const SEVEN = Object.keys(DOMICILE)
const LUMINARIES = ['Sun', 'Moon']
/** 출생 차트 표가 싣는 각도의 끝(astroFacts). */
const CHART_ORB = 5
/** 해와 달은 이 폭까지 따로 한 줄로 싣는다. 실험이다 — 폭은 학파마다 다르고, CHART_ORB 로 낮추면 그 줄이 없어진다. */
const LUMINARY_ORB: number = 8
const HALF_DAY = 0.5
/** 반나절에 빠르기가 가장 많이 바뀌는 만큼(하루에 몇 도, 1920~2027년을 재어 올린 값) — 머무름 가까이에서 쓴다. */
const SPEED_CHANGE: Record<string, number> = { Moon: 0.15, Mercury: 0.1, Venus: 0.025 }
const SLOW_CHANGE = 0.01

type Sky = AstroFacts & { view: SheetView; housed: boolean }
interface Link {
  ends: readonly [string, string]
  type: string
  orb: number
}
/** closing · opening — 태어난 순간 오브가 줄던 각, 늘던 각. unsure 는 태어난 순간을 알아야 정해지는 것. */
type Direction = 'closing' | 'opening' | 'unsure'
type DirectionOf = (x: Link) => Direction | null

const keyOf = (a: string, b: string) => [a, b].sort().join('|')
const has = ({ ends }: Link, body: string) => ends.includes(body)
/** 시간을 모르면 달의 각은 세지 않는다. */
const isKnown = ({ view }: Sky, x: Link) =>
  isRawAspect(x.type) && !(view.person.birthTimeUnknown && has(x, 'Moon'))
const byOrb = (a: Link, b: Link) => a.orb - b.orb

/** 엔진이 센 각 전부(5도보다 넓은 것도) — 상승점과 중천점은 멈춘 점으로 함께 넣는다. */
const engineHits = ({ _chart: chart, housed }: Sky): AspectHit[] =>
  findNatalAspects({
    ...chart,
    planets: [...chart.planets, ...(housed ? [chart.ascendant, chart.mc] : [])],
  })

/** 출생 차트 표에 있는 각. */
const chartLinks = (sky: Sky): Link[] =>
  [...sky.aspects.strong, ...sky.aspects.mid]
    .map(({ from, to, type, orb }): Link => ({ ends: [from, to], type, orb }))
    .filter((x) => isKnown(sky, x))
    .sort(byOrb)

/** 해와 달의 각 가운데 출생 차트 표가 끊은 것 — 엔진의 오브는 소수 둘째 자리라 경도에서 다시 잰다. */
const wideLinks = (sky: Sky, hits: readonly AspectHit[]): Link[] =>
  hits
    .map(({ from, to, type }): Link => {
      const orb = Math.abs(shortestAngle(from.longitude, to.longitude) - ASPECT_ANGLES[type])
      return { ends: [from.name, to.name], type, orb }
    })
    .filter((x) => isKnown(sky, x) && LUMINARIES.some((body) => has(x, body)))
    .filter(({ orb }) => orb >= CHART_ORB && orb <= LUMINARY_ORB)
    .sort(byOrb)

/**
 * 행성끼리만 — 상승점과 중천점은 4분에 1도쯤 움직여 태어난 분에 달리고, 북교점은 행성이 아니다. 태어난 순간을 모르면
 * 앞뒤 반나절 안에 정확해지는 각도 어느 쪽인지 모른다.
 */
function directions(sky: Sky, hits: readonly AspectHit[]): DirectionOf {
  const speeds = new Map(
    sky._chart.planets.filter((p) => p.name !== 'True Node').map((p) => [p.name, p.speed])
  )
  const closing = new Map(hits.map((h) => [keyOf(h.from.name, h.to.name), h.applying]))
  const { birthTimeUnknown, birthCityUnknown } = sky.view.person
  return ({ ends: [a, b], orb }) => {
    const [one, two, applying] = [speeds.get(a), speeds.get(b), closing.get(keyOf(a, b))]
    if (one === undefined || two === undefined || applying === undefined) return null
    if (birthTimeUnknown || birthCityUnknown) {
      const perDay = Math.abs(one - two)
      const change = (SPEED_CHANGE[a] ?? SLOW_CHANGE) + (SPEED_CHANGE[b] ?? SLOW_CHANGE)
      if (perDay <= change || orb <= (perDay + change) * HALF_DAY) return 'unsure'
    }
    return applying ? 'closing' : 'opening'
  }
}

/** '사각 2.1 접근' — 각의 이름은 출생 차트 표의 것에서 도수를 뺀 것. */
function linkText(x: Link, directionOf: DirectionOf, lang: SheetLang): string {
  const direction = directionOf(x)
  const word =
    direction === 'closing'
      ? L(lang, ' applying', ' 접근')
      : direction === 'opening'
        ? L(lang, ' separating', ' 분리')
        : ''
  return `${aspectName(x.type, lang).replace(/\(.*\)$/, '')} ${x.orb.toFixed(1)}${word}`
}
const pairName = ({ ends }: Link, lang: SheetLang) => ends.map((b) => bodyName(b, lang)).join('-')
const listOr = (items: readonly string[], lang: SheetLang) =>
  items.join(', ') || L(lang, 'none', '없음')

const housesName = (houses: readonly number[], lang: SheetLang) =>
  !houses.length
    ? L(lang, 'rules no house', '맡은 하우스 없음')
    : houses.length === 1
      ? houseName(houses[0], lang)
      : L(lang, `houses ${houses.join(', ')}`, `${houses.join(', ')}하우스`)

/** 지배성마다 — 맡은 하우스의 차례로. 하우스를 맡지 않은 행성은 끝에. */
function rulerRows(sky: Sky, directionOf: DirectionOf, lang: SheetLang): string[] {
  const { houses, planets } = sky._chart
  const links = chartLinks(sky)
  const ruled = (body: string) =>
    houses.filter((h) => SIGN_RULERS_BY_SIGN[h.sign] === body).map((h) => h.index)
  const first = (body: string) => ruled(body)[0] ?? houses.length + 1
  return [...SEVEN]
    .sort((a, b) => first(a) - first(b))
    .flatMap((body) =>
      sheetLine('ruler', () => {
        const at = planets.find((p) => p.name === body)!
        const angles = links
          .filter((x) => has(x, body))
          .map((x) => {
            const other = x.ends[0] === body ? x.ends[1] : x.ends[0]
            return `${bodyName(other, lang)} ${linkText(x, directionOf, lang)}`
          })
        return [
          housesName(ruled(body), lang),
          `${bodyName(body, lang)}: ${signWords(at.sign, lang)}, ${houseName(at.house, lang)}`,
          angles.join(', ') || NONE,
        ].join(' | ')
      })
    )
}

/** 하우스가 없으면 이을 것이 없다 — 출생 차트 표의 각이 접근인지 분리인지만. 일곱 행성이 낀 각만(천왕성·해왕성·명왕성끼리는 세대의 것이다). */
function directionRows(sky: Sky, directionOf: DirectionOf, lang: SheetLang): string[] {
  const links = chartLinks(sky).filter((x) => SEVEN.some((body) => has(x, body)))
  const pairs = (direction: Direction) =>
    links.filter((x) => directionOf(x) === direction).map((x) => pairName(x, lang))
  const unsure = pairs('unsure')
  return [
    `${L(lang, 'Applying', '접근')}: ${listOr(pairs('closing'), lang)}`,
    `${L(lang, 'Separating', '분리')}: ${listOr(pairs('opening'), lang)}`,
    ...(unsure.length
      ? [
          `${L(lang, 'May depend on the time of birth', '태어난 때에 따라 달라질 수 있는 것')}: ${unsure.join(', ')}`,
        ]
      : []),
  ]
}

const wideName = ({ person }: SheetView, lang: SheetLang) => {
  const span = `${CHART_ORB}${L(lang, '-', '~')}${LUMINARY_ORB}`
  return person.birthTimeUnknown
    ? L(lang, `Wide aspects of the Sun (orb ${span} degrees)`, `태양의 넓은 각(오브 ${span}도)`)
    : L(
        lang,
        `Wide aspects of the Sun and Moon (orb ${span} degrees)`,
        `태양과 달의 넓은 각(오브 ${span}도)`
      )
}
const wideRow = (
  sky: Sky,
  hits: readonly AspectHit[],
  directionOf: DirectionOf,
  lang: SheetLang
): string =>
  `${wideName(sky.view, lang)}: ${listOr(
    wideLinks(sky, hits).map((x) => `${pairName(x, lang)} ${linkText(x, directionOf, lang)}`),
    lang
  )}`

/** 서로 상대가 다스리는 별자리에 있는 두 행성. 시간을 모르고 그날 별자리를 넘으면 두 별자리를 다 본다. */
function receptionRow({ natal }: Sky, lang: SheetLang): string {
  const hosts = (body: string): string[] => {
    const turn = natal.signChanges?.[body]
    const own = natal.planets.find((p) => p.name === body)!.sign
    return (turn ? [turn.from, turn.to] : [own]).map((sign) => SIGN_RULERS_BY_SIGN[sign])
  }
  const pairs = SEVEN.flatMap((a, i) =>
    SEVEN.slice(i + 1).flatMap((b) => {
      const [ofA, ofB] = [hosts(a), hosts(b)]
      if (!ofA.includes(b) || !ofB.includes(a)) return []
      const partly = ofA.length > 1 || ofB.length > 1
      return `${pairName({ ends: [a, b], type: '', orb: 0 }, lang)}${partly ? L(lang, ' (for part of that day)', '(그날의 일부 시간만)') : ''}`
    })
  )
  return `${L(lang, 'Mutual reception (each in a sign the other rules)', '뮤추얼 리셉션(서로 상대가 다스리는 별자리에 있음)')}: ${listOr(pairs, lang)}`
}

/** 프로펙션의 하우스는 별자리마다 하나다 — 같은 번호라도 별자리가 출생 차트와 다를 수 있다. */
function basisRow({ _chart: chart, _natalRaw: raw }: Sky, lang: SheetLang): string {
  const system = (raw.meta as { houseSystem?: string } | undefined)?.houseSystem ?? 'Placidus'
  const rising = ZODIAC_SIGNS.indexOf(chart.ascendant.sign)
  const differ = chart.houses
    .filter((h) => h.sign !== ZODIAC_SIGNS[(rising + h.index - 1) % 12])
    .map((h) => h.index)
  const name = houseSystemName(system, lang)
  return L(
    lang,
    `Houses: ${name} in the birth chart and here; whole sign in the profection table (house 1 = the whole rising sign). Houses whose sign differs between the two: ${listOr(differ.map(String), lang)}`,
    `하우스 기준: 출생 차트와 이 표는 ${name}, 프로펙션은 홀사인(상승점의 별자리 전체가 1하우스). 둘의 별자리가 다른 하우스: ${listOr(differ.map(String), lang)}`
  )
}

function headOf({ view, housed }: Sky, lang: SheetLang): string {
  const title = L(
    lang,
    '[CHART LINKS, calculated from the birth chart]',
    '[점성 관계, 출생 차트에서 계산]'
  )
  if (housed) {
    return `${title} ${L(
      lang,
      `houses ruled | ruler (traditional ruler of the sign on the cusp): sign, house | aspects within ${CHART_ORB} degrees with orb; applying = orb closing at birth, separating = opening (between planets only)`,
      `맡은 하우스 | 지배성(하우스가 시작하는 별자리의 전통 주인): 별자리, 하우스 | ${CHART_ORB}도 안의 각도와 오브, 접근 = 태어난 때 오브가 줄던 각, 분리 = 늘던 각(행성끼리만)`
    )}`
  }
  const why = view.person.birthTimeUnknown
    ? L(
        lang,
        'birth time unknown, so no house rulers and no aspects of the Moon',
        '태어난 시간을 몰라 하우스 지배성과 달의 각은 없음'
      )
    : L(lang, 'birth place unknown, so no house rulers', '태어난 곳을 몰라 하우스 지배성은 없음')
  return `${title} ${why}. ${L(
    lang,
    'Aspects of the birth chart between planets: applying = orb closing at birth, separating = opening',
    '출생 차트에 있는 행성끼리의 각도: 접근 = 태어난 때 오브가 줄던 각, 분리 = 늘던 각'
  )}`
}

function chartLinksTable({ view }: RawPerson, lang: SheetLang): string[] {
  if (!view.sky) return []
  const sky: Sky = { ...view.sky, view, housed: hasHouses(view) }
  const hits = engineHits(sky)
  const directionOf = directions(sky, hits)
  return [
    headOf(sky, lang),
    ...(sky.housed
      ? rulerRows(sky, directionOf, lang)
      : sheetLine('directions', () => directionRows(sky, directionOf, lang))),
    ...(LUMINARY_ORB > CHART_ORB
      ? sheetLine('wide', () => wideRow(sky, hits, directionOf, lang))
      : []),
    ...sheetLine('reception', () => receptionRow(sky, lang)),
    ...(sky.housed ? [basisRow(sky, lang)] : []),
  ]
}

/** 출생 차트의 관계 — 점성술을 볼 때만. */
export const westernBirthRelations = (raw: RawPerson, lang: SheetLang): Rows[] =>
  raw.view.sky ? [['chart links', () => chartLinksTable(raw, lang)]] : []
