/**
 * 두 사람 상담의 사실지 — 한 사람 사실지(counselorSheet)와 같은 줄, 같은 낱말로 두 사람을 나란히 적는다.
 *
 * 두 사람 사이는 사실로만 적는다: 어느 글자가 어느 글자와 만나는지, 서로에게 어떤 글자인지, 누구에게 도움이 되는
 * 것이 상대에게 몇 개 있는지, 두 차트 사이의 가까운 각도. 잘 맞는다거나 안 맞는다는 말은 없다.
 *
 * 짝으로 읽을 사이인지(love)는 여기서 정한다: 둘 다 만 18세가 넘고 mayBeACouple 인 사이. 아니면 짝 · 결혼에 관한
 * 말과 고른 때가 없다. 고른 때는 pickCoupleTimes 그대로다 — 커플 리포트와 다른 달을 권하지 않게.
 *
 * 시계는 하나 — 달과 해의 창, 고른 때, 행성의 날짜는 보는 사람의 시간대(없으면 첫 사람의 출생 tz)로 센다. 순수:
 * '지금'은 loadCoupleView 의 now 로만 들어온다. 글에는 이름이 없고 이름 자리({A} · {B})만 있다(withCoupleNames).
 */
import {
  astroNatalLines,
  backwardLine,
  dayRow,
  loadSheetView,
  meetWords,
  pairWords,
  passageWords,
  houseTimeWords,
  periodRow,
  returnsLine,
  sajuNatalLines,
  sheetLine,
  sheetMonths,
  sheetPeriods,
  sheetYears,
  sheetYoung,
  slowPlanetLines,
  themeWords,
  type SheetOptions,
  type SheetPerson,
  type SheetSource,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import {
  aspectWords,
  bodyWords,
  branchWords,
  dateWords,
  elementOfKo,
  elementWords,
  placedLetter,
  relationWords,
  roleWords,
  SHEET_PILLARS,
  spanWords,
  stemWords,
  upperFirst,
  type SheetLang,
  type SheetPillar,
} from '@/lib/destiny/sheetWords'
import {
  headLine,
  holidayLine,
  loveReason,
  missingTimeLines,
  type CounselorSheet,
} from '@/lib/destiny/counselorSheet'
import {
  addDaysYmd,
  dayInWords,
  lastAndNextCivilBirthday,
  weekdayOf,
  ymdInTz,
} from '@/lib/destiny/fullDate'
import { daysOfMonth } from '@/lib/destiny/monthDays'
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { monthWindows, yearWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import type { LoveYearSign } from '@/lib/destiny/loveYears'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import { angleDiff } from '@/lib/astrology/foundation/utils'
import { mayBeACouple } from '@/lib/compatibility/counselor/relationConfig'
import {
  pickCoupleTimes,
  pickWeddingMonths,
  scoreCoupleMonths,
  type CouplePicks,
  type CoupleYearPick,
  type PickedHalf,
  type PickedMonth,
  type WeddingMonths,
} from '@/lib/compatibility/couplePickedTimes'
import { joinCoupleYears, type CoupleYears } from '@/lib/compatibility/coupleTimeline'
import { anyUnder18 } from '@/lib/compatibility/minors'
import { TRI_HAP } from '@/lib/compatibility/sajuSynastryData'

// ─── 두 사람의 재료 ─────────────────────────────────────────────────────────────────────

export interface CoupleInput {
  a: SheetPerson
  b: SheetPerson
  /** relationConfig 의 key. 모르면 비워 둔다. */
  relation?: string | null
}

export interface CoupleView {
  a: SheetView
  b: SheetView
  /** 짝으로 읽는 두 어른인가. */
  love: boolean
  /** 결혼할 때를 적을 사이인가 — 부부, 헤어진 사이, 아직 사귀지 않는 사이는 아니다. */
  wedding: boolean
  today: string
  /** 달과 해, 고른 때, 행성의 날짜를 세는 시간대. */
  timeZone: string
  /** 두 사람 다 계산된 쪽 — 한 사람만 계산되면 그쪽은 싣지 않는다. */
  saju: boolean
  sky: boolean
  years: CoupleYears | null
  unavailable: SheetSource[]
  /** 한 사람이라도 10년과 고른 때의 표가 없다. */
  partial?: boolean
}

type CoupleOptions = Omit<SheetOptions, 'love'> & {
  /** 이미 짝이 아니라고 아는 호출자만 false 로 끈다. 켜는 값은 없다. */
  love?: boolean
}

const NOT_FOR_A_WEDDING = new Set(['spouse', 'ex', 'crush'])
const zoneOf = (input: CoupleInput, opts: Pick<CoupleOptions, 'viewerTimeZone'>) =>
  opts.viewerTimeZone ?? input.a.timeZone

/** 짝으로 읽어도 되는가 — 라우트의 검사와 같고, 태어난 곳의 날짜로도 한 번 더 본다. */
function readsAsCouple(input: CoupleInput, opts: Omit<CoupleOptions, 'sources'>): boolean {
  const viewerTimeZone = zoneOf(input, opts)
  const { now } = opts
  return (
    opts.love !== false &&
    mayBeACouple(input.relation) &&
    !anyUnder18([input.a.birthDate, input.b.birthDate], { now, timeZone: viewerTimeZone }) &&
    !sheetYoung(input.a, { now, viewerTimeZone }) &&
    !sheetYoung(input.b, { now, viewerTimeZone })
  )
}

export async function loadCoupleView(input: CoupleInput, opts: CoupleOptions): Promise<CoupleView> {
  const timeZone = zoneOf(input, opts)
  const love = readsAsCouple(input, opts)
  const load = (person: SheetPerson) =>
    loadSheetView(person, { now: opts.now, viewerTimeZone: timeZone, sources: opts.sources, love })
  const [a, b] = await Promise.all([load(input.a), load(input.b)])
  return {
    a,
    b,
    love,
    wedding: love && !NOT_FOR_A_WEDDING.has(input.relation ?? ''),
    today: ymdInTz(opts.now, timeZone),
    timeZone,
    saju: !!a.saju && !!b.saju,
    sky: !!a.sky && !!b.sky,
    years:
      a.map && b.map
        ? joinCoupleYears([a.map, input.a.birthDate], [b.map, input.b.birthDate])
        : null,
    unavailable: [...new Set([...a.unavailable, ...b.unavailable])],
    ...(a.partial || b.partial ? { partial: true } : {}),
  }
}

/**
 * birth 부분의 저장 키에 드는 값 — 그 글에서 '지금'과 보는 사람에 기대는 것 전부: 싣는 해와 그 해들이 시작하는
 * 날(시간대마다 하루 다르다), 짝으로 읽는지, 만 18세 미만인 사람.
 */
export function coupleBirthStamp(input: CoupleInput, opts: Omit<CoupleOptions, 'sources'>): string {
  const viewerTimeZone = zoneOf(input, opts)
  const years = sheetYears(ymdInTz(opts.now, viewerTimeZone), viewerTimeZone)
  const young = [input.a, input.b].map((x) =>
    sheetYoung(x, { now: opts.now, viewerTimeZone }) ? 'y' : 'n'
  )
  return [...years.map((y) => y.startDate), ...young, readsAsCouple(input, opts) ? 'l' : 'n'].join(
    '.'
  )
}

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)
const block = (title: string, lines: readonly string[]) =>
  lines.length ? [[title, ...lines].filter(Boolean).join('\n')] : []

type Who = 'A' | 'B'
const NAME: Readonly<Record<Who, string>> = { A: '{A}', B: '{B}' }
const sides = (v: CoupleView): ReadonlyArray<readonly [Who, SheetView]> => [
  ['A', v.a],
  ['B', v.b],
]
/** 날짜를 보는 사람의 시간대로 세는 줄에 넘기는 한 사람. */
const inZone = (v: CoupleView, one: SheetView): SheetView => ({
  ...one,
  person: { ...one.person, timeZone: v.timeZone },
})
/** 사람마다 한 묶음 — 이름 줄 아래에. */
const underNames = (v: CoupleView, lines: (one: SheetView, who: Who) => string[]) =>
  sides(v).flatMap(([who, one]) => {
    const got = lines(one, who)
    return got.length ? [NAME[who], ...got] : []
  })

// ─── 한 시기 한 줄 ──────────────────────────────────────────────────────────────────────

type YearWindow = Pick<PeriodWindow, 'sajuYear' | 'startDate' | 'stem' | 'branch'>
type MonthWindow = Pick<PeriodWindow, 'startDate' | 'endDate' | 'stem' | 'branch'>

/** 두 사람 앞에서 '둘 다'는 두 사람으로 읽힌다 — 두 글자라고 적는다. */
const bothLetters = (said: string) => said.replace(/둘 다 /, '두 글자 모두 ')

/** '- <때>: <글자>. {A}: <만나는 일>. <생활의 말> / {B}: …'. */
function coupleRow(
  v: CoupleView,
  label: string,
  w: { stem: string; branch: string },
  lang: SheetLang,
  opts: { long?: boolean; more?: (one: SheetView) => string } = {}
): string {
  const halves = sides(v).map(([who, one]) => {
    const meets = [meetWords(one, w.stem, w.branch, lang, opts), opts.more?.(one) ?? '']
    const said = [
      upperFirst(meets.filter(Boolean).join('; ')),
      bothLetters(themeWords(one, w.stem, w.branch, lang)),
    ]
    return `${NAME[who]}: ${said.filter(Boolean).join('. ')}`
  })
  return `- ${label}: ${pairWords(w.stem, w.branch, lang)}. ${halves.join(' / ')}`
}
/** 배우자 자리의 작은 마찰은 두 사람 모두에게 있고 어느 쪽도 합이 아닐 때만 — 셈(strains)이 세는 달이다. */
const faint = (m: Pick<PickedMonth, 'a' | 'b'>): boolean =>
  [m.a, m.b].every((h) => h.seat === 'light' && !h.love.includes('tie'))
/** 조심하라고 적을 달 — 한쪽이라도 충이거나 둘 다 작은 마찰(faint). 그 마찰은 달의 줄에도 적힌다. */
const strains = (m: PickedMonth): boolean =>
  m.a.seat === 'clash' || m.b.seat === 'clash' || faint(m)

export function coupleMonthRow(v: CoupleView, w: MonthWindow, lang: SheetLang): string {
  const { stem, branch, startDate: from, endDate: through } = w
  const natal = (one: SheetView) => one.saju!.natal
  const [m] = v.love
    ? scoreCoupleMonths([{ from, through, stem, branch }], natal(v.a), natal(v.b))
    : []
  // 형은 마찰이라고 이미 적혀 있다.
  const more = (one: SheetView) => {
    const own = natal(one).pillars.day!.branch
    const said = periodRelations(natal(one), stem, branch).some(
      (r) => r.natalPillar === 'day' && r.kind === '지지형'
    )
    return said
      ? ''
      : L(lang, 'small friction with ', '작은 마찰 → ') + placedLetter(['day'], own, lang)
  }
  const label = spanWords(from, through, lang)
  return coupleRow(v, label, w, lang, m && faint(m) ? { more } : {})
}
export function coupleYearRow(v: CoupleView, w: YearWindow, lang: SheetLang): string {
  const from = dateWords(w.startDate, lang, true)
  const label = L(lang, `${w.sajuYear} (from ${from})`, `${w.sajuYear}년(${from}부터)`)
  return coupleRow(v, label, w, lang, { long: true })
}
export function coupleDayRow(v: CoupleView, ymd: string, lang: SheetLang): string {
  const [wd, date] = [weekdayOf(ymd, lang), dateWords(ymd, lang)]
  return coupleRow(v, L(lang, `${wd}, ${date}`, `${date}(${wd})`), dayPillarOf(ymd), lang)
}
/** 사실지가 싣는 달과 해. */
export const coupleSheetMonths = (v: CoupleView): PeriodWindow[] => sheetMonths(inZone(v, v.a))
export const coupleSheetYears = (v: CoupleView): PeriodWindow[] => sheetYears(v.today, v.timeZone)

// ─── 두 사람 사이: 사주 ──────────────────────────────────────────────────────────────────

/** 본인의 글자에 가까운 만남부터 — 일간과 일지, 월, 연, 시. */
const NEAR: Readonly<Record<SheetPillar, number>> = { day: 0, month: 2, year: 3, time: 4 }
const MAX_PAIRS = 8

/** 두 사람 사이에서는 글자의 일로만 — '서로 싫어함'이나 '둘 사이의 마찰'은 두 사람의 일로 읽힌다. */
const meetsAs = (kind: string) =>
  kind === '원진' ? 'mild friction' : (relationWords(kind)?.is ?? kind)

/** 한 사람의 차트 안의 줄도 같은 낱말로. */
const ownLetters = (line: string) => line.replace(/quiet dislike/g, meetsAs('원진'))

/** 두 차트의 글자가 만나는 일 — 같은 두 글자는 자리를 모아 한 번. */
function meetingPairs(v: CoupleView, lang: SheetLang): string[] {
  const [na, nb] = [v.a.saju!.natal, v.b.saju!.natal]
  const trios = sharedTrios(v).map((t) => t.branches)
  const pairs = new Map<
    string,
    {
      a: string
      b: string
      at: [Set<SheetPillar>, Set<SheetPillar>]
      kinds: Set<string>
      near: number
    }
  >()
  for (const k of SHEET_PILLARS) {
    const other = nb.pillars[k]
    if (!other) continue
    const met = periodRelations(na, other.stem, other.branch)
      // 다 모인 삼합은 세 글자의 일이라 따로 적는다(trioLines). 공망은 만나는 일이 아니다.
      .filter((r) => r.kind !== '지지삼합' && relationWords(r.kind))
      .filter((r) => r.kind !== '반합' || !trios.some((t) => t.includes(r.luckChar)))
      .map((r) => ({
        a: r.natalChar,
        b: r.luckChar,
        pillar: r.natalPillar,
        kind: r.kind as string,
      }))
    if (k === 'day' && na.dayBranch === nb.dayBranch)
      met.push({ a: na.dayBranch, b: nb.dayBranch, pillar: 'day', kind: '동일지지' })
    for (const { a, b, pillar, kind } of met) {
      const hit = pairs.get(a + b) ?? {
        a,
        b,
        at: [new Set(), new Set()],
        kinds: new Set(),
        near: Infinity,
      }
      hit.at[0].add(pillar)
      hit.at[1].add(k)
      hit.kinds.add(kind)
      hit.near = Math.min(hit.near, NEAR[pillar] + NEAR[k])
      pairs.set(a + b, hit)
    }
  }
  const rank = (kind: string) => relationWords(kind)?.rank ?? 99
  // 가장 약한 마찰은 본인 기둥이 낀 것만 — 그것밖에 없으면 그대로 적는다.
  const all = [...pairs.values()]
  const heavier = all.filter(
    (x) => [...x.kinds].some((k) => k !== '원진') || x.at.some((at) => at.has('day'))
  )
  return (heavier.length ? heavier : all)
    .map((x) => ({ ...x, all: [...x.kinds].sort((p, q) => rank(p) - rank(q)) }))
    .sort(
      (x, y) =>
        x.near - y.near || rank(x.all[0]) - rank(y.all[0]) || (x.a + x.b < y.a + y.b ? -1 : 1)
    )
    .slice(0, MAX_PAIRS)
    .map(({ a, b, at, all }) => {
      const words = all.flatMap((k) => relationWords(k) ?? [])
      const said = lang === 'ko' ? words.map((r) => r.ko) : all.map(meetsAs)
      const [one, two] = [placedLetter([...at[0]], a, lang), placedLetter([...at[1]], b, lang)]
      return L(
        lang,
        `${NAME.A}'s ${one} + ${NAME.B}'s ${two}: ${[...new Set(said)].join(', ')}`,
        `${NAME.A}의 ${one} + ${NAME.B}의 ${two}: ${[...new Set(said)].join(', ')}`
      )
    })
}

/** 두 사람이 함께 채우는 삼합 — 저마다 한 글자는 내놓는다. 혼자서는 안 모이면 '합쳐야'. */
function sharedTrios(v: CoupleView) {
  const own = (one: SheetView, trio: readonly string[]) =>
    trio.flatMap((x) => {
      const at = SHEET_PILLARS.filter((k) => one.saju!.natal.pillars[k]?.branch === x)
      return at.length ? [{ x, at }] : []
    })
  return TRI_HAP.flatMap(({ branches, element }) => {
    const [a, b] = [own(v.a, branches), own(v.b, branches)]
    const full = branches.every((x) => [...a, ...b].some((p) => p.x === x))
    return full && a.length && b.length ? [{ branches, element, a, b }] : []
  })
}
function trioLines(v: CoupleView, lang: SheetLang): string[] {
  return sharedTrios(v).map(({ branches, element, a, b }) => {
    const said = (name: string, own: typeof a) =>
      `${name}${L(lang, "'s", '의')} ${own.map((p) => placedLetter(p.at, p.x, lang)).join(', ')}`
    const alone = [a, b].some((own) => own.length === branches.length)
    const el = elementWords(elementOfKo(element), lang)
    const label = L(
      lang,
      `Full trio of ${el}, ${alone ? 'together' : 'only together'}`,
      `${alone ? '함께' : '둘을 합쳐야'} 모이는 ${el} 삼합`
    )
    return `- ${label}: ${said(NAME.A, a)} + ${said(NAME.B, b)}`
  })
}

function betweenLetters(v: CoupleView, lang: SheetLang): string[] {
  const natal = { A: v.a.saju!.natal, B: v.b.saju!.natal }
  const facts = { A: v.a.saju!.facts, B: v.b.saju!.facts }
  const of = { A: v.a, B: v.b }
  const other = { A: 'B', B: 'A' } as const
  const who = ['A', 'B'] as const
  const self = (w: Who) => stemWords(natal[w].dayStem, lang)
  const role = (w: Who) =>
    roleWords(sibsinOf(natal[w].dayStem, natal[other[w]].dayStem), of[w].who, lang)
  const count = (n: number) =>
    n
      ? L(lang, `${n} ${n === 1 ? 'letter' : 'letters'} of it`, `${n}글자`)
      : L(lang, 'none of it', '없음')
  return [
    ...sheetLine('selves', () =>
      L(
        lang,
        `- The two selves: ${NAME.A} ${self('A')}, ${NAME.B} ${self('B')}. ${who.map((w) => `For ${NAME[w]}, ${NAME[other[w]]}'s letter is: ${role(w)}.`).join(' ')}`,
        `- 본인 글자끼리: ${NAME.A} ${self('A')}, ${NAME.B} ${self('B')}. ${who.map((w) => `${NAME[w]}에게 ${NAME[other[w]]}의 글자: ${role(w)}.`).join(' ')}`
      )
    ),
    ...sheetLine('meetings', () => {
      const pairs = meetingPairs(v, lang)
      const label = L(
        lang,
        '- Letters that meet, those nearest to the two selves first: ',
        '- 만나는 글자, 본인 글자에 가까운 것부터: '
      )
      return pairs.length
        ? `${label}${pairs.join('; ')}`
        : L(lang, '- No letter of one meets a letter of the other.', '- 서로 만나는 글자가 없어요.')
    }),
    ...sheetLine('trios', () => trioLines(v, lang)),
    ...sheetLine('helps', () => {
      const rows = who.flatMap((w) => {
        const top = natal[w].roles && facts[w].yongsin?.primaryYongsin
        if (!top) return []
        const el = elementOfKo(top)
        const has = count(facts[other[w]].fiveElements[el])
        const name = elementWords(el, lang)
        return [
          L(
            lang,
            `What helps ${NAME[w]} most is ${name}: ${NAME[other[w]]} has ${has}.`,
            `${NAME[w]}에게 가장 도움이 되는 ${name}: ${NAME[other[w]]}에게 ${has}.`
          ),
        ]
      })
      return rows.length ? `- ${rows.join(' ')}` : ''
    }),
  ]
}

// ─── 두 사람 사이: 별자리 ─────────────────────────────────────────────────────────────────

const NEAR_BODIES = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant'])
const FAR_BODIES = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'])
const ASPECT_ANGLES = [
  ['conjunction', 0],
  ['sextile', 60],
  ['square', 90],
  ['trine', 120],
  ['opposition', 180],
] as const
const MAX_ANGLES = 8
/** 빠른 것끼리는 4도, 느린 것과는 2도 안. 느린 것과의 각도는 조금 뒤에 놓는다. */
const ORB = { near: 4, far: 2, farPenalty: 1.5 }

/** 시간을 모르면 달과 상승점이 없고, 곳을 모르면 상승점이 없다. */
function skyPoints(one: SheetView): Array<{ name: string; lon: number }> {
  const { natal } = one.sky!
  const planets = natal.planets
    .filter((x) => NEAR_BODIES.has(x.name) || FAR_BODIES.has(x.name))
    .filter((x) => !(one.person.birthTimeUnknown && x.name === 'Moon'))
    .map((x) => ({ name: x.name, lon: x.longitude }))
  return natal.ascendant && !natal.placeUnreliable
    ? [...planets, { name: 'Ascendant', lon: natal.ascendant.longitude }]
    : planets
}

function betweenPlanets(v: CoupleView, lang: SheetLang): string[] {
  const unknown = v.a.person.birthTimeUnknown || v.b.person.birthTimeUnknown
  const hits = skyPoints(v.a).flatMap((x) =>
    skyPoints(v.b).flatMap((y) => {
      const [nearX, nearY] = [NEAR_BODIES.has(x.name), NEAR_BODIES.has(y.name)]
      if (!nearX && !nearY) return []
      const both = nearX && nearY
      return ASPECT_ANGLES.flatMap(([type, angle]) => {
        const orb = Math.abs(angleDiff(x.lon, y.lon) - angle)
        if (orb > (both ? ORB.near : ORB.far)) return []
        return [{ x: x.name, y: y.name, type, orb, weight: orb + (both ? 0 : ORB.farPenalty) }]
      })
    })
  )
  const angles = hits
    .sort((p, q) => p.weight - q.weight)
    .slice(0, MAX_ANGLES)
    .sort((p, q) => p.orb - q.orb)
    .map((h) => {
      const off = unknown ? String(Math.round(h.orb)) : h.orb.toFixed(1)
      const [one, angle] = [bodyWords(h.x, lang), aspectWords(h.type, h.y, lang)]
      return L(
        lang,
        `${NAME.A}'s ${one} ${angle.split(' ')[0]} ${NAME.B}'s ${bodyWords(h.y, lang)} ${off}`,
        `${NAME.A}의 ${one} - ${NAME.B}의 ${angle} ${off}`
      )
    })
  const inHouses = (from: Who, planets: SheetView, home: SheetView) => {
    const { natal, _chart } = home.sky!
    if (natal.placeUnreliable || _chart?.houses?.length !== 12) return ''
    const rows = planets
      .sky!.natal.planets.filter((x) => ['Sun', 'Moon', 'Venus', 'Mars', 'Saturn'].includes(x.name))
      .filter((x) => !(planets.person.birthTimeUnknown && x.name === 'Moon'))
      .map((x) => {
        const house = findHouseForLongitude(x.longitude, _chart.houses)
        return `${bodyWords(x.name, lang)} ${house}${L(lang, '', '하우스')}`
      })
    const to = from === 'A' ? 'B' : 'A'
    return `${L(lang, `- ${NAME[from]}'s planets in ${NAME[to]}'s houses: `, `- ${NAME[from]}의 행성이 ${NAME[to]}의 차트에서 드는 곳: `)}${rows.join(', ')}`
  }
  return [
    ...sheetLine('angles between', () =>
      angles.length
        ? `${L(lang, '- Closest angles between the two charts (degrees off exact): ', '- 두 차트 사이의 가장 가까운 각도(어긋난 도수): ')}${angles.join('; ')}`
        : ''
    ),
    ...sheetLine('houses of B', () => inHouses('A', v.a, v.b)),
    ...sheetLine('houses of A', () => inHouses('B', v.b, v.a)),
  ]
}

// ─── 태어난 부분 ───────────────────────────────────────────────────────────────────────

/** 저마다의 10년(sheetPeriods) — 저장된 글이 한 달 가므로 '지금'이라고 적지 않는다. */
function periodLines(v: CoupleView, lang: SheetLang): string[] {
  const [year] = coupleSheetYears(v)
  return sides(v).flatMap(([who, one]) => {
    if (!one.person.sex)
      return [
        L(
          lang,
          `- ${NAME[who]}: not counted, they run in opposite directions for a woman and a man, and the sex was not given.`,
          `- ${NAME[who]}: 계산하지 않음. 여자와 남자가 반대 방향으로 도는데 성별을 몰라요.`
        ),
      ]
    return sheetPeriods(one, year)
      .flatMap((c) => sheetLine('period', () => periodRow(one, c, lang)))
      .map((row) =>
        bothLetters(row).replace(/^- (About)?/, (_, about) =>
          about ? `- ${NAME[who]}, about` : `- ${NAME[who]}, `
        )
      )
  })
}

/** 모르는 것 — 두 사람에게 같은 말이면 한 번만. */
function missingLines(v: CoupleView, lang: SheetLang): string[] {
  const [a, b] = [v.a, v.b].map((one) => missingTimeLines(one, lang))
  const [own, both] = [
    { A: a.filter((x) => !b.includes(x)), B: b.filter((x) => !a.includes(x)) },
    a.filter((x) => b.includes(x)),
  ]
  return [
    ...both.map((x) => `${L(lang, 'Both', '두 사람 모두')}: ${x}`),
    ...sides(v).flatMap(([who]) => own[who].map((x) => `${NAME[who]}: ${x}`)),
  ]
}

/** 화면의 첫 사람은 '나'다 — 말은 이 사람에게만 한다. */
const ASKER = { en: ' (the one who asks)', ko: '(묻는 사람)' }

function birthPart(v: CoupleView, lang: SheetLang): string {
  return [
    sides(v)
      .map(([who, one]) => `${NAME[who]}${who === 'A' ? ASKER[lang] : ''}: ${headLine(one, lang)}`)
      .join('\n'),
    ...(v.saju
      ? [
          ...block(
            L(lang, '[SAJU]', '[사주]'),
            underNames(v, (one) => sajuNatalLines(one, lang, { short: true }).map(ownLetters))
          ),
          ...block(
            L(lang, '[BETWEEN THE TWO, SAJU]', '[두 사람 사이, 사주]'),
            betweenLetters(v, lang)
          ),
        ]
      : []),
    ...(v.sky
      ? [
          ...block(
            L(lang, '[WESTERN ASTROLOGY]', '[서양 점성술]'),
            underNames(v, (one) => astroNatalLines(one, lang, { max: 4 }))
          ),
          ...block(
            L(lang, '[BETWEEN THE TWO, ASTROLOGY]', '[두 사람 사이, 점성술]'),
            betweenPlanets(v, lang)
          ),
        ]
      : []),
    ...block(L(lang, '[NOT KNOWN]', '[모르는 것]'), missingLines(v, lang)),
    ...(v.saju
      ? [
          ...block(L(lang, '[TEN-YEAR PERIODS]', '[10년 단위]'), periodLines(v, lang)),
          ...block(
            L(
              lang,
              '[YEARS] (a saju year starts in early February)',
              '[해] (사주의 해는 2월 초에 바뀌어요)'
            ),
            coupleSheetYears(v).flatMap((w) => sheetLine('year', () => coupleYearRow(v, w, lang)))
          ),
        ]
      : []),
  ].join('\n\n')
}

// ─── 고른 때 ───────────────────────────────────────────────────────────────────────────

/** 까닭 — 두 사람에게 같으면 한 번만. */
function perPerson(said: Readonly<Record<Who, readonly string[]>>, lang: SheetLang): string {
  const [a, b] = [said.A.join(', '), said.B.join(', ')]
  if (a && a === b) return `${L(lang, 'both', '두 사람 모두')}: ${a}`
  return (['A', 'B'] as const)
    .filter((w) => said[w].length)
    .map((w) => `${NAME[w]}: ${said[w].join(', ')}`)
    .join(' / ')
}
const TRIO = { en: "a full trio with both partners' places", ko: '두 배우자 자리와 삼합' }
/** 공망 — 무엇을 뜻하는지로 적는다. */
const EMPTY = { en: 'an animal that counts for less', ko: '힘이 덜한 글자' }

const signReasons = (
  signs: readonly LoveYearSign[],
  lang: SheetLang,
  when = (_: LoveYearSign) => ''
) =>
  signs
    .filter((s) => s !== 'shake')
    .map((s) => loveReason(s, lang, when(s)).replace(/: (.+)$/, L(lang, ' ($1)', '($1)')))
const paren = (parts: readonly string[], lang: SheetLang) => {
  const said = parts.filter(Boolean)
  return said.length ? `${L(lang, ' ', '')}(${said.join('; ')})` : ''
}

/**
 * 좋은 때는 돕는 것을 먼저, 걸리는 것은 '다만'으로. 한쪽만의 작은 마찰은 적지 않는다: 달의 줄에 없는 말이다.
 */
function goodMonth(m: PickedMonth, lang: SheetLang): string {
  const of = (say: (h: PickedHalf) => string[]) => perPerson({ A: say(m.a), B: say(m.b) }, lang)
  const but = of((h) => (h.isVoid ? [EMPTY[lang]] : []))
  return paren(
    [
      of((h) => signReasons(h.love, lang)),
      m.trine ? TRIO[lang] : '',
      but ? L(lang, `but ${but}`, `다만 ${but}`) : '',
    ],
    lang
  )
}
/** 걸리는 때 — 배우자 자리의 충, 충이 없으면 두 사람 모두의 작은 마찰. 그 때문에 골랐다. */
const hardMonth = (m: PickedMonth, lang: SheetLang): string => {
  const light = faint(m) ? [L(lang, 'small friction', '작은 마찰')] : []
  const seat = (h: PickedHalf) => (h.seat === 'clash' ? [L(lang, 'clash', '충')] : light)
  return paren([perPerson({ A: seat(m.a), B: seat(m.b) }, lang)], lang)
}

interface SheetPicks {
  picks: CouplePicks
  /** 권한 달 — 조심할 때에 다시 적지 않는다. */
  good: ReadonlySet<string>
  hard: ReadonlySet<string>
}
/** pickCoupleTimes 의 고른 때 그대로 — 조심할 때는 달의 줄이 그렇다고 적은 달만(strains). */
function sheetPicks(v: CoupleView): SheetPicks | null {
  if (!v.love || !v.years) return null
  const picks = pickCoupleTimes(v.years, v.today, v.timeZone, {
    sexUnknown: { A: !v.a.person.sex, B: !v.b.person.sex },
    married: !v.wedding,
  })
  const all = [picks.months, ...picks.weddings]
  const good = new Set(all.flatMap((x) => x.best.map((m) => m.from)))
  const hard = all
    .flatMap((x) => x.hard.filter(strains).map((m) => m.from))
    .filter((d) => !good.has(d))
  return { picks, good, hard: new Set(hard) }
}

/** '좋은 때 …; 조심할 때(배우자 자리가 걸림) …'. 까닭을 앞줄에서 말한 달은 날짜만. */
function monthWords(
  x: { best: readonly PickedMonth[]; hard: readonly PickedMonth[] },
  p: Pick<SheetPicks, 'good'>,
  avoid: string,
  lang: SheetLang,
  told: Set<string>
): string {
  const list = (ms: readonly PickedMonth[], why: (m: PickedMonth, l: SheetLang) => string) =>
    ms
      .map((m) => {
        const again = told.has(m.from)
        told.add(m.from)
        return `${spanWords(m.from, m.through, lang)}${again ? '' : why(m, lang)}`
      })
      .join(', ')
  const hard = x.hard.filter((m) => strains(m) && !p.good.has(m.from))
  return [
    x.best.length
      ? `${L(lang, 'better', '좋은 때')} ${list(x.best, goodMonth)}`
      : L(lang, 'no month stands out', '뚜렷하게 좋은 달은 없음'),
    ...(hard.length
      ? [`${avoid}${L(lang, " (partner's place)", '(배우자 자리)')} ${list(hard, hardMonth)}`]
      : []),
  ].join('; ')
}

function weddingLine(
  w: WeddingMonths,
  p: Pick<SheetPicks, 'good'>,
  lang: SheetLang,
  told: Set<string>
): string {
  const words = monthWords(w, p, L(lang, 'avoid', '피할 때'), lang, told)
  return `- ${L(lang, `Wedding in saju year ${w.year}`, `사주의 ${w.year}년에 식을 올린다면`)}: ${words}`
}

/** 결혼할 해 — 살펴본 해와, 그 가운데 뚜렷한 해. */
function yearsLine(v: CoupleView, { picks: p }: SheetPicks, lang: SheetLang): string {
  if (!p.years.length) return ''
  const word = (y: CoupleYearPick) => {
    const say = (signs: readonly LoveYearSign[], empty: boolean) => [
      ...(signs.includes('shake') ? [loveReason('shake', lang)] : []),
      ...(empty ? [EMPTY[lang]] : []),
    ]
    const but = perPerson({ A: say(y.a, y.voidA), B: say(y.b, y.voidB) }, lang)
    const why = [
      perPerson(
        {
          A: signReasons(y.a, lang, (s) => houseTimeWords(v.a, s, y.row.a, lang)),
          B: signReasons(y.b, lang, (s) => houseTimeWords(v.b, s, y.row.b, lang)),
        },
        lang
      ),
      y.trine ? TRIO[lang] : '',
      but ? L(lang, `but ${but}`, `다만 ${but}`) : '',
    ]
    return `${y.row.year}${L(lang, '', '년')}${paren(why, lang)}`
  }
  const named = (label: string, ys: readonly CoupleYearPick[]) =>
    ys.length ? [`${label} ${ys.map(word).join(L(lang, ' and ', ', '))}`] : []
  const [from, to] = [p.years[0].row.year, p.years[p.years.length - 1].row.year]
  const label = L(
    lang,
    `Marriage, years ${from} to ${to} (any other year is fine too, only less clear)`,
    `결혼, ${from}~${to}년(다른 해도 괜찮고, 덜 뚜렷할 뿐)`
  )
  const said = [
    ...named(L(lang, 'sooner', '더 가까운 해'), p.sooner ? [p.sooner] : []),
    ...named(L(lang, 'clearest', '가장 뚜렷한 해'), p.strongest),
    ...named(
      L(lang, 'better for a new start', '새로 시작하기에 더 나은 해'),
      p.instead ? [p.instead] : []
    ),
  ]
  return `- ${label}: ${said.length ? said.join('; ') : L(lang, 'none stands out', '뚜렷한 해는 없음')}`
}

function pickLines(v: CoupleView, lang: SheetLang): string[] {
  const p = sheetPicks(v)
  if (!p) return []
  const told = new Set<string>()
  const care = L(lang, 'take care', '조심할 때')
  return [
    ...sheetLine('picks months', () =>
      p.picks.months.window
        ? `- ${L(lang, 'The two together, next 12 months', '둘 사이, 앞으로 열두 달')}: ${monthWords(p.picks.months, p, care, lang, told)}`
        : ''
    ),
    ...sheetLine('picks years', () => yearsLine(v, p, lang)),
    ...p.picks.weddings.flatMap((w) =>
      sheetLine('picks wedding', () => weddingLine(w, p, lang, told))
    ),
  ]
}

// ─── 오늘에 기대는 부분 ─────────────────────────────────────────────────────────────────

function todayLine(v: CoupleView, lang: SheetLang): string {
  const birthdays = sides(v).map(([who, one]) => {
    const { last, next } = lastAndNextCivilBirthday(one.person.birthDate, v.today)
    const now = last === v.today
    const turns = Number((now ? last : next).slice(0, 4)) - Number(one.person.birthDate.slice(0, 4))
    const day = dayInWords(next, lang, true)
    // 안전 규칙은 '자료나 대화에 만 18세 미만이라고 있으면'이라고 한다 — 나이를 셈하게 두지 않는다.
    const name = `${NAME[who]}${one.who.young ? L(lang, ' (under 18)', '(만 18세 미만)') : ''}`
    return L(
      lang,
      `${name} ${now ? 'today' : day}, turning ${turns}`,
      `${name} ${now ? '오늘' : `${day}에`} 만 ${turns}세`
    )
  })
  return L(
    lang,
    `Today is ${dayInWords(v.today, lang, true)}. Next birthdays: ${birthdays.join('; ')}.`,
    `오늘은 ${dayInWords(v.today, lang, true)}. 다음 생일: ${birthdays.join('; ')}.`
  )
}

const SKY_BACK_DAYS = 180
const SKY_AHEAD_DAYS = 730
const JUPITER_BACK_DAYS = 30
/** 두 사람 치라 저마다의 가장 개인적인 다섯 자리만. */
const PERSONAL = new Set(['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant'])
const planetDates = (
  v: CoupleView,
  range: { from: string; through: string; jupiterFrom?: string },
  lang: SheetLang
) =>
  underNames(v, (one) => {
    const x = inZone(v, one)
    return [
      ...slowPlanetLines(
        x,
        range,
        lang,
        (h) => PERSONAL.has(h.target) && (!v.saju || h.aspect !== 'sextile')
      ),
      ...sheetLine('returns', () => returnsLine(x, range, lang)),
    ]
  })

function skyLines(v: CoupleView, lang: SheetLang): string[] {
  const from = addDaysYmd(v.today, -SKY_BACK_DAYS)
  const through = addDaysYmd(v.today, SKY_AHEAD_DAYS)
  const passages = (one: SheetView) =>
    ['Jupiter', 'Saturn']
      .map((b) => passageWords(inZone(v, one), b, { from: v.today, through }, lang))
      .filter(Boolean)
      .join(L(lang, '. ', ' / '))
  return [
    ...planetDates(
      v,
      { from, through, jupiterFrom: addDaysYmd(v.today, -JUPITER_BACK_DAYS) },
      lang
    ),
    // 점성술만 볼 때는 달 줄이 없으니 목성과 토성이 지나는 하우스를.
    ...(v.saju
      ? []
      : sides(v).flatMap(([who, one]) =>
          sheetLine('passages', () => `${NAME[who]}: ${passages(one)}`)
        )),
    ...sheetLine('backward', () =>
      backwardLine({ from: v.today, through: addDaysYmd(v.today, 365) }, v.timeZone, lang)
    ),
  ]
}

function todayPart(v: CoupleView, lang: SheetLang): string {
  return [
    todayLine(v, lang),
    ...(v.saju
      ? block(
          L(
            lang,
            '[MONTHS] (the letters, what they do to the birth letters of each, daily life)',
            '[달] (글자, 저마다의 태어난 글자와 만나는 일, 생활에서 무엇인지)'
          ),
          coupleSheetMonths(v).flatMap((w) => sheetLine('month', () => coupleMonthRow(v, w, lang)))
        )
      : []),
    ...(v.sky
      ? block(
          L(
            lang,
            '[SLOW PLANETS] (the days they are exact on a birth planet)',
            '[느린 행성] (태어날 때의 행성에 정확히 닿는 날)'
          ),
          skyLines(v, lang)
        )
      : []),
    ...block(
      L(
        lang,
        '[OUR COUNT] (likelier times, not fixed events; the clearest first)',
        '[고른 때] (그러기 쉬운 때이지 정해진 일이 아님. 뚜렷한 것부터)'
      ),
      pickLines(v, lang)
    ),
    ...sheetLine('holidays', () => holidayLine(v.today, lang)),
  ].join('\n\n')
}

/** 이미 모은 재료로 — 두 언어를 함께 만들 때나 시험에서. */
export const writeCoupleSheet = (v: CoupleView, lang: SheetLang): CounselorSheet => ({
  birth: birthPart(v, lang),
  today: todayPart(v, lang),
  unavailable: v.unavailable,
  ...(v.partial ? { partial: true } : {}),
})

/** 두 사람의 사실지. 제공자에 보내는 첫 블록은 birth + 빈 줄 + today(이름은 withCoupleNames 로 채운 뒤). */
export async function buildCoupleSheet(
  input: CoupleInput,
  opts: CoupleOptions & { lang: SheetLang }
): Promise<CounselorSheet> {
  return writeCoupleSheet(await loadCoupleView(input, opts), opts.lang)
}

// ─── 물은 날 가운데 고른 날 ──────────────────────────────────────────────────────────────────

/** 이보다 많은 날을 물으면 줄마다 적지 않고 고른 날만 적는다('가을부터 봄 사이 토요일'은 서른아홉 날이다). */
const MOST_DAYS = 14
const BEST_DAYS = 5
/** 날을 묻지 않고 달만 말했을 때('계약은 2월에 하려고요') — 답이 날짜 하나를 말할 수 있게. */
const PLAN_DAYS = 3
const JOINS = new Set(['천간합', '지지육합', '지지삼합', '반합'])
const JOINED = { en: 'a join with the day letters', ko: '일주와 합' }

interface PickedDay {
  ymd: string
  /** 그날만의 셈 — 0 이하면 좋은 날이 아니다. */
  count: number
  /** 순서 — 사랑의 일이면 그날이 든 달의 점수를 더한 것. */
  score: number
  /** 저마다의 까닭과 걸리는 것. */
  why: Readonly<Record<Who, readonly string[]>>
  but: Readonly<Record<Who, readonly string[]>>
  /** 두 배우자 자리와 삼합. */
  trine: boolean
  /** 일지가 부딪히는 사람. */
  clash: Who[]
  /** 그날이 든 달이 두 사람에게 조심할 때인가. */
  hardMonth: boolean
}
const WHO: readonly Who[] = ['A', 'B']
const suits = (d: PickedDay) => WHO.filter((w) => d.trine || d.why[w].length).length
const rubs = (d: Pick<PickedDay, 'but'>) => WHO.filter((w) => d.but[w].length).length

/**
 * 날마다의 셈은 달의 셈(scoreCoupleMonths) 그대로고, 그날이 든 달의 점수를 더해 줄을 세운다 — 결혼식 줄이 피하라고
 * 한 달의 날을 권하지 않게. 짝이 아닌 두 사람과 사랑의 일이 아닌 날(forLove: false)은 저마다의 일주와 만나는 일만 센다.
 */
function scoreDays(
  v: CoupleView,
  dates: readonly string[],
  lang: SheetLang,
  forLove: boolean
): PickedDay[] {
  const natal = { A: v.a.saju!.natal, B: v.b.saju!.natal }
  const score = (x: { from: string; through: string; stem: string; branch: string }) =>
    scoreCoupleMonths([x], natal.A, natal.B)[0]
  const monthOf = new Map<string, PickedMonth>()
  return dates.map((ymd) => {
    const { stem, branch } = dayPillarOf(ymd)
    const day = score({ from: ymd, through: ymd, stem, branch })
    const each = <T>(say: (h: PickedHalf, w: Who) => T) => ({
      A: say(day.a, 'A'),
      B: say(day.b, 'B'),
    })
    const hit = each((h) => h.seat === 'clash')
    const base = { ymd, clash: WHO.filter((w) => hit[w]) }
    // 띠(연지)와 부딪히는 날도 식을 올리는 날로는 덜 좋다.
    const but = each((h) => [
      ...(h.seat === 'light' ? [L(lang, 'small friction', '작은 마찰')] : []),
      ...(h.self ? [L(lang, 'a clash with the self letter', '본인 글자와 충')] : []),
      ...(forLove && h.home ? [L(lang, 'a clash with the year letters', '연주와 충')] : []),
    ])
    if (!forLove) {
      const joins = each(
        (_, w) =>
          periodRelations(natal[w], stem, branch).filter(
            (r) => r.natalPillar === 'day' && JOINS.has(r.kind)
          ).length
      )
      const why = each((_, w) => (joins[w] ? [JOINED[lang]] : []))
      const count = joins.A + joins.B - rubs({ but })
      return { ...base, count, score: count, why, but, trine: false, hardMonth: false }
    }
    const [w] = monthWindows({ start: ymd, end: ymd }, v.timeZone)
    const month = monthOf.get(w.startDate) ?? score({ ...w, from: w.startDate, through: w.endDate })
    monthOf.set(w.startDate, month)
    const count = day.score - [day.a, day.b].filter((h) => h.home).length
    return {
      ...base,
      count,
      score: count + month.score,
      why: each((h) => signReasons(h.love, lang)),
      but,
      trine: day.trine,
      hardMonth: strains(month),
    }
  })
}

/** 누구에게 좋은 날인지부터 — '(only for {A}; but {B}: small friction)', '(for both, {A}: … / {B}: …)'. */
function whoseDay(d: PickedDay, lang: SheetLang, forLove: boolean): string {
  const one = suits(d) === 2 ? null : d.why.A.length ? NAME.A : NAME.B
  const whom = one
    ? L(lang, `only for ${one}`, `${one}에게만`)
    : L(lang, 'for both', '두 사람 모두에게')
  // 할 말의 날은 까닭이 하나뿐이라 줄 앞에 한 번 적는다.
  const [a, b] = [d.why.A.join(', '), d.why.B.join(', ')]
  const same = !!one || a === b
  const why = !forLove ? '' : same ? a || b : perPerson(d.why, lang)
  const but = perPerson(d.but, lang)
  const said = [
    `${whom}${why && (same ? ': ' : ', ')}${why}`,
    d.trine ? TRIO[lang] : '',
    but ? L(lang, `but ${but}`, `다만 ${but}`) : '',
  ]
  return paren(said, lang)
}

/** 고른 날과 뺄 날 한 줄씩, 그다음 날마다의 줄 — 많이 물었으면 고른 날의 줄만. */
function dayLines(
  v: CoupleView,
  dates: readonly string[],
  lang: SheetLang,
  opts: { best: number; rows: boolean; from?: string; forLove?: boolean; soon?: boolean }
): string[] {
  const forLove = v.love && opts.forLove !== false
  const all = scoreDays(v, dates, lang, forLove)
  const { from = v.today } = opts
  const open = all.filter((d) => !d.clash.length && suits(d) && d.count > 0 && d.ymd >= from)
  const calm = open.filter((d) => !d.hardMonth)
  const ranked = [...(calm.length ? calm : open)].sort(
    (x, y) =>
      y.score - x.score || rubs(x) - rubs(y) || suits(y) - suits(x) || x.ymd.localeCompare(y.ymd)
  )
  const best = ranked.slice(0, opts.best)
  const day = (ymd: string) => {
    const [wd, date] = [weekdayOf(ymd, lang), dateWords(ymd, lang)]
    return L(lang, `${wd}, ${date}`, `${date}(${wd})`)
  }
  const out = all.filter((d) => d.clash.length)
  const rows = opts.rows ? (dates.length > MOST_DAYS ? best.map((d) => d.ymd).sort() : dates) : []
  const seat = forLove
    ? L(lang, "a clash with the partner's place", '배우자 자리와 충')
    : L(lang, 'a clash with the day letter', '일지와 충')
  const time = opts.soon
    ? L(lang, 'the next two weeks', '앞으로 두 주')
    : L(lang, 'the time asked about', '물은 때')
  return [
    ...(best.length
      ? [
          `- ${L(lang, `Good days in ${time}`, `${time} 가운데 좋은 날`)}${forLove ? '' : paren([JOINED[lang]], lang)}${byRank(ranked, best.length, lang, (d) => `${day(d.ymd)}${whoseDay(d, lang, forLove)}`)}`,
        ]
      : []),
    ...(out.length && out.length < all.length
      ? [
          `- ${L(lang, 'Days to leave out in that time', '그 가운데 뺄 날')} (${seat}): ${out
            .map((d) => `${day(d.ymd)}${paren([d.clash.map((w) => NAME[w]).join(', ')], lang)}`)
            .join('; ')}`,
        ]
      : []),
    ...rows.flatMap((d) => sheetLine('extra day', () => coupleDayRow(v, d, lang))),
  ]
}

/** 점수가 같은 날은 같다고 적는다 — ', the best first: X; then, equally good: Y; Z'. 자리가 없는 같은 날은 수만. */
function byRank(
  ranked: readonly PickedDay[],
  n: number,
  lang: SheetLang,
  say: (d: PickedDay) => string
): string {
  const best = ranked.slice(0, n)
  const scores = [...new Set(best.map((d) => d.score))]
  const more = ranked.slice(n).filter((d) => d.score === scores.at(-1)).length
  const groups = scores.map((score, i) => {
    const days = best.filter((d) => d.score === score).map(say)
    // '그 밖에 1일'은 1일이라는 날짜로 읽힌다.
    if (more && i === scores.length - 1)
      days.push(L(lang, `and ${more} more`, `그 밖에 ${more}개 더`))
    const equal = days.length > 1 ? L(lang, 'equally good: ', '똑같이 좋음: ') : ''
    return `${equal}${days.join('; ')}`
  })
  const first = groups.length > 1 ? L(lang, ', the best first', ', 좋은 것부터') : ''
  return `${first}: ${groups.join(L(lang, '; then ', '; 다음 '))}`
}

// ─── 질문에 따라 덧붙는 줄 ────────────────────────────────────────────────────────────────

/** 질문이 짚은 때 — 달력의 달과 해. yearMonths 는 그 해의 달마다, dates 는 물은 날들(sheetExtras.askedTimes). */
export interface CoupleWanted {
  months?: readonly NamedMonth[]
  years?: readonly number[]
  yearMonths?: readonly number[]
  dates?: readonly string[]
  /** 곧 할 일의 때를 물을 때의 앞으로 두 주 — 고른 날만 한 줄로 적는다. */
  soon?: readonly string[]
  /** 짚은 달에 무엇을 하려는 말인가 — 'till march' 면 false. */
  plan?: boolean
  /** 고른 날의 첫날 — 오늘이 거의 지났으면 내일(firstOpenDay). 없으면 오늘. */
  from?: string
  /** plan 과 soon 의 날을 짝의 글자로 고르나 — 결혼식이나 데이트의 날일 때만. */
  forLove?: boolean
}

const monthRange = ({ year, month }: NamedMonth) => {
  const mm = String(month).padStart(2, '0')
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { from: `${year}-${mm}-01`, through: `${year}-${mm}-${last}` }
}

/**
 * 사실지에 없는 때의 줄 — 이미 있는 달과 해는 뺀다. 달력의 한 달은 사주의 두 달에 걸치므로 둘 다 적는다. 결혼할
 * 때를 적는 사이면, 짚은 때가 든 해의 결혼식 줄이 고른 때에 없을 때 그 줄도 온다.
 */
export function coupleExtraRows(v: CoupleView, wanted: CoupleWanted, lang: SheetLang): string[] {
  const ranges = [
    ...(wanted.months ?? []).map(monthRange),
    // 올해를 통째로 물으면 지난 달은 답이 아니다.
    ...(wanted.yearMonths ?? []).map((y) => ({
      from: v.today.startsWith(`${y}-`) ? v.today : `${y}-01-01`,
      through: `${y}-12-31`,
    })),
  ]
  const end = addDaysYmd(v.today, SKY_AHEAD_DAYS)
  const later = ranges.filter((r) => r.through > end)
  const sky = v.sky ? later.flatMap((r) => planetDates(v, r, lang)) : []
  if (!v.saju) return sky

  const shownMonths = new Set(coupleSheetMonths(v).map((w) => w.startDate))
  const shownYears = new Set(coupleSheetYears(v).map((w) => w.sajuYear))
  const months = new Map<string, PeriodWindow>()
  for (const r of ranges)
    for (const w of monthWindows({ start: r.from, end: r.through }, v.timeZone))
      if (!shownMonths.has(w.startDate)) months.set(w.startDate, w)
  const years = (wanted.years ?? [])
    .filter((y) => !shownYears.has(y))
    .flatMap((y) =>
      yearWindows({ start: `${y}-03-01`, end: `${y}-03-01` }, v.timeZone).filter(
        (w) => w.sajuYear === y
      )
    )
  const asked = wanted.dates ?? []
  // 달을 한둘만 말했으면 그 달의 고른 날을 — 날을 묻지 않았어도 할 일의 날짜 하나는 말할 수 있다.
  const named = wanted.months ?? []
  const { soon = [], forLove, from } = wanted
  const plan =
    asked.length || named.length > 2 || wanted.plan === false
      ? []
      : named.flatMap((m) => daysOfMonth(m).flatMap((d) => (d.ymd > v.today ? [d.ymd] : [])))
  return [
    ...years.flatMap((w) => sheetLine('extra year', () => coupleYearRow(v, w, lang))),
    ...[...months.values()]
      .sort((x, y) => x.startDate.localeCompare(y.startDate))
      .flatMap((w) => sheetLine('extra month', () => coupleMonthRow(v, w, lang))),
    ...extraWeddings(
      v,
      [
        ...(wanted.years ?? []),
        ...(wanted.yearMonths ?? []),
        ...(wanted.months ?? []).flatMap((m) => {
          const { from, through } = monthRange(m)
          return yearWindows({ start: from, end: through }, v.timeZone).map((w) => w.sajuYear)
        }),
      ],
      lang
    ),
    ...sheetLine('extra days', () =>
      dayLines(v, asked, lang, { best: BEST_DAYS, rows: true, from })
    ),
    ...sheetLine('plan days', () =>
      dayLines(v, plan, lang, { best: PLAN_DAYS, rows: false, from, forLove })
    ),
    ...sheetLine('soon days', () =>
      dayLines(v, soon, lang, { best: PLAN_DAYS, rows: false, from, forLove, soon: true })
    ),
    ...sky,
  ]
}

function extraWeddings(v: CoupleView, asked: readonly number[], lang: SheetLang): string[] {
  const p = v.wedding ? sheetPicks(v) : null
  if (!p) return []
  const shown = new Set(p.picks.weddings.map((w) => w.year))
  return [...new Set(asked)]
    .filter((y) => !shown.has(y))
    .sort((x, y) => x - y)
    .flatMap((y) => {
      const w = pickWeddingMonths(y, v.a.saju!.natal, v.b.saju!.natal, v.today, v.timeZone)
      if (!w) return []
      // 사실지가 이미 조심하라고 적은 달은 여기서 권하지 않는다.
      const best = w.best.filter((m) => !p.hard.has(m.from))
      const good = new Set([...p.good, ...best.map((m) => m.from)])
      return sheetLine('extra wedding', () =>
        weddingLine({ ...w, best }, { good }, lang, new Set())
      )
    })
}
