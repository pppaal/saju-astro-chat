/**
 * 두 사람 상담의 계산 원본 표 — 저마다의 표는 한 사람 표(rawTables)와 같은 꼴이고, 여기에는 두 사람 사이의 표가
 * 있다: 서로의 일간에게 상대의 글자가 무슨 십신인지, 어느 글자가 만나는지, 두 차트 사이의 각도, 서로의 하우스.
 *
 * 값만 적는다 — 잘 맞는다거나 안 맞는다는 말은 없다. 짝으로 읽을 사이인지는 readsAsCouple 이 정한다:
 * 아니면 짝과 결혼에만 관한 신살이 없고, 한 사람이라도 만 18세 미만이면 도화도 두 사람 모두에게 없다. 시계는
 * 하나(zoneOf). 글에는 이름이 없고 이름 자리({A} · {B})만 있다(withCoupleNames). 순수: '지금'은 opts.now 로만.
 */
import { calculateSynastry } from '@/lib/astrology/foundation/synastry'
import {
  headLines,
  NAME,
  readsAsCouple,
  sharedTrios,
  todayLine,
  zoneOf,
  type CoupleInput,
  type CoupleOptions,
  type Who,
} from '@/lib/compatibility/coupleSheet'
import { BANG_HAP } from '@/lib/compatibility/sajuSynastryData'
import { evidenceBirthTables } from '@/lib/destiny/evidence'
import { ymdInTz } from '@/lib/destiny/fullDate'
import type { AgePeople, TimeText } from '@/lib/destiny/lifeYearQuery'
import { periodRelations } from '@/lib/destiny/periodFacts'
import {
  countedLines,
  extraTables,
  loadForExtras,
  NO_EXTRAS,
  wantedFor,
  wantsNoTable,
  type RawExtras,
  type WantedTables,
} from '@/lib/destiny/rawTables/extras'
import {
  calendarSpans,
  contactSpan,
  hasHouses,
  loadRawPerson,
  type RawPerson,
} from '@/lib/destiny/rawTables/load'
import { extraNeeds } from '@/lib/destiny/rawTables/manifest'
import {
  birthTables,
  sheetOf,
  todayTables,
  unknownLines,
  written,
  type RawTable,
  type RawTables,
  type Rows,
} from '@/lib/destiny/rawTables/person'
import {
  aspectName,
  bodyName,
  elementNameOfKo,
  isRawAspect,
  isRawBody,
  L,
  letterLegend,
  NONE,
  pillarName,
  relationName,
  tenGodName,
} from '@/lib/destiny/rawTables/words'
import { wholeExtras } from '@/lib/destiny/rawTables/whole'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { extrasBlock } from '@/lib/destiny/sheetExtras'
import { sheetLine, sheetYoung, type SheetPerson, type SheetView } from '@/lib/destiny/sheetRows'
import { mainStem, SHEET_PILLARS, type SheetLang, type SheetPillar } from '@/lib/destiny/sheetWords'

/** 두 사람이라 표가 둘씩이다 — 해는 10년 전부터 30년 뒤, 달은 내년 12월, 날은 14일까지. */
const YEARS = { back: 10, ahead: 30 }
const CALENDAR = { monthsThrough: 1, days: 14 }

export interface CoupleRaw {
  a: RawPerson
  b: RawPerson
  /** 한 사람이라도 만 18세 미만인가. */
  young: boolean
  today: string
}

export const personOptions = (input: CoupleInput, opts: CoupleOptions) => {
  const timeZone = zoneOf(input, opts)
  const love = readsAsCouple(input, opts)
  const { now, sources, ziwei, evidence } = opts
  return { now, sources, love, viewerTimeZone: timeZone, timeZone, ziwei, evidence }
}
/** 저마다의 표의 범위 — 목록(coupleManifest)도 이것으로 센다. */
export const coupleOptions = (input: CoupleInput, opts: CoupleOptions) => ({
  ...personOptions(input, opts),
  ...CALENDAR,
  years: YEARS,
  onlyNow: true,
})

