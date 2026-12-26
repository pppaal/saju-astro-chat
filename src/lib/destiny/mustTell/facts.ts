/**
 * 상담 메모(mustTell)의 사실 — 표(rawTables)와 같은 계산에서 읽어 한 줄짜리 글로 적는다. 새로 계산하는 것은 글자
 * 수뿐이고, 사실은 모두 같은 요청의 표에 있다(tests/accuracy/mustTell.real.node.test.ts 가 하나하나 찾아본다).
 *
 * 사실마다 차례(order)가 있다: 한 주제는 사주 둘, 점성 둘까지만 싣고 차례가 앞선 것이 이긴다(Book.take). 한 번 쓴
 * 사실은 다시 쓰지 않는다. 태어난 시간이나 곳, 성별을 몰라서 말할 수 없는 것은 null 이다.
 */
import type { ProfectionResult } from '@/lib/astrology/foundation/profections'
import { formatLongitude } from '@/lib/astrology/foundation/utils'
import { civilBirthdayIn } from '@/lib/destiny/fullDate'
import { milestoneName, type LifeCycle, type LifeMilestone } from '@/lib/destiny/lifeMap'
import { LiveDays } from '@/lib/destiny/mustTell/liveDays'
import { both, groupName, GROUPS, monthText, type Group } from '@/lib/destiny/mustTell/text'
import { natalBalanceStability, natalPillarStability } from '@/lib/destiny/natalStability'
import {
  contactsIn,
  contactSpan,
  hasHouses,
  lordAges,
  lordsAt,
  wholeLife,
  withZiwei,
} from '@/lib/destiny/rawTables/load'
import {
  ageOn,
  hiddenElement,
  natalMeetings,
  natalMeetingText,
  starsByPillar,
  type NatalMeeting,
} from '@/lib/destiny/rawTables/saju'
import { ziweiChartOf } from '@/lib/destiny/rawTables/ziwei'
import {
  aspectName,
  bodyName,
  elementName,
  elementNameOfKo,
  houseName,
  isRawAspect,
  L,
  letterName,
  pairName,
  pillarName,
  starName,
  strengthName,
  structureName,
  tenGodName,
} from '@/lib/destiny/rawTables/words'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import {
  loadSheetView,
  type SheetOptions,
  type SheetPerson,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import {
  elementOf,
  mainStem,
  SHEET_ELEMENTS,
  SHEET_PILLARS,
  signWords,
  type SheetLang,
  type SheetPillar,
} from '@/lib/destiny/sheetWords'
import type { ExactHit } from '@/lib/destiny/skyScan'
import type { ZiweiChart } from '@/lib/ziwei'

// ─── 한 사람의 재료 ──────────────────────────────────────────────────────────────────────

export interface TellPerson {
  view: SheetView
  /** 달과 날을 세는 시간대 — 표와 같다. */
  timeZone: string
  /** 두 사람일 때의 이름 자리('{A}'), 한 사람이면 ''. */
  name: string
  /** 오늘의 만 나이. */
  age: number
  lords: ProfectionResult[]
  /** 오늘부터 세 해 동안 목성과 토성이 출생 행성에 정확히 닿는 날. */
  contacts: ExactHit[]
  /** 태어난 시간을 모르고 그날 안에 바뀌는 기둥(연, 월) — 거기에 기대는 것은 말하지 않는다. */
  shaky: SheetPillar[]
  /** 용신이 태어난 시간에 기대지 않는가. */
  helpfulKnown: boolean
  /** 오늘부터 세 해 동안 느린 행성 다섯이 정확히 닿는 날 — 긴 메모만 쓴다. 짧은 메모면 비어 있다. */
  exact: ExactHit[]
  /** 자미두수 명반 — 긴 메모에서, 표에 실렸을 때만. */
  ziwei: ZiweiChart | null
  /** 긴 메모인가. */
  long: boolean
  /** 이 사람의 달력이 하루하루를 부르는 말 — 긴 메모만, 고를 날을 적을 때 쓴다(singleDays.ts). */
  live: LiveDays | null
}

/** 짝을 뜻하는 글자가 오는 해를 이만큼 앞까지 본다. */
const PARTNER_YEARS = 5
/** 긴 메모가 해마다 적는 앞날(longYears.ts). */
export const YEARS_AHEAD = 10
/** 올해의 오행이 몇 해째인지 셀 만큼 — 한 오행은 많아야 네 해를 잇는다. */
const YEARS_BACK = 3

/** 메모에 드는 것만 계산한다 — 프로그레션과 솔라 리턴은 없다. years 는 질문이 짚은 해. */
export async function loadTellPerson(
  person: SheetPerson,
  opts: Omit<SheetOptions, 'years'> & {
    timeZone?: string
    years?: readonly number[]
    name?: string
    /** 긴 메모인가(long.ts). */
    long?: boolean
    /** 자미두수 표가 실렸나 — 긴 메모에서만 읽는다. */
    ziwei?: boolean
  }
): Promise<TellPerson> {
  const thisYear = opts.now.getUTCFullYear()
  const named = opts.years ?? []
  const view = await loadSheetView(person, {
    ...opts,
    years: {
      back: Math.max(opts.long ? YEARS_BACK : 1, ...named.map((y) => thisYear - y + 1)),
      ahead: Math.max(
        (opts.long ? YEARS_AHEAD : PARTNER_YEARS) + 1,
        ...named.map((y) => y - thisYear + 1)
      ),
    },
  })
  const { today } = view
  const age = Math.max(0, ageOn(person.birthDate, today))
  const { birthDate, longitude, birthTimeUnknown } = person
  const birth = { birthDate, longitude, timeZone: person.timeZone, gender: person.sex ?? 'male' }
  const timeZone = opts.timeZone ?? person.timeZone
  const exact = contactsIn({ view, timeZone }, contactSpan(today)).filter((h) =>
    isRawAspect(h.aspect)
  )
  return {
    view,
    timeZone,
    name: opts.name ?? '',
    age,
    lords: lordsAt(view, lordAges(age)),
    contacts: exact.filter((h) => h.body === 'Jupiter' || h.body === 'Saturn'),
    exact: opts.long ? exact : [],
    ziwei: opts.long && withZiwei(opts) ? ziweiChartOf(person) : null,
    long: !!opts.long,
    live: opts.long
      ? new LiveDays(person, { now: opts.now, dayZone: opts.viewerTimeZone ?? person.timeZone })
      : null,
    shaky:
      birthTimeUnknown && view.saju
        ? natalPillarStability(birth).pillars.flatMap((x) => (x.pillar === 'day' ? [] : [x.pillar]))
        : [],
    helpfulKnown: !birthTimeUnknown || natalBalanceStability(birth).stable,
  }
}

/** 대운 표에 있는 대운 — 표는 만 90세쯤에서 끝난다. 월주나 연주가 그날 바뀌면 대운도 달라서 없다. */
export const cyclesOf = ({ view, shaky }: TellPerson): LifeCycle[] => {
  if (shaky.length) return []
  const last = Number(view.today.slice(0, 4)) + wholeLife(view.person, view.today).ahead
  return view.saju && view.person.sex
    ? (view.map?.cycles ?? []).filter((c) => Number(c.from.slice(0, 4)) <= last)
    : []
}
/** 그날의 대운 — 성별을 모르거나 첫 대운 전이면 없다. */
export const cycleOn = (p: TellPerson, ymd: string): LifeCycle | undefined =>
  cyclesOf(p).find((c) => c.from <= ymd && ymd <= c.through)
/** 입춘(2월 4일)부터 새 해로 치는 사주의 해. */
export const sajuYearOf = (ymd: string): number =>
  Number(ymd.slice(0, 4)) - (ymd.slice(5) >= '02-04' ? 0 : 1)
/** 그 사주 해의 간지. */
export function yearPair({ view }: TellPerson, year: number) {
  const y = view.saju ? view.map?.years.find((x) => x.year === year) : undefined
  return y?.stem && y.branch ? { stem: y.stem, branch: y.branch } : null
}
/** 짝을 뜻하는 십신 묶음 — 여자는 관성, 남자는 재성. 모르거나 어리면 없다. */
export const partnerGroup = ({ view }: TellPerson): Group | null =>
  view.who.young || !view.person.sex ? null : view.person.sex === 'female' ? 'officer' : 'wealth'
/** 천간과 지지 본기의 십신. */
export const godsOf = (p: TellPerson, x: { stem: string; branch: string }): [string, string] => {
  const day = p.view.saju!.facts.pillars.day!.stem
  return [sibsinOf(day, x.stem), sibsinOf(day, mainStem(x.branch))]
}

// ─── 사실 하나와 그 차례 ─────────────────────────────────────────────────────────────────

export interface Fact {
  /** 작을수록 먼저. */
  order: number
  key: string
  text: string
  /** 제 줄이 있는 행성 — 하우스의 괄호에 되풀이하지 않는다. */
  planet?: string
}
type Maybe = Fact | null

export const SAJU = { day: 1, month: 2, group: 3, meeting: 4, side: 5, helpful: 6, time: 7 }
export const SKY = {
  light: 1,
  fullHouse: 2,
  planet: 3,
  contact: 4,
  emptyHouse: 5,
  second: 6,
  time: 7,
}

/** 이 메모와 앞 질문의 메모가 이미 쓴 사실. */
export class Book {
  readonly used: Set<string>
  private readonly planets = new Set<string>()
  constructor(before: Iterable<string> = []) {
    this.used = new Set(before)
  }
  has = (name: string, planet: string) => this.planets.has(`${name} ${planet}`)
  /** 차례가 앞선 것부터 n 개까지 — 한 번 쓴 것은 건너뛴다. */
  take(facts: readonly Maybe[], n = 2): string[] {
    const fresh = facts
      .filter((f): f is Fact => !!f && !this.used.has(f.key))
      .sort((a, b) => a.order - b.order)
      .slice(0, n)
    for (const f of fresh) {
      this.used.add(f.key)
      if (f.planet) this.planets.add(f.planet)
    }
    return fresh.map((f) => f.text)
  }
}

/** 사람이 살면서 겪는 순서가 아니라 힘의 순서 — 월, 일, 시, 연. */
const PILLAR_WEIGHT: readonly SheetPillar[] = ['month', 'day', 'time', 'year']
/** 관계의 차례 — 합이 먼저. 파는 고르는 때를 셀 때만 쓴다. */
const MEETING_ORDER = [
  ['천간합'],
  ['지지육합'],
  ['지지삼합', '지지방합'],
  ['반합'],
  ['천간충', '지지충'],
  ['지지형'],
  ['원진'],
  ['지지해'],
  ['지지파'],
]
export const meetingRank = (kind: string) => MEETING_ORDER.findIndex((ks) => ks.includes(kind))
export const isJoining = (kind: string) => meetingRank(kind) >= 0 && meetingRank(kind) <= 3

/** 이 순서로 적는다 — 하우스에 든 행성도 이 순서로 둘까지. */
export const PLANETS = 'Sun Moon Mercury Venus Mars Jupiter Saturn Uranus Neptune Pluto'.split(' ')
const HARD: readonly string[] = ['square', 'opposition']
export const isHard = (aspect: string) => HARD.includes(aspect)
export const isSoft = (aspect: string) => ['conjunction', 'sextile', 'trine'].includes(aspect)

/** 작은 별 — 이 차례로 셋까지. 나머지는 '이 밖에도 있음'이라고만 한다. */
const KIND_STARS =
  '천을귀인 천덕귀인 월덕귀인 태극귀인 문창 문곡 학당귀인 천주귀인 암록 금여성'.split(' ')
export const STUDY_STARS = ['문창', '문곡', '학당귀인']

/** 한 사람의 사실을 적는 말들. */
export function tellFacts(p: TellPerson, lang: SheetLang) {
  const { view, name } = p
  const { saju, sky, person, today } = view
  const noTime = person.birthTimeUnknown
  const fact = (order: number, key: string, text: string, planet?: string): Fact => ({
    order,
    key: `${name} ${key}`,
    text,
    ...(planet ? { planet: `${name} ${planet}` } : {}),
  })
  const god = (ko: string) => tenGodName(ko, lang)

  // ─── 사주 ───────────────────────────────────────────────────────────────────────────
  const at = (k: SheetPillar) => saju?.facts.pillars[k] ?? null
  const known = SHEET_PILLARS.flatMap((k) => {
    const x = at(k)
    return x ? [{ k, stem: x.stem, branch: x.branch, hidden: x.jijanggan }] : []
  })
  const pair = (x: { stem: string; branch: string }) => pairName(x.stem, x.branch, lang, true)
  const gods = (x: { stem: string; branch: string }) => godsOf(p, x).map(god).join('/')
  /** '월주 庚午(경오) 편관/상관'. */
  const pillar = (order: number, k: 'year' | 'month'): Maybe => {
    const x = at(k)
    return x && !p.shaky.includes(k)
      ? fact(
          order,
          `pillar:${k}`,
          `${pillarName(k, lang)}${L(lang, ' pillar', '주')} ${pair(x)} ${gods(x)}`
        )
      : null
  }
  /** 태어난 시간을 모르면 아는 세 기둥에서만 센다. */
  const three = noTime ? L(lang, ' in the three known pillars', '세 기둥에 ') : ''
  const inThree = (text: string) => (lang === 'ko' ? `${three}${text}` : `${text}${three}`)

  /** 보이는 글자의 수, 없으면 가장 무거운 기둥에 숨은 글자, 그것도 없으면 없다고. */
  function group(g: Group): Maybe {
    if (!saju || p.shaky.length) return null
    const names: readonly string[] = GROUPS[g]
    const seen = known.flatMap((x) => {
      const [up, down] = godsOf(p, x)
      return (x.k === 'day' ? [down] : [up, down]).filter((s) => names.includes(s))
    })
    const make = (text: string) => fact(SAJU.group, `group:${g}`, inThree(text))
    const label = groupName(g, lang)
    if (seen.length) {
      const each = names.filter((s) => seen.includes(s))
      const split = each.map((s) =>
        each.length > 1 ? `${god(s)} ${seen.filter((x) => x === s).length}` : god(s)
      )
      const n = seen.length
      return make(
        L(
          lang,
          `${label}${n > 1 ? 's' : ''} ${n} (${split.join('·')})`,
          `${label} ${n}개(${split.join('·')})`
        )
      )
    }
    const under = PILLAR_WEIGHT.flatMap((k) =>
      known
        .filter((x) => x.k === k)
        .flatMap((x) =>
          x.hidden.map((stem) => ({ k, stem, god: godsOf(p, { stem, branch: x.branch })[0] }))
        )
    ).find((x) => names.includes(x.god))
    return make(
      under
        ? L(
            lang,
            `${label} only hidden: ${under.stem} ${god(under.god)} in the ${pillarName(under.k, lang)} pillar`,
            `${label} 지장간에만 ${pillarName(under.k, lang)}주 ${under.stem} ${god(under.god)}`
          )
        : L(lang, `no ${label}`, `${label} 글자 없음`)
    )
  }

  /** 원국에서 일주와 만나는 글자 — 월, 시, 연 차례, 지지가 천간보다 먼저. 파는 뺀다. */
  function dayMeetings(): Fact[] {
    if (!saju) return []
    const other = (m: NatalMeeting) =>
      Math.min(...m.at.filter((k) => k !== 'day').map((k) => PILLAR_WEIGHT.indexOf(k)))
    const stem = (m: NatalMeeting) => (m.kind.startsWith('천간') ? 1 : 0)
    return natalMeetings(view)
      .filter(
        (m) =>
          m.at.includes('day') &&
          m.at.length > 1 &&
          m.kind !== '지지파' &&
          meetingRank(m.kind) >= 0 &&
          !m.at.some((k) => p.shaky.includes(k))
      )
      .sort(
        (a, b) =>
          other(a) - other(b) || stem(a) - stem(b) || meetingRank(a.kind) - meetingRank(b.kind)
      )
      .map((m) => {
        const text = natalMeetingText(m, lang)
        return fact(SAJU.meeting, `meeting:${m.at.join('')}${m.letters}${m.kind}`, text)
      })
  }

  /** 작은 별의 줄 — 원국에 적힌 신살이 더 있으면 더 있다고 한다. 연주나 월주가 그날 바뀌면 별도 달라서 없다. */
  function stars(book: Book, only: readonly string[] = KIND_STARS): string[] {
    if (!saju || p.shaky.length) return []
    const by = starsByPillar(view)
    const all = new Set(Object.values(by).flat())
    const rows = only
      .filter((s) => all.has(s))
      .map((s) => {
        const where = SHEET_PILLARS.filter((k) => by[k]?.includes(s)).map(
          (k) => `${pillarName(k, lang)}${L(lang, ' pillar', '주')}`
        )
        return fact(
          SAJU.side,
          `star:${s}`,
          `${starName(s, lang)}${L(lang, ' ', '')}(${both(where, lang)})`
        )
      })
    const named = book.take(rows, 3)
    return named.length && all.size > named.length
      ? [...named, L(lang, 'among others', '이 밖에도 있음')]
      : named
  }

  /** '지금 대운 2019년 8월~2029년 8월 …' — 태어난 시간을 모르면 두 달까지 다를 수 있어 해만. */
  function cycle(c: LifeCycle | undefined, which: 'now' | 'next' | 'then'): Maybe {
    if (!c) return null
    const label = {
      now: L(lang, 'ten-year cycle now', '지금 대운'),
      next: L(lang, 'next ten-year cycle', '다음 대운'),
      then: L(lang, 'ten-year cycle', '대운'),
    }[which]
    const when = (ymd: string) =>
      noTime ? L(lang, `around ${ymd.slice(0, 4)}`, `${ymd.slice(0, 4)}년쯤`) : monthText(ymd, lang)
    const span = `${when(c.from)}${L(lang, ' to ', '~')}${when(c.through)}`
    return fact(SAJU.time, `cycle:${c.from}`, `${label} ${span} ${pair(c)} ${gods(c)}`)
  }
  const current = cycleOn(p, today)

  // ─── 하늘 ───────────────────────────────────────────────────────────────────────────
  const housed = hasHouses(view)
  const signOf = (longitude: number) => signWords(formatLongitude(longitude).sign, lang)
  const inSign = (sign: string) => L(lang, ` in ${sign}`, ` ${sign}`)
  const planetAt = (planet: string) => sky?._natalRaw.planets.find((x) => x.name === planet)

  /** 별자리 — 그날 안에 바뀌면 표에 적힌 대로: 둘 다이거나, 뒤의 것과 거기 드는 시각. */
  function signText(body: string, longitude: number): string {
    const sign = signOf(longitude)
    const turn = sky!.natal.signChanges?.[body]
    if (!turn) return sign
    const [from, to] = [signWords(turn.from, lang), signWords(turn.to, lang)]
    // 달은 표가 그날의 처음과 끝을 적고, 다른 행성은 정오의 자리를 적는다.
    return body === 'Moon' || sign === from
      ? L(lang, `${from} or ${to}`, `${from}나 ${to}`)
      : L(lang, `${to} (from ${turn.at} that day)`, `${to}(그날 ${turn.at}부터)`)
  }
  /** '태양 게자리 5하우스'. */
  function planet(body: string, order?: number): Maybe {
    const x = planetAt(body)
    if (!x) return null
    const sign = signText(body, x.longitude)
    const house = housed ? `${L(lang, ' in ', ' ')}${houseName(x.house, lang)}` : ''
    const light = body === 'Sun' || body === 'Moon'
    return fact(
      order ?? (light ? SKY.light : SKY.planet),
      `planet:${body}`,
      `${bodyName(body, lang)}${inSign(sign)}${house}`,
      body
    )
  }
  function angle(which: 'Ascendant' | 'MC'): Maybe {
    if (!housed) return null
    const raw = sky!._natalRaw
    const { longitude } = which === 'MC' ? raw.mc : raw.ascendant
    return fact(SKY.light, `angle:${which}`, `${bodyName(which, lang)}${inSign(signOf(longitude))}`)
  }
  const inside = (house: number, book?: Book, own: readonly string[] = []) =>
    PLANETS.filter(
      (body) => planetAt(body)?.house === house && !own.includes(body) && !book?.has(name, body)
    )
      .slice(0, 2)
      .map((body) => bodyName(body, lang))
  const guests = (names: readonly string[], n: number) =>
    L(
      lang,
      `${both(names, lang)} in ${houseName(n, lang)}`,
      `${houseName(n, lang)}에 ${both(names, lang)}`
    )
  /** 하우스가 시작하는 별자리와 거기 든 행성 둘까지 — 제 줄이 있는 행성은 뺀다. */
  function house(n: number, book: Book, own: readonly string[] = []): Maybe {
    if (!housed) return null
    const names = inside(n, book, own)
    const sign = signOf(sky!._natalRaw.houses[n - 1].cusp)
    const start = L(
      lang,
      `${houseName(n, lang)} starts in ${sign}`,
      `${houseName(n, lang)} 시작 ${sign}`
    )
    const who = names.length ? `${L(lang, ' ', '')}(${guests(names, n)})` : ''
    return fact(names.length ? SKY.fullHouse : SKY.emptyHouse, `house:${n}`, `${start}${who}`)
  }
  /** 그 하우스에 든 행성만. */
  function inHouse(n: number): Maybe {
    const names = housed ? inside(n) : []
    return names.length ? fact(SKY.fullHouse, `house:${n}`, guests(names, n)) : null
  }
  /** 출생 차트의 각 — 가장 가까운 것부터. 태어난 시간을 모르면 달은 없다. */
  function contacts(
    of: readonly string[],
    only?: { hard: boolean; ends: readonly string[] }
  ): Fact[] {
    if (!sky) return []
    return [...sky.aspects.strong, ...sky.aspects.mid]
      .filter(({ from, to, type }) => {
        const ends = [from, to]
        return (
          isRawAspect(type) &&
          !ends.includes('True Node') &&
          ends.some((x) => of.includes(x)) &&
          ends.every((x) => PLANETS.includes(x) || (housed && (x === 'Ascendant' || x === 'MC'))) &&
          !(noTime && ends.includes('Moon')) &&
          (!only || (isHard(type) === only.hard && ends.every((x) => only.ends.includes(x))))
        )
      })
      .sort((a, b) => a.orb - b.orb)
      .map(({ from, to, type }) =>
        fact(
          SKY.contact,
          `contact:${from}-${to}`,
          `${bodyName(from, lang)}-${bodyName(to, lang)} ${plainAspect(type, lang)}`
        )
      )
  }
  /** 그 나이의 생일부터 한 해의 하우스 — 만 18세 미만이면 연애(5)와 짝(7)의 해는 말하지 않는다. */
  function lord(age: number, order = SKY.time): Maybe {
    const x = p.lords.find((r) => r.age === age)
    if (!x || (view.who.young && [5, 7].includes(x.activatedHouse))) return null
    const [sign, ruler] = [signWords(x.activatedSign, lang), bodyName(x.lordOfYear, lang)]
    const n = houseName(x.activatedHouse, lang)
    return fact(
      order,
      `lord:${age}`,
      L(
        lang,
        `yearly house (profection) at age ${age} ${n} ${sign} ruled by ${ruler}`,
        `프로펙션 ${age}세 ${n} ${sign} ${ruler}`
      )
    )
  }
  /** 목성이나 토성이 태어난 자리로 돌아오는 때. */
  function returns(from: string, through: string): Fact[] {
    if (!sky) return []
    const near = (m: LifeMilestone) =>
      /^(?:jupiter|saturn)_return/.test(m.kind) && m.exact > from && m.exact <= through
    return (view.map?.milestones ?? [])
      .filter(near)
      .map((m) =>
        fact(SKY.time, `return:${m.exact}`, `${milestoneName(m, lang)} ${monthText(m.exact, lang)}`)
      )
  }

  const day = at('day')
  const thisYear = sajuYearOf(today)
  const [y, m, d] = today.split('-').map(Number)
  return {
    stem: (): Maybe =>
      day &&
      fact(
        SAJU.day,
        'stem',
        L(
          lang,
          `Day Master ${day.stem} ${letterName(day.stem, lang)}`,
          `일간 ${day.stem}(${saju!.facts.dayMaster.yinYang}${elementName(elementOf(day.stem), lang)})`
        )
      ),
    /** 신강약과 격국은 태어난 시간에 기댄다. */
    strength: (): Maybe =>
      saju?.facts.strengthLevel5 && !noTime
        ? fact(
            SAJU.day,
            'strength',
            `${L(lang, 'strength ', '')}${strengthName(saju.facts.strengthLevel5, lang)}`
          )
        : null,
    structure: (): Maybe =>
      saju?.facts.geokguk && !noTime
        ? fact(
            SAJU.month,
            'structure',
            `${L(lang, 'structure ', '')}${structureName(saju.facts.geokguk, lang)}`
          )
        : null,
    day: (): Maybe => day && fact(SAJU.day, 'day', `${L(lang, 'day pillar', '일주')} ${pair(day)}`),
    seat: (): Maybe =>
      day &&
      fact(
        SAJU.day,
        'seat',
        L(
          lang,
          `day branch ${day.branch} ${letterName(day.branch, lang)} ${god(godsOf(p, day)[1])}`,
          `일지 ${day.branch} ${god(godsOf(p, day)[1])}`
        )
      ),
    month: () => pillar(SAJU.month, 'month'),
    year: () => pillar(SAJU.side, 'year'),
    group,
    dayMeetings,
    stars,
    helpful: (): Maybe =>
      saju?.facts.yongsin && saju.natal.roles && p.helpfulKnown
        ? fact(
            SAJU.helpful,
            'helpful',
            `${L(lang, 'helpful element', '용신')} ${elementNameOfKo(saju.facts.yongsin.primaryYongsin, lang)}`
          )
        : null,
    elements: (): Maybe =>
      saju && !p.shaky.length
        ? fact(
            SAJU.helpful,
            'elements',
            `${L(lang, 'elements', '오행')} ${SHEET_ELEMENTS.map(
              (e) =>
                `${elementName(e, lang)} ${saju.facts.fiveElements[e]}${p.long ? hiddenElement(view, e, lang) : ''}`
            ).join(' ')}`
          )
        : null,
    cycleNow: () => cycle(current, 'now'),
    cycleNext: () =>
      cycle(
        cyclesOf(p).find((c) => c.from > (current?.through ?? today)),
        'next'
      ),
    /** 그해의 간지 — '세운 2027 丁未(정미) 상관/정재'. */
    yearRow: (year: number): Maybe => {
      const x = yearPair(p, year)
      return (
        x &&
        fact(
          SAJU.time,
          `year:${year}`,
          `${L(lang, 'year', '세운')} ${year} ${pairName(x.stem, x.branch, lang)} ${gods(x)}`
        )
      )
    },
    /** 그해에 지나는 대운. */
    cycleIn: (year: number): Maybe => {
      const c = cycleOn(p, sajuYearOf(today) === year ? today : `${year}-02-04`)
      return cycle(c, c === current ? 'now' : 'then')
    },
    /** 앞으로 다섯 해 가운데 짝을 뜻하는 글자가 오는 해 — 그 글자만. */
    partnerYears: (): Fact[] => {
      const g = partnerGroup(p)
      if (!g) return []
      return Array.from({ length: PARTNER_YEARS }, (_, i) => thisYear + 1 + i).flatMap((year) => {
        const x = yearPair(p, year)
        const hit = x
          ? godsOf(p, x).filter((s) => (GROUPS[g] as readonly string[]).includes(s))
          : []
        const names = [...new Set(hit)].map(god).join('/')
        return x && hit.length
          ? [
              fact(
                SAJU.time,
                `partner:${year}`,
                `${year} ${pairName(x.stem, x.branch, lang)} ${names}`
              ),
            ]
          : []
      })
    },
    /** 앞으로 다섯 해 안에 목성이 짝의 하우스를 지나는 해. 올해는 그해 끝까지 거기 있을 때만. */
    jupiterInSeven: (): Maybe => {
      const years = (housed ? (view.map?.years ?? []) : [])
        .filter(({ year, from, through, jupiter }) =>
          from > today
            ? year <= thisYear + PARTNER_YEARS && jupiter?.includes(7)
            : through >= today && jupiter?.at(-1) === 7
        )
        .map((x) => `${x.year}`)
      const [jupiter, seven] = [bodyName('Jupiter', lang), houseName(7, lang)]
      const text = L(
        lang,
        `transiting ${jupiter} in ${seven} in ${both(years, lang)}`,
        `트랜짓 ${jupiter} ${seven} ${both(years, lang)}년`
      )
      return years.length ? fact(SKY.time, 'jupiter:7', text) : null
    },
    planet,
    angle,
    house,
    inHouse,
    contacts,
    lord,
    lordNow: () => lord(p.age),
    /** 세 해 안에 7하우스에 닿는 나이 — 빈 하우스보다 먼저. */
    lordOfSeven: (): Maybe => {
      const x = p.lords.find((r) => r.activatedHouse === 7 && r.age >= p.age && r.age <= p.age + 3)
      return x ? lord(x.age, SKY.contact) : null
    },
    returnsSoon: () => returns(today, civilBirthdayIn(y + 3, m, d)),
    returnsIn: (year: number) => returns(`${year - 1}-12-31`, `${year}-12-31`),
    second: (body: string) => planet(body, SKY.second),
  }
}
export type TellFacts = ReturnType<typeof tellFacts>

/** 각의 이름 — 표의 도수('사각(90°)')는 뗀다. */
export const plainAspect = (aspect: string, lang: SheetLang) =>
  aspectName(aspect, lang).replace(/\(.*\)$/, '')
