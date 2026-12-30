/**
 * 상담 메모(mustTell)의 때 — 앞으로 세 해의 계절마다 표의 사실을 센다. 판단은 없다: 정해진 사실 하나가 한 점이고
 * 무게가 없다. 더한 것에서 뺀 것을 빼서 가장 높은 계절 둘과 가장 낮은 계절 하나를 고른다. 순수.
 *
 * 사주는 그 계절이 시작하는 날의 세운과 대운, 점성은 프로펙션과 목성·토성이 출생 자리에 정확히 닿는 날을 본다.
 */
import { addDaysYmd } from '@/lib/destiny/fullDate'
import {
  cycleOn,
  godsOf,
  isHard,
  isJoining,
  meetingRank,
  partnerGroup,
  plainAspect,
  sajuYearOf,
  tellFacts,
  yearPair,
  type TellPerson,
} from '@/lib/destiny/mustTell/facts'
import { contactPlain, meant, meetingPlain } from '@/lib/destiny/mustTell/plain'
import {
  GROUPS,
  halves,
  monthText,
  roleName,
  seasonText,
  timeLabel,
  type Group,
  type Season,
} from '@/lib/destiny/mustTell/text'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { ageOn } from '@/lib/destiny/rawTables/saju'
import {
  bodyName,
  elementName,
  L,
  pairName,
  pillarName,
  relationName,
  tenGodName,
} from '@/lib/destiny/rawTables/words'
import { elementOf, type SheetLang } from '@/lib/destiny/sheetWords'
import { BRANCH_ELEMENT_KO, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import type { LuckRelation } from '@/lib/saju/currentUnse'

export type TimesTopic = 'general' | 'wedding' | 'love' | 'money' | 'work' | 'study' | 'moving'

/** 주제마다 더 세는 것 — 십신 묶음, 프로펙션의 하우스, 태양·달·상승점 말고 더 보는 자리. */
export const RULE: Readonly<
  Record<TimesTopic, { gods?: Group | 'partner'; house?: number; more: string[]; later?: boolean }>
> = {
  general: { more: ['Venus', 'MC'] },
  // 날을 잡는 일은 지금 지나는 계절이 아니라 다음 계절부터.
  wedding: { gods: 'partner', house: 7, more: ['Venus'], later: true },
  love: { gods: 'partner', house: 7, more: ['Venus'] },
  money: { gods: 'wealth', house: 2, more: ['Venus', 'MC'] },
  work: { gods: 'officer', house: 10, more: ['Mercury', 'MC'] },
  study: { gods: 'resource', house: 9, more: ['Mercury', 'MC'] },
  moving: { house: 4, more: ['MC'], later: true },
}
const ALWAYS = ['Sun', 'Moon', 'Ascendant']
/** 줄에 적을 때의 차례. */
const TARGETS = ['Sun', 'Moon', 'Ascendant', 'MC', 'Venus', 'Mercury']

/** 센 사실 하나. */
export type Hit = { who: number } & (
  | { what: 'letter'; row: Row; char: string }
  | { what: 'day'; row: Row; meetings: LuckRelation[] }
  | { what: 'god'; row: Row }
  | { what: 'house'; age: number }
  | { what: 'sky'; body: string; aspect: string; target: string; days: string[] }
)
export type Row = 'year' | 'cycle'

export interface CountedSeason extends Season {
  plus: Hit[]
  minus: Hit[]
}
export const resultOf = (s: CountedSeason) => s.plus.length - s.minus.length

/** 지금 지나는 계절부터, 세 해 안에 다 드는 마지막 계절까지. */
export function seasonsFrom(today: string): Season[] {
  const limit = contactSpan(today).through
  const [y, m] = today.split('-').map(Number)
  let [year, month] = m < 3 ? [y - 1, 12] : [y, Math.floor(m / 3) * 3]
  const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`
  const out: Season[] = []
  for (;;) {
    const [ny, nm] = month === 12 ? [year + 1, 3] : [year, month + 3]
    const through = addDaysYmd(first(ny, nm), -1)
    if (through > limit) return out
    out.push({ year, month, from: first(year, month), through })
    ;[year, month] = [ny, nm]
  }
}

/** 한 줄의 간지에서 — 용신·희신은 더하고 기신·구신은 뺀다(조후용신이면 세지 않는다), 일주와의 합과 그 밖의 만남, 주제의 십신. */
export function countPair(
  p: TellPerson,
  who: number,
  row: Row,
  pair: { stem: string; branch: string },
  gods?: Group | null
) {
  const { facts, natal } = p.view.saju!
  const plus: Hit[] = []
  const minus: Hit[] = []
  const season = [facts.johuYongsin?.primaryYongsin, facts.johuYongsin?.secondaryYongsin]
  // 연주나 월주가 그날 바뀌면 용신도 달라서 세지 않는다.
  const roleOf = (element: string) => (p.shaky.length ? undefined : natal.roles?.[element])
  const unhelpful = (element: string) =>
    ['burdening', 'rival'].includes(roleOf(element) ?? '') && !season.some((x) => x === element)
  for (const [char, element] of [
    [pair.stem, STEM_ELEMENT_KO[pair.stem]],
    [pair.branch, BRANCH_ELEMENT_KO[pair.branch]],
  ]) {
    const role = roleOf(element)
    if (role === 'balancing' || role === 'helper') plus.push({ who, what: 'letter', row, char })
    else if (unhelpful(element)) minus.push({ who, what: 'letter', row, char })
  }
  const onDay = periodRelations(natal, pair.stem, pair.branch).filter(
    (r) => r.natalPillar === 'day' && r.kind !== '공망'
  )
  // 기신이나 구신을 키우는 삼합, 방합, 반합은 좋은 때의 까닭이 아니다.
  const joins = onDay.filter(
    (r) =>
      isJoining(r.kind) && (r.kind === '천간합' || !r.extra?.element || !unhelpful(r.extra.element))
  )
  const others = onDay.filter((r) => !isJoining(r.kind))
  if (joins.length) plus.push({ who, what: 'day', row, meetings: joins })
  if (others.length) minus.push({ who, what: 'day', row, meetings: others })
  const wanted: readonly string[] = gods ? GROUPS[gods] : []
  if (godsOf(p, pair).some((g) => wanted.includes(g))) plus.push({ who, what: 'god', row })
  return { plus, minus }
}

/** 그 주제의 십신 묶음 — 짝을 뜻하는 것은 사람마다 다르다. */
export const godsFor = (p: TellPerson, topic: TimesTopic) => {
  const { gods } = RULE[topic]
  return gods === 'partner' ? partnerGroup(p) : gods
}

const isHardHit = ({ body, aspect }: Pick<Extract<Hit, { what: 'sky' }>, 'body' | 'aspect'>) =>
  isHard(aspect) || (body === 'Saturn' && aspect === 'conjunction')

function countSeason(p: TellPerson, who: number, s: Season, topic: TimesTopic) {
  const { house, more } = RULE[topic]
  const { today, person, saju } = p.view
  const group = godsFor(p, topic)
  const pair = saju && rowOf(p, 'year', s)
  const cycle = saju && rowOf(p, 'cycle', s)
  const counted = [
    ...(pair ? [countPair(p, who, 'year', pair, group)] : []),
    ...(cycle ? [countPair(p, who, 'cycle', cycle, group)] : []),
  ]
  const plus = counted.flatMap((x) => x.plus)
  const minus = counted.flatMap((x) => x.minus)
  const age = ageOn(person.birthDate, firstDay(p, s))
  if (house && p.lords.some((x) => x.age === age && x.activatedHouse === house))
    plus.push({ who, what: 'house', age })
  const targets = [...ALWAYS, ...more]
  const met = new Map<string, Extract<Hit, { what: 'sky' }>>()
  for (const { body, aspect, target, ymd } of p.contacts) {
    if (ymd < s.from || ymd > s.through || ymd <= today || !targets.includes(target)) continue
    const key = `${body} ${target} ${aspect}`
    const hit = met.get(key)
    if (hit) hit.days.push(ymd)
    else met.set(key, { who, what: 'sky', body, aspect, target, days: [ymd] })
  }
  for (const hit of met.values()) (isHardHit(hit) ? minus : plus).push(hit)
  return { plus, minus }
}

export const firstDay = (p: TellPerson, s: Season) =>
  s.from > p.view.today ? s.from : p.view.today
const yearIn = (s: Season) => sajuYearOf(s.middle ?? s.from)
/** 그 계절에 지나는 세운이나 대운. */
const rowOf = (p: TellPerson, row: Row, s: Season) =>
  row === 'cycle' ? cycleOn(p, firstDay(p, s)) : yearPair(p, yearIn(s))

/** 한 계절이나 한 동안의 셈 — 두 사람이면 두 사람의 것을 더한다. */
export function countOne(
  people: readonly TellPerson[],
  s: Season,
  topic: TimesTopic
): CountedSeason {
  const each = people.map((p, i) => countSeason(p, i, s, topic))
  return { ...s, plus: each.flatMap((x) => x.plus), minus: each.flatMap((x) => x.minus) }
}
export const countSeasons = (people: readonly TellPerson[], topic: TimesTopic): CountedSeason[] =>
  seasonsFrom(people[0].view.today).map((s) => countOne(people, s, topic))

/** 지금 지나는 계절은 이만큼은 남아 있어야 한다. */
const DAYS_LEFT = 30

/**
 * 좋은 때 둘까지와 조심할 때 하나. years 가 있으면 그해에 시작하는 계절 가운데서만 고른다. 더한 것이 하나도 없는
 * 계절은 좋은 때라고 하지 않는다 — 까닭으로 적을 것이 없다.
 */
export function pickSeasons(
  people: readonly TellPerson[],
  topic: TimesTopic,
  years: readonly number[] = []
): { good: CountedSeason[]; care: CountedSeason[] } {
  const { best, worst } = rankSeasons(people, topic, years)
  const good = best.slice(0, 2).filter((s, i) => !i || resultOf(s) >= 1)
  const below = good.length ? resultOf(good[good.length - 1]) : Infinity
  const care = worst.filter((s) => !good.includes(s) && resultOf(s) < below)
  return { good, care: care.slice(0, 1) }
}

/** 고를 수 있는 계절을 두 차례로 — 더한 것이 많은 순서와 뺀 것이 많은 순서. 긴 메모(longTimes)도 여기서 고른다. */
export function rankSeasons(
  people: readonly TellPerson[],
  topic: TimesTopic,
  years: readonly number[] = []
): { best: CountedSeason[]; worst: CountedSeason[] } {
  const { today } = people[0].view
  const rows = countSeasons(people, topic).filter((s) => !years.length || years.includes(s.year))
  const enough = (s: Season) => s.through >= addDaysYmd(today, DAYS_LEFT)
  return {
    best: rows
      .filter((s) => s.plus.length && (RULE[topic].later ? s.from > today : enough(s)))
      .sort(
        (a, b) =>
          resultOf(b) - resultOf(a) ||
          a.minus.length - b.minus.length ||
          a.from.localeCompare(b.from)
      ),
    worst: rows
      .filter((s) => s.minus.length && enough(s))
      .sort(
        (a, b) =>
          resultOf(a) - resultOf(b) || a.plus.length - b.plus.length || a.from.localeCompare(b.from)
      ),
  }
}

// ─── 글 ──────────────────────────────────────────────────────────────────────────────

/** 같은 오행이 몇 해째인가 — 두 해째면 '2026년에도'로 적는다. 육십갑자에서 한 오행은 많아야 네 해를 잇는다. */
const NTH: Readonly<Record<number, readonly [en: string, ko: string]>> = {
  1: ['third', '세'],
  2: ['fourth', '네'],
}
/** 센 까닭들 — 글자('未 토 구신')와, 일주와의 만남 가운데 앞선 것 하나('일 戌 형'). */
export function whyOf(
  p: TellPerson,
  row: Row,
  s: Season,
  hits: readonly Hit[],
  lang: SheetLang
): string[] {
  const last = yearIn(s) - 1
  const brings = (year: number, char: string) => {
    const pair = row === 'year' ? yearPair(p, year) : null
    return !!pair && [pair.stem, pair.branch].some((c) => elementOf(c) === elementOf(char))
  }
  const again = (char: string) => {
    if (!brings(last, char)) return ''
    // 긴 메모는 몇 해째인지도 센다 — 앞의 한 해만 적으면 답이 세 해째를 두 해째라고 한다.
    let first = last
    while (p.long && brings(first - 1, char)) first--
    const [en, ko] = NTH[last - first] ?? []
    return en
      ? L(lang, ` for the ${en} year in a row since ${first}`, ` ${first}년부터 ${ko} 해째`)
      : L(lang, ` as in ${last}`, ` ${last}년에도`)
  }
  const letters = hits.flatMap((h) => {
    // 용신이 태어난 시간에 기대면 세기만 하고 이름은 적지 않는다.
    if (h.what !== 'letter' || !p.helpfulKnown) return []
    const role =
      p.view.saju!.natal.roles![(STEM_ELEMENT_KO[h.char] ?? BRANCH_ELEMENT_KO[h.char]) as string]!
    return [
      `${h.char} ${elementName(elementOf(h.char), lang)} ${roleName(role, lang)}${again(h.char)}`,
    ]
  })
  const meetings = hits.flatMap((h) => {
    if (h.what !== 'day') return []
    const [first] = [...h.meetings].sort((a, b) => meetingRank(a.kind) - meetingRank(b.kind))
    const name = `${pillarName('day', lang)} ${first.natalChar} ${relationName(first.kind, lang)}`
    return [p.long ? meant(meetingPlain(first.kind, 'day', lang), name, lang) : name]
  })
  return [...letters, ...meetings]
}

/**
 * '세운 2027 丁未(정미) 상관/정재(未 토 구신·일 戌 형)' — 괄호에는 센 까닭들. 그 앞 해에도 온 오행이면 그렇다고
 * 적는다('丁 화 용신 2026년에도') — 그해에 처음 온다고 읽지 않게.
 */
export function rowText(p: TellPerson, row: Row, s: Season, hits: readonly Hit[], lang: SheetLang) {
  const x = rowOf(p, row, s)!
  const cycle = cycleOn(p, firstDay(p, s))
  const age = (ymd: string) => ageOn(p.view.person.birthDate, ymd)
  const label =
    row === 'year'
      ? `${L(lang, 'year', '세운')} ${yearIn(s)}`
      : `${L(lang, 'ten-year cycle ages', '대운')} ${age(cycle!.from)}~${age(cycle!.through)}${L(lang, '', '세')}`
  const why = whyOf(p, row, s, hits, lang).join('·')
  const gods = godsOf(p, x)
    .map((g) => tenGodName(g, lang))
    .join('/')
  return `${label} ${pairName(x.stem, x.branch, lang)} ${gods}${why ? `${L(lang, ' ', '')}(${why})` : ''}`
}

interface Reason {
  who: number
  rank: number[]
  text: string
}
const byRank = (a: Reason, b: Reason): number => {
  const i = a.rank.findIndex((x, k) => x !== b.rank[k])
  return i < 0 ? 0 : a.rank[i] - b.rank[i]
}

/** 그때를 정한 줄 — 사주 하나와 점성 하나, 두 사람이면 되도록 서로 다른 사람의 것. 한쪽이 없으면 다른 쪽 둘. */
export function deciding(
  people: readonly TellPerson[],
  s: CountedSeason,
  hits: readonly Hit[],
  lang: SheetLang
): string {
  const { today } = people[0].view
  const last = seasonsFrom(today).at(-1)!.from
  const saju: Reason[] = []
  const sky: Reason[] = []
  people.forEach((p, who) => {
    const own = hits.filter((h) => h.who === who)
    const inRow = (row: Row) => own.filter((h) => 'row' in h && h.row === row)
    // 태어난 시간에 기대는 글자는 세기만 하고 적지 않는다(whyOf) — 긴 글에서는 해의 이름만 남은 줄을 까닭이라고 하지 않는다.
    const told = (row: Row, xs: readonly Hit[]) =>
      xs.length > 0 && (!p.long || whyOf(p, row, s, xs, lang).length > 0)
    const [year, cycle] = [inRow('year'), inRow('cycle')]
    if (told('year', year))
      saju.push({ who, rank: [0, -year.length, who], text: rowText(p, 'year', s, year, lang) })
    // 세 해 내내 같은 대운은 어느 계절에나 있는 줄이라 때를 가르지 않는다.
    if (told('cycle', cycle) && cycleOn(p, today) !== cycleOn(p, last))
      saju.push({ who, rank: [1, -cycle.length, who], text: rowText(p, 'cycle', s, cycle, lang) })
    for (const h of own) {
      if (h.what === 'house')
        sky.push({ who, rank: [0, 0, 0, who], text: tellFacts(p, lang).lord(h.age)!.text })
      if (h.what === 'sky') {
        const [body, target] = [bodyName(h.body, lang), bodyName(h.target, lang)]
        const aspect = plainAspect(h.aspect, lang)
        const name = L(
          lang,
          `transiting ${body} ${aspect} ${target}`,
          `트랜짓 ${body} ${target} ${aspect}`
        )
        // 언제인지 적지 않으면 답이 그 철의 아무 달에나 놓는다. 태어난 시간을 모르면 달도 어림이다.
        const months = [...new Set(h.days.map((ymd) => monthText(ymd, lang)))].map((x) =>
          p.view.person.birthTimeUnknown ? L(lang, `around ${x}`, `${x}쯤`) : x
        )
        const text = p.long
          ? meant(
              contactPlain({ ...h, easy: !isHardHit(h) }, lang, p.view.who.love),
              [name, ...months].join(', '),
              lang
            )
          : name
        const rank = [1, TARGETS.indexOf(h.target), h.body === 'Jupiter' ? 0 : 1, who]
        sky.push({ who, rank, text })
      }
    }
  })
  saju.sort(byRank)
  /** 먼저 다른 사람의 것, 그다음 차례. */
  const apart = (from: Reason | undefined, rows: Reason[]) =>
    [...rows].sort(
      (a, b) => Number(a.who === from?.who) - Number(b.who === from?.who) || byRank(a, b)
    )
  const [first] = apart(saju[0], sky)
  const second = saju.length
    ? []
    : apart(
        first,
        sky.filter((x) => x !== first)
      ).slice(0, 1)
  const rows = {
    saju: first ? saju.slice(0, 1) : saju.slice(0, 2),
    sky: first ? [first, ...second] : [],
  }
  const text = (xs: Reason[]) => xs.map((x) => nameOf(people[x.who]) + x.text)
  if (!saju.length && !sky.length && hits.length && people.some((p) => p.long && !p.helpfulKnown))
    return L(
      lang,
      'only the letters of that year, and those depend on the birth time',
      '그해의 글자뿐이고, 그것은 태어난 시간에 따라 달라짐'
    )
  return halves(text(rows.saju), text(rows.sky), lang)
}
export const nameOf = (p: TellPerson) => (p.name ? `${p.name} ` : '')

/**
 * 센 날 — 한 사람에 셋까지, 달력 순서로. 태어난 시간을 모르면 정확한 날이 며칠에서 몇 주까지 다를 수 있어 달까지만.
 */
function daysText(people: readonly TellPerson[], hits: readonly Hit[], lang: SheetLang): string {
  return people
    .flatMap((p, who) => {
      const days = hits
        .flatMap((h) =>
          h.who === who && h.what === 'sky'
            ? h.days.map((ymd, n) => ({
                ymd,
                rank: [n, TARGETS.indexOf(h.target), h.body === 'Jupiter' ? 0 : 1],
                why: `(${bodyName(h.body, lang)}-${bodyName(h.target, lang)})`,
              }))
            : []
        )
        .sort((a, b) => {
          const i = a.rank.findIndex((x, k) => x !== b.rank[k])
          return i < 0 ? a.ymd.localeCompare(b.ymd) : a.rank[i] - b.rank[i]
        })
        .slice(0, 3)
        .sort((a, b) => a.ymd.localeCompare(b.ymd))
      const day = (ymd: string) =>
        p.view.person.birthTimeUnknown
          ? L(lang, `around ${monthText(ymd, lang)}`, `${monthText(ymd, lang)}쯤`)
          : ymd
      const texts = [...new Set(days.map((d) => `${day(d.ymd)}${L(lang, ' ', '')}${d.why}`))]
      return texts.length ? [nameOf(p) + texts.join(', ')] : []
    })
    .join(' / ')
}

/**
 * 때의 줄들. when = 질문이 때를 묻는가(그때만 날짜가 붙는다), told = 앞 질문의 메모가 같은 때를 이미 말했는가 —
 * 그러면 때를 물을 때만 날짜와 함께 한 번 더 짧게.
 */
export function timeLines(
  people: readonly TellPerson[],
  topic: TimesTopic,
  opts: { when: boolean; told: boolean; years?: readonly number[] },
  lang: SheetLang
): Array<[string, string]> {
  if (opts.told && !opts.when) return []
  const { good, care } = pickSeasons(people, topic, opts.years)
  const { today } = people[0].view
  const line = (s: CountedSeason, hits: Hit[], label: string): [string, string] => {
    // 돈이 들어오는 날은 말하지 않는다.
    const days = opts.when && topic !== 'money' ? daysText(people, hits, lang) : ''
    const why = opts.told && days ? '' : deciding(people, s, hits, lang)
    return [label, [seasonText(s, today, lang), why, days].filter(Boolean).join(' / ')]
  }
  return [
    ...good.map((s, i) => line(s, s.plus, timeLabel(i ? 2 : 1, lang))),
    ...care.map((s) => line(s, s.minus, timeLabel('care', lang))),
  ]
}