export async function loadCoupleRaw(input: CoupleInput, opts: CoupleOptions): Promise<CoupleRaw> {
  const own = coupleOptions(input, opts)
  const [a, b] = await Promise.all([input.a, input.b].map((person) => loadRawPerson(person, own)))
  return {
    a,
    b,
    young: a.view.who.young || b.view.who.young,
    today: ymdInTz(opts.now, own.timeZone),
  }
}

/** birth 부분에서 '지금'에 기대는 것 — 해마다 표의 범위(올해), 만 18세 미만인 사람, 짝으로 읽는지. */
export function coupleRawBirthStamp(
  input: CoupleInput,
  opts: Omit<CoupleOptions, 'sources'>
): string {
  const viewerTimeZone = zoneOf(input, opts)
  const { now } = opts
  const young = [input.a, input.b].map((x) => (sheetYoung(x, { now, viewerTimeZone }) ? 'y' : 'n'))
  const love = readsAsCouple(input, opts) ? 'l' : 'n'
  return `${ymdInTz(now, viewerTimeZone).slice(0, 4)}.${young.join('')}.${love}`
}

// ─── 두 사람 사이 ────────────────────────────────────────────────────────────────────────

const lettersOf = (v: SheetView) => {
  const { pillars } = v.saju!.facts
  return SHEET_PILLARS.flatMap((k) => {
    const x = pillars[k]
    return x ? [{ k, stem: x.stem, branch: x.branch }] : []
  })
}
const placed = (ks: Iterable<SheetPillar>, char: string, lang: SheetLang) => {
  const at = new Set(ks)
  return `${SHEET_PILLARS.filter((k) => at.has(k))
    .map((k) => pillarName(k, lang))
    .join('·')} ${char}`
}

/** 한 사람의 일간에게 상대의 기둥이 무엇인가. */
function godsLine(me: Who, mine: SheetView, theirs: SheetView, lang: SheetLang): string {
  const self = mine.saju!.facts.dayMaster.name
  const god = (stem: string) => tenGodName(sibsinOf(self, stem), lang)
  const other = NAME[me === 'A' ? 'B' : 'A']
  const cells = lettersOf(theirs).map(
    ({ k, stem, branch }) =>
      `${pillarName(k, lang)} ${stem}${branch} ${god(stem)}/${god(mainStem(branch))}`
  )
  return `${L(lang, `${other}'s pillars for ${NAME[me]}'s Day Master ${self}`, `${NAME[me]}의 일간 ${self}에게 ${other}의 기둥`)}: ${cells.join(', ')}`
}

/** 두 사람의 글자 하나씩이 만나는 일 — 같은 두 글자는 자리를 모아 한 번. */
export interface MeetingPair {
  mine: string
  theirs: string
  /** 그 글자가 있는 기둥 — 첫 사람의 것, 둘째 사람의 것. */
  at: [SheetPillar[], SheetPillar[]]
  kinds: Set<string>
}
/** 둘이 함께 채우는 세 글자. */
export type MeetingTrio = ReturnType<typeof sharedTrios>[number] & { kind: string }

export function meetingsOf(
  a: SheetView,
  b: SheetView
): { pairs: MeetingPair[]; trios: MeetingTrio[] } {
  const trios = sharedTrios({ a, b })
  const seasons = sharedTrios({ a, b }, BANG_HAP)
  const whole = new Set<string>(['지지삼합', '지지방합', '공망'])
  const pairs = new Map<string, MeetingPair>()
  for (const { k, stem, branch } of lettersOf(b))
    for (const r of periodRelations(a.saju!.natal, stem, branch)) {
      if (whole.has(r.kind)) continue
      // 다 모인 세 글자는 따로 적는다.
      if (r.kind === '반합' && trios.some((t) => t.branches.includes(r.luckChar))) continue
      const key = r.natalChar + r.luckChar
      const hit = pairs.get(key) ?? {
        mine: r.natalChar,
        theirs: r.luckChar,
        at: [[], []],
        kinds: new Set(),
      }
      hit.at[0].push(r.natalPillar)
      hit.at[1].push(k)
      hit.kinds.add(r.kind)
      pairs.set(key, hit)
    }
  return {
    pairs: [...pairs.values()],
    trios: [
      ...trios.map((t) => ({ ...t, kind: '지지삼합' })),
      ...seasons.map((t) => ({ ...t, kind: '지지방합' })),
    ],
  }
}

/** '연 寅 - 월·일 申 충·형' 의 두 자리 — '연 寅', '월·일 申'. */
export const meetingPlaces = ({ mine, theirs, at }: MeetingPair, lang: SheetLang) =>
  [placed(at[0], mine, lang), placed(at[1], theirs, lang)] as const

/** '寅午戌 삼합(화): {A} 연 寅 + {B} 일 午, 월 戌'. */
export function trioText({ branches, element, kind, a, b }: MeetingTrio, lang: SheetLang): string {
  const own = (xs: typeof a) => xs.map(({ x, at }) => placed(at, x, lang)).join(', ')
  const name = `${branches.join('')} ${relationName(kind, lang)}`
  return `${name}${L(lang, ' ', '')}(${elementNameOfKo(element, lang)}): ${NAME.A} ${own(a)} + ${NAME.B} ${own(b)}`
}

function meetingLines(a: SheetView, b: SheetView, lang: SheetLang): string[] {
  const { pairs, trios } = meetingsOf(a, b)
  const met = pairs.map(
    (m) =>
      `${meetingPlaces(m, lang).join(' - ')} ${[...new Set([...m.kinds].map((x) => relationName(x, lang)))].join('·')}`
  )
  const full = trios.map((t) => trioText(t, lang))
  return [
    `${L(lang, `${NAME.A}'s letters - ${NAME.B}'s letters that meet`, `${NAME.A}의 글자 - 만나는 ${NAME.B}의 글자`)}: ${met.join(', ') || NONE}`,
    ...(full.length
      ? [
          `${L(lang, 'Three letters the two complete together', '둘이 함께 채우는 세 글자')}: ${full.join(' / ')}`,
        ]
      : []),
  ]
}

function betweenSaju({ a, b }: CoupleRaw, lang: SheetLang): string[] {
  if (!a.view.saju || !b.view.saju) return []
  return [
    L(
      lang,
      "[BETWEEN THE TWO, SAJU] the other's pillar and its ten gods (stem/branch); letters that meet",
      '[두 사람 사이, 사주] 상대의 기둥과 십신(천간/지지), 서로 만나는 글자'
    ),
    ...sheetLine('gods of B', () => godsLine('A', a.view, b.view, lang)),
    ...sheetLine('gods of A', () => godsLine('B', b.view, a.view, lang)),
    ...sheetLine('meeting letters', () => meetingLines(a.view, b.view, lang)),
  ]
}

/** 두 차트 사이 — 가까운 각부터, 그리고 서로의 하우스에 드는 행성. 하늘이 한쪽이라도 없으면 null. */
export function skyBetween({ a, b }: Record<'a' | 'b', { view: SheetView }>) {
  const [mine, theirs] = [a.view.sky, b.view.sky]
  if (!mine || !theirs) return null
  const syn = calculateSynastry({ chartA: mine._chart, chartB: theirs._chart })
  // 시간을 모르면 달이, 시간이나 곳을 모르면 상승점과 중천점이 없다.
  const known = (v: SheetView) => (name: string) =>
    isRawBody(name) &&
    !(name === 'Moon' && v.person.birthTimeUnknown) &&
    !((name === 'Ascendant' || name === 'MC') && !hasHouses(v))
  const [hasA, hasB] = [known(a.view), known(b.view)]
  const inHouses = (
    home: SheetView,
    has: (name: string) => boolean,
    overlays: typeof syn.houseOverlaysAtoB
  ) => (hasHouses(home) ? overlays.filter((x) => has(x.planet) && x.inHouse > 0) : null)
  return {
    aspects: syn.aspects
      .filter((x) => isRawAspect(x.type) && hasA(x.from.name) && hasB(x.to.name))
      .sort((p, q) => p.orb - q.orb),
    /** 누구의 행성이 상대의 하우스 어디에 드나 — 상대의 시간이나 곳을 모르면 null. */
    guests: {
      A: inHouses(b.view, hasA, syn.houseOverlaysAtoB),
      B: inHouses(a.view, hasB, syn.houseOverlaysBtoA),
    },
  }
}

function betweenSky(raw: CoupleRaw, lang: SheetLang): string[] {
  const between = skyBetween(raw)
  if (!between) return []
  const aspects = between.aspects.flatMap((x) =>
    sheetLine(
      'aspect between',
      () =>
        `${bodyName(x.from.name, lang)}-${bodyName(x.to.name, lang)} ${aspectName(x.type, lang)} ${x.orb.toFixed(1)}`
    )
  )
  const inHouses = (guest: Who) => {
    const rows = between.guests[guest]
    if (!rows) return ''
    const cells = rows.map((x) => `${bodyName(x.planet, lang)} ${x.inHouse}`)
    const host = NAME[guest === 'A' ? 'B' : 'A']
    return `${L(lang, `${NAME[guest]}'s planets in ${host}'s houses`, `${NAME[guest]}의 행성이 드는 ${host}의 하우스`)}: ${cells.join(', ')}`
  }
  return [
    L(
      lang,
      `[BETWEEN THE TWO, WESTERN ASTROLOGY] ${NAME.A}'s planet-${NAME.B}'s planet, aspect, degrees from exact (smaller is stronger)`,
      `[두 사람 사이, 서양 점성술] ${NAME.A}의 행성-${NAME.B}의 행성 각도, 정확한 각에서 벗어난 도수(작을수록 강함)`
    ),
    aspects.join(', ') || NONE,
    ...sheetLine('houses of B', () => inHouses('A')),
    ...sheetLine('houses of A', () => inHouses('B')),
  ]
}

// ─── 글 ──────────────────────────────────────────────────────────────────────────────

/** 표의 머리에 누구의 것인지 — '[{A}: 대운] …'. */
const named = (who: Who, text: string) => text.replace(/^\[/, `[${NAME[who]}: `)

/** 표를 쓸 때의 한 사람 — 한 사람이라도 어리면 도화는 두 사람 모두에게 없다. */
const shownTo = <T extends { view: SheetView }>(raw: T, young: boolean): T => ({
  ...raw,
  view: { ...raw.view, who: { ...raw.view.who, young } },
})

export function writeCoupleRaw(raw: CoupleRaw, lang: SheetLang): RawTables {
  const { young, today } = raw
  const two = { a: raw.a.view, b: raw.b.view }
  const people = [
    ['A', shownTo(raw.a, young)],
    ['B', { ...shownTo(raw.b, young), second: true as const }],
  ] as const
  const perPerson = (
    part: RawTable['part'],
    tables: (one: RawPerson, lang: SheetLang) => Rows[]
  ): RawTable[] =>
    people.flatMap(([who, one]) =>
      written(part, tables(one, lang)).map((t) => ({
        ...t,
        name: `${who} ${t.name}`,
        text: named(who, t.text),
      }))
    )
  const unknown = people.flatMap(([who, one]) =>
    unknownLines(one, lang).map((line) => `${NAME[who]}: ${line}`)
  )
  return sheetOf([
    ...written('birth', [
      ['head', () => [...headLines(two, lang), ...unknown]],
      ['legend', () => (two.a.saju || two.b.saju ? letterLegend(lang, young) : [])],
    ]),
    ...perPerson('birth', birthTables),
    ...perPerson('birth', evidenceBirthTables),
    ...written('birth', [
      ['between saju', () => betweenSaju(raw, lang)],
      ['between sky', () => betweenSky(raw, lang)],
    ]),
    ...written('today', [['today', () => [todayLine({ ...two, today }, lang)]]]),
    ...perPerson('today', todayTables),
  ])
}

/** 두 사람의 표 전부. 이름 자리는 꺼낸 뒤에 withCoupleNames 로 채운다. */
export async function buildCoupleRawTables(
  input: CoupleInput,
  opts: CoupleOptions & { lang: SheetLang }
): Promise<RawTables> {
  return writeCoupleRaw(await loadCoupleRaw(input, opts), opts.lang)
}

interface CoupleExtrasOptions extends CoupleOptions {
  texts: readonly TimeText[]
  /** 묻는 사람(A)과 상대(B)의 이름. */
  names?: ReadonlyArray<string | null | undefined>
  lang: SheetLang
}

/** 물은 해를 셀 사람들 — 둘 다 태어난 뒤의 해만. 나이는 저마다의 태어난 해로 센다(A 가 묻는 사람이다). */
export function coupleBirths(
  { a, b }: CoupleInput,
  names?: CoupleExtrasOptions['names']
): { birthYear: number; ages: AgePeople } {
  const [self, partner] = [a, b].map((p) => Number(p.birthDate.slice(0, 4)))
  const bySex =
    a.sex === 'male' && b.sex === 'female'
      ? { he: self, she: partner }
      : a.sex === 'female' && b.sex === 'male'
        ? { he: partner, she: self }
        : undefined
  const partnerNames = names?.[1] ? [names[1]] : []
  return { birthYear: Math.max(self, partner), ages: { self, partner, partnerNames, bySex } }
}

/** 이번 질문에 무엇이 덧붙나 — 하나도 없으면 null. */
export function coupleWanted(
  input: CoupleInput,
  opts: Omit<CoupleExtrasOptions, 'lang'>
): WantedTables | null {
  const { texts, names, sources } = opts
  const timeZone = zoneOf(input, opts)
  const today = ymdInTz(opts.now, timeZone)
  const thisYear = Number(today.slice(0, 4))
  return wantedFor(
    texts,
    {
      today,
      timeZone,
      years: { from: thisYear - YEARS.back, through: thisYear + YEARS.ahead },
      ...calendarSpans(today, { ...CALENDAR, evidence: opts.evidence }),
      contacts: contactSpan(today, opts.evidence),
    },
    {
      ...coupleBirths(input, names),
      names,
      sources,
      evidence: opts.evidence,
    }
  )
}

/** 이번 질문에 덧붙는 표 — 없으면 ''. 이름 자리는 마찬가지로 나중에 채운다(missing 의 것도). */
export async function buildCoupleRawExtras(
  input: CoupleInput,
  opts: CoupleExtrasOptions
): Promise<RawExtras> {
  const { lang, sources } = opts
  const own = personOptions(input, opts)
  const today = ymdInTz(opts.now, own.timeZone)
  const wanted = coupleWanted(input, opts)
  if (!wanted) return NO_EXTRAS
  const counted = countedLines(wanted, lang)
  if (wantsNoTable(wanted)) return { text: extrasBlock(counted, lang), missing: [] }
  const people = [
    ['A', input.a],
    ['B', input.b],
  ] as const
  const { tables, missing } = await wholeExtras({
    people: [input.a, input.b],
    lang,
    sources,
    needs: people.flatMap(([who, p]) => extraNeeds(p, wanted, { lang, sources, today }, who)),
    make: async () => {
      const both = await Promise.all(
        people.map(async ([who, p]) => [who, await loadForExtras(p, own, wanted, today)] as const)
      )
      const young = both.some(([, one]) => one.view.who.young)
      const out: string[] = []
      for (const [who, one] of both)
        for (const text of await extraTables(shownTo(one, young), wanted, lang))
          out.push(named(who, text))
      return out
    },
  })
  return { text: extrasBlock([...counted, ...(tables ? [tables] : [])], lang), missing }
}
