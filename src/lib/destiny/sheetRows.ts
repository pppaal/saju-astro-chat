/**
 * 상담 사실지의 줄 — 한 사람의 계산을 한 번 모으고(loadSheetView), 거기서 한 줄씩 적는다.
 *
 * 계산은 모두 이미 있는 엔진이 한다(기둥, 관계, 10년, 해와 달의 창, 별자리, 정확한 날). 여기서는 고르고 쉬운 말로
 * 옮길 뿐이다. 순수 — '지금'은 loadSheetView 의 now 로만 들어오고, 그 뒤로는 view.today 날짜 하나만 쓴다(분까지
 * 달라지는 값이 저장된 글에 들어가지 않게 그날 정오로 잰다).
 *
 * 달 줄의 모양: '- <날짜>: <위 글자> over <아래 글자>. <태어난 글자와 만나는 일>. <생활의 말(하는 일)>'.
 * 한 사람 사실지, 두 사람 사실지, 질문에 따라 덧붙는 표가 같은 줄을 쓴다.
 */
import type { AstroFacts } from '@/lib/destiny/astroFacts'
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import { addDaysYmd, dayStartUtcMs, weekdayOf, ymdInTz } from '@/lib/destiny/fullDate'
import { buildLifeMap, milestoneName, type LifeCycle, type LifeMap } from '@/lib/destiny/lifeMap'
import { periodNatalOf, periodRelations, type PeriodNatal } from '@/lib/destiny/periodFacts'
import { natalBalanceStability } from '@/lib/destiny/natalStability'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { collectSajuFacts, type SajuFacts } from '@/lib/destiny/sajuFacts'
import {
  bodyAt,
  findStations,
  msToJd,
  SLOW_PLANETS,
  slowExactsIn,
  type ExactHit,
} from '@/lib/destiny/skyScan'
import {
  aspectWords,
  bodyWords,
  branchWords,
  clockWords,
  dateList,
  dateWords,
  elementOf,
  elementOfKo,
  elementWords,
  everydayWords,
  groupOf,
  groupWords,
  houseTopic,
  isSheetBody,
  mainStem,
  markWords,
  pillarPlace,
  pillarWords,
  placedLetter,
  relationWords,
  roleWords,
  SHEET_ELEMENTS,
  SHEET_PILLARS,
  SIGN_KINDS,
  SIGN_RULER,
  SHEET_SIGNS,
  SheetWordError,
  signOfLongitude,
  signWords,
  spanList,
  spanWords,
  starWords,
  stemWords,
  strengthWords,
  upperFirst,
  type SheetLang,
  type SheetPillar,
  type SheetSex,
  type SheetWho,
} from '@/lib/destiny/sheetWords'
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { monthWindows, yearWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import { isUnder18 } from '@/lib/compatibility/minors'
import { resolveBirthInstant } from '@/lib/datetime/resolveBirthInstant'
import { getShinsalHits, toSajuPillarsLike } from '@/lib/saju/shinsal'
import { logger } from '@/lib/logger'

// ─── 한 사람의 재료 ─────────────────────────────────────────────────────────────────────

/** 정규화된 출생 입력 — 상담사 캐시 레이어가 만든 값 그대로(시간 미상이면 정오). */
export interface SheetPerson {
  birthDate: string
  birthTime: string
  birthTimeUnknown: boolean
  birthCityUnknown: boolean
  sex: SheetSex
  timeZone: string
  latitude: number
  longitude: number
}
export type SheetSource = 'saju' | 'astro'

export interface SheetView {
  person: SheetPerson
  who: SheetWho
  /** 묻는 사람의 오늘 'YYYY-MM-DD'. */
  today: string
  saju: { facts: SajuFacts; natal: PeriodNatal } | null
  sky: AstroFacts | null
  map: LifeMap | null
  /** 물었는데 계산하지 못한 쪽. */
  unavailable: SheetSource[]
  /** 10년과 고른 때를 만드는 표가 없다 — 다음에는 있을 수 있으니 오래 저장하지 않는다. */
  partial?: boolean
}

export interface SheetOptions {
  now: Date
  /** 보는 사람의 시간대 — 오늘이 며칠인지. 없으면 태어난 곳. */
  viewerTimeZone?: string
  sources: { saju: boolean; astro: boolean }
  /** 짝으로 읽지 않는 사이(친구, 가족, 동업)면 false. */
  love?: boolean
}

/** 오늘 만 18세 미만인가 — 태어난 곳의 날짜와 보는 사람의 날짜 어느 쪽으로든. */
export function sheetYoung(
  person: Pick<SheetPerson, 'birthDate' | 'timeZone'>,
  opts: Pick<SheetOptions, 'now' | 'viewerTimeZone'>
): boolean {
  return [person.timeZone, opts.viewerTimeZone ?? person.timeZone].some((timeZone) =>
    isUnder18(person.birthDate, { now: opts.now, timeZone })
  )
}

/** 시간을 몰라 하루의 시각에 따라 다섯 오행이 모두 '가장 도움'이 될 수 있는가 — 그러면 아무것도 말할 수 없다. */
export const helpsUnknown = (person: SheetPerson): boolean =>
  person.birthTimeUnknown &&
  natalBalanceStability({
    birthDate: person.birthDate,
    timeZone: person.timeZone,
    longitude: person.longitude,
    gender: person.sex ?? 'male',
  }).elements.length === SHEET_ELEMENTS.length

/** 한 사람의 재료를 한 번 모은다. 한쪽 계산이 실패하면 그쪽만 빼고 unavailable 에 적는다. */
export async function loadSheetView(person: SheetPerson, opts: SheetOptions): Promise<SheetView> {
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const [year, month, day] = today.split('-').map(Number)
  const noon = resolveBirthInstant({ year, month, day, hour: 12, minute: 0 }, person.timeZone).utc
  const young = sheetYoung(person, opts)
  const who: SheetWho = { sex: person.sex, young, love: !young && opts.love !== false }
  // 성별을 모르면 남자로 계산하고, 성별로 갈리는 것(10년, 짝의 글자)은 적지 않는다.
  const gender = person.sex ?? 'male'
  const unavailable: SheetSource[] = []
  const failed = (source: SheetSource, err?: unknown) => {
    unavailable.push(source)
    logger.warn('[sheet] calculation unavailable', {
      source,
      err: err instanceof Error ? err.message : String(err ?? 'no facts'),
    })
  }

  let saju: SheetView['saju'] = null
  if (opts.sources.saju) {
    try {
      const facts = collectSajuFacts({
        birthDate: person.birthDate,
        birthTime: person.birthTime,
        birthTimeUnknown: person.birthTimeUnknown,
        gender,
        timezone: person.timeZone,
        longitude: person.longitude,
        now: noon,
      })
      const natal = periodNatalOf(facts, person.sex ?? '')
      saju = { facts, natal: helpsUnknown(person) ? { ...natal, roles: null } : natal }
    } catch (err) {
      failed('saju', err)
    }
  }
  let sky: AstroFacts | null = null
  if (opts.sources.astro) {
    try {
      sky = await collectAstroFacts(
        {
          birthDate: person.birthDate,
          birthTime: person.birthTime,
          latitude: person.latitude,
          longitude: person.longitude,
          timezone: person.timeZone,
          birthTimeUnknown: person.birthTimeUnknown,
          birthCityUnknown: person.birthCityUnknown,
        },
        noon
      )
      if (!sky) failed('astro')
    } catch (err) {
      failed('astro', err)
    }
  }
  let map: LifeMap | null = null
  let partial = false
  if (saju || sky) {
    try {
      map = await buildLifeMap(
        { ...person, gender },
        { now: noon, sources: { saju: !!saju, astro: !!sky }, chart: sky?._chart }
      )
      if (map.period && saju && !saju.natal.roles)
        map = { ...map, period: { ...map.period, roles: null } }
    } catch (err) {
      partial = true
      logger.warn('[sheet] life map unavailable', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return { person, who, today, saju, sky, map, unavailable, ...(partial ? { partial } : {}) }
}

/** 줄 하나를 만든다 — 낱말표에 없는 말이 나오면 그 줄만 빼고 기록한다. */
export function sheetLine(name: string, make: () => string | string[]): string[] {
  try {
    const got = make()
    return (typeof got === 'string' ? [got] : got).filter(Boolean)
  } catch (err) {
    if (!(err instanceof SheetWordError)) throw err
    logger.error('[sheet] line left out', { line: name, err: err.message })
    return []
  }
}

const natalOf = (v: SheetView): PeriodNatal => {
  if (!v.saju) throw new Error('sheet row without saju')
  return v.saju.natal
}
const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)

// ─── 시기 줄 ───────────────────────────────────────────────────────────────────────────

/** 이 오행이 이 사람에게 하는 일 — 'helps most' · 'helps' · 'weighs' · ''. */
const markOf = (n: PeriodNatal, char: string, lang: SheetLang) => {
  const el = elementOf(char)
  const ko = Object.keys(n.roles ?? {}).find((k) => elementOfKo(k) === el)
  return markWords(ko ? n.roles?.[ko] : undefined, lang)
}

/** 'yang water over Tiger (wood)' / '양의 물 + 호랑이(나무)'. */
export const pairWords = (stem: string, branch: string, lang: SheetLang, full = false) =>
  `${stemWords(stem, lang)} ${lang === 'ko' ? '+' : 'over'} ${branchWords(branch, lang, full ? 'full' : 'element')}`

/** 줄 끝에 오는 생활의 말 — 'Speaking up (helps most), pay (helps)'. long 이면 무엇인지까지(10년과 해). */
export function themeWords(
  v: SheetView,
  stem: string,
  branch: string,
  lang: SheetLang,
  opts: { long?: boolean } = {}
): string {
  const n = natalOf(v)
  const [a, b] = [stem, mainStem(branch)].map((char) => {
    const mark = markOf(n, char, lang)
    return {
      word: everydayWords(groupOf(n.dayStem, char), v.who, lang),
      mark: mark ? L(lang, ` (${mark})`, `(${mark})`) : '',
      role: opts.long ? roleWords(sibsinOf(n.dayStem, char), v.who, lang) : '',
    }
  })
  if (a.word === b.word) {
    const word = `${L(lang, `${a.word} twice`, `둘 다 ${a.word}`)}${a.mark}`
    if (!opts.long) return upperFirst(word)
    return `${upperFirst(word)}: ${[...new Set([a.role, b.role])].join('; ')}`
  }
  return opts.long
    ? [a, b].map((x) => `${upperFirst(x.word)}${x.mark}: ${x.role}`).join('. ')
    : upperFirst(`${a.word}${a.mark}, ${b.word}${b.mark}`)
}

/**
 * 그 시기의 글자가 태어난 글자와 만나는 일 — 무거운 것부터. 만나는 글자가 없으면 ''. 약한 것(파 · 해 · 원진)은
 * 빼고, 같은 글자가 다시 오는 것은 long(해와 10년)에서만 적는다.
 */
export function meetWords(
  v: SheetView,
  stem: string,
  branch: string,
  lang: SheetLang,
  opts: { long?: boolean } = {}
): string {
  const n = natalOf(v)
  // 태어난 글자마다 — 어느 기둥들에 있고 무엇이 일어나나.
  const letters = new Map<string, { pillars: Set<SheetPillar>; kinds: Set<string> }>()
  const put = (char: string, pillar: SheetPillar, kind: string) => {
    const hit = letters.get(char) ?? { pillars: new Set(), kinds: new Set() }
    hit.pillars.add(pillar)
    hit.kinds.add(kind)
    letters.set(char, hit)
  }
  for (const r of periodRelations(n, stem, branch)) {
    if (!relationWords(r.kind) || r.kind === '원진') continue
    put(r.natalChar, r.natalPillar, r.kind)
  }
  // 같은 글자끼리의 마찰(자형)은 같은 글자라는 말이 이미 들어 있다.
  for (const k of opts.long && !letters.has(branch) ? SHEET_PILLARS : [])
    if (n.pillars[k]?.branch === branch) put(branch, k, '동일지지')
  const rank = (kind: string) => relationWords(kind)?.rank ?? 99
  // 같은 일이 일어나는 글자끼리 묶는다.
  const groups = new Map<string, { kinds: string[]; at: string[] }>()
  const rows = [...letters].map(([char, x]) => ({
    char,
    pillars: [...x.pillars],
    kinds: [...x.kinds].sort((p, q) => rank(p) - rank(q)),
  }))
  for (const x of rows.sort((p, q) => rank(p.kinds[0]) - rank(q.kinds[0]))) {
    const words = [
      ...new Set(x.kinds.map((k) => (lang === 'ko' ? relationWords(k)?.ko : relationWords(k)?.do))),
    ]
    const key = words.join('|')
    const g = groups.get(key) ?? { kinds: x.kinds, at: [] }
    g.at.push(placedLetter(x.pillars, x.char, lang))
    groups.set(key, g)
  }
  const said = [...groups.values()].map(({ kinds, at }) => {
    const all = kinds.flatMap((k) => relationWords(k) ?? [])
    if (lang === 'ko') return `${[...new Set(all.map((r) => r.ko))].join(', ')} → ${at.join(', ')}`
    const also = [...new Set(all.slice(1).map((r) => r.is))].filter((x) => x !== all[0].is)
    return `${all[0].do} ${at.join(', ')}${also.length ? ` (also ${also.join(', ')})` : ''}`
  })
  return upperFirst(said.join('; '))
}

const rowOf = (label: string, parts: readonly string[]) =>
  `- ${label}: ${parts.filter(Boolean).join('. ')}`

type YearWindow = Pick<PeriodWindow, 'sajuYear' | 'startDate' | 'stem' | 'branch'>
type MonthWindow = Pick<PeriodWindow, 'startDate' | 'endDate' | 'stem' | 'branch'>

/** 한 해 한 줄 — 글자가 이 사람에게 무엇인지까지. */
export function yearRow(v: SheetView, w: YearWindow, lang: SheetLang): string {
  const from = dateWords(w.startDate, lang, true)
  return rowOf(L(lang, `${w.sajuYear} (from ${from})`, `${w.sajuYear}년(${from}부터)`), [
    pairWords(w.stem, w.branch, lang, true),
    meetWords(v, w.stem, w.branch, lang, { long: true }),
    themeWords(v, w.stem, w.branch, lang, { long: true }),
  ])
}
/** 한 달 한 줄. */
export const monthRow = (v: SheetView, w: MonthWindow, lang: SheetLang): string =>
  rowOf(spanWords(w.startDate, w.endDate, lang), [
    pairWords(w.stem, w.branch, lang),
    meetWords(v, w.stem, w.branch, lang),
    themeWords(v, w.stem, w.branch, lang),
  ])
/** 하루 한 줄. */
export function dayRow(v: SheetView, ymd: string, lang: SheetLang): string {
  const { stem, branch } = dayPillarOf(ymd)
  const wd = weekdayOf(ymd, lang)
  const date = dateWords(ymd, lang)
  return rowOf(L(lang, `${wd}, ${date}`, `${date}(${wd})`), [
    pairWords(stem, branch, lang),
    meetWords(v, stem, branch, lang),
    themeWords(v, stem, branch, lang),
  ])
}
/** 시간을 모르면 태어난 자리에 기대는 날짜는 모두 '대략'. */
const aboutWord = (v: SheetView, lang: SheetLang) =>
  v.person.birthTimeUnknown ? L(lang, 'about ', '대략 ') : ''

/** 10년이 시작하는 나이 — 전통의 나이가 아니라 그 날짜에 가장 가까운 생일에서. */
export const periodAge = (v: SheetView, c: Pick<LifeCycle, 'from'>): number =>
  Math.round((Date.parse(c.from) - Date.parse(v.person.birthDate)) / 86_400_000 / 365.2425)

/** 'about ages 40 to 49' / '40~49세쯤'. */
export function periodAges(v: SheetView, c: Pick<LifeCycle, 'from'>, lang: SheetLang): string {
  const age = periodAge(v, c)
  return L(lang, `about ages ${age} to ${age + 9}`, `${age}~${age + 9}세쯤`)
}

/** 10년 한 줄 — 날짜가 먼저고 나이는 그 날짜에서 나온다. 태어난 시간을 모르면 날짜 앞에도 '대략'. */
export function periodRow(v: SheetView, c: LifeCycle, lang: SheetLang): string {
  const about = aboutWord(v, lang)
  const span = `${about}${spanWords(c.from, c.through, lang)}`
  const ages = periodAges(v, c, lang)
  return rowOf(L(lang, `${upperFirst(span)} (${ages})`, `${span}(${ages})`), [
    pairWords(c.stem, c.branch, lang, true),
    meetWords(v, c.stem, c.branch, lang, { long: true }),
    themeWords(v, c.stem, c.branch, lang, { long: true }),
  ])
}

/** 사실지가 싣는 달 — 이번 달과 그 뒤 열두 달. 고른 때가 보는 열두 달이 늘 이 안에 있다. */
export const SHEET_MONTHS = 13
export const sheetMonths = (v: Pick<SheetView, 'today' | 'person'>): PeriodWindow[] =>
  monthWindows({ start: v.today, end: addDaysYmd(v.today, 460) }, v.person.timeZone)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, SHEET_MONTHS)
/** 사실지가 싣는 해 — 지금 도는 해와 다음 두 해. */
export const SHEET_YEARS = 3
export const sheetYears = (today: string, timeZone: string): PeriodWindow[] =>
  yearWindows({ start: today, end: addDaysYmd(today, 800) }, timeZone)
    .sort((a, b) => a.sajuYear - b.sajuYear)
    .slice(0, SHEET_YEARS)

/**
 * 사실지가 싣는 10년 — 사주의 해가 시작할 때 돌던 것과 그다음, 그 해 안에 바뀌면 그다음까지. 저장된 글이 한 달
 * 가므로 오늘 날짜에 기대지 않는다: 같은 해에는 늘 같은 줄이다.
 */
export function sheetPeriods(
  v: SheetView,
  year: PeriodWindow = sheetYears(v.today, v.person.timeZone)[0]
): LifeCycle[] {
  const rows = (v.map?.cycles ?? []).filter((c) => c.through >= year.startDate)
  return rows.slice(0, rows[0] && rows[0].through < year.endDate ? 3 : 2)
}

// ─── 사주: 태어난 글자 ───────────────────────────────────────────────────────────────────

/** 차트 안에서 서로 만나는 글자 — 'year Rooster + month Dragon: join'. */
function insideWords(facts: SajuFacts, lang: SheetLang): string {
  const pairs = new Map<string, { letters: Map<string, Set<SheetPillar>>; kinds: Set<string> }>()
  for (const r of facts.relations) {
    if (!relationWords(r.kind)) continue
    const at = SHEET_PILLARS.filter((k) => r.pillars?.includes(k))
    const stem = r.kind.startsWith('천간')
    const chars = at.map((k) => {
      const pillar = facts.pillars[k]
      if (!pillar) throw new SheetWordError('pillar', k)
      return stem ? pillar.stem : pillar.branch
    })
    // 두 글자만 모인 삼합은 반합이다.
    const kind = r.kind === '지지삼합' && at.length < 3 ? '반합' : r.kind
    const key = [...new Set(chars)].sort().join('')
    const hit = pairs.get(key) ?? { letters: new Map(), kinds: new Set() }
    at.forEach((k, i) => {
      hit.letters.set(chars[i], (hit.letters.get(chars[i]) ?? new Set()).add(k))
    })
    hit.kinds.add(kind)
    pairs.set(key, hit)
  }
  const rank = (kind: string) => relationWords(kind)?.rank ?? 99
  const by = new Map<string, string[]>()
  for (const { letters, kinds } of pairs.values()) {
    const word = [...kinds]
      .sort((a, b) => rank(a) - rank(b))
      .flatMap((k) => relationWords(k) ?? [])
      .map((r) => (lang === 'ko' ? r.ko : r.is))
    const said = [...letters].map(([char, at]) => placedLetter([...at], char, lang)).join(' + ')
    const key = [...new Set(word)].join(', ')
    by.set(key, [...(by.get(key) ?? []), said])
  }
  return [...by].map(([word, xs]) => `${xs.join(', ')}: ${word}`).join('; ')
}

/** 이름 붙은 글자 — 'canopy (time alone, art, study) in the day'. */
function starLine(v: SheetView, facts: SajuFacts, lang: SheetLang): string {
  const raw = (k: SheetPillar) => {
    const q = facts.pillars[k]
    return q ? { heavenlyStem: { name: q.stem }, earthlyBranch: { name: q.branch } } : undefined
  }
  const hits = getShinsalHits(
    toSajuPillarsLike({
      yearPillar: raw('year'),
      monthPillar: raw('month'),
      dayPillar: raw('day'),
      timePillar: raw('time'),
    } as Parameters<typeof toSajuPillarsLike>[0]),
    { includeGeneralShinsal: true, includeLuckyDetails: true }
  )
  const said = hits.flatMap((h) => {
    const word = starWords(h.kind, v.who, lang)
    if (!word) return []
    const at = (h.pillars ?? []).map((k) => pillarWords(k, lang).toLowerCase() + L(lang, '', '주'))
    if (!at.length) return [word]
    return [L(lang, `${word} in the ${at.join(' and ')}`, `${at.join('·')}에 ${word}`)]
  })
  return [...new Set(said)].join('; ')
}

/** 사주의 태어난 글자. short = 두 사람 사실지에서 쓰는 짧은 꼴(계절과 이름 붙은 글자 없이). */
export function sajuNatalLines(
  v: SheetView,
  lang: SheetLang,
  opts: { short?: boolean } = {}
): string[] {
  const saju = v.saju
  if (!saju) return []
  const { facts, natal } = saju
  const { who } = v
  const day = natal.dayStem
  const count = facts.pillars.time ? 8 : 6
  const roleOf = (char: string) => roleWords(sibsinOf(day, char), who, lang)
  const own = groupedElements(natal)

  const pillar = (k: SheetPillar) => {
    const name = `${pillarWords(k, lang)}${opts.short ? '' : L(lang, ` (${pillarPlace(k, who, lang)})`, `(${pillarPlace(k, who, lang)})`)}`
    const q = facts.pillars[k]
    if (!q) return `- ${name}: ${L(lang, 'unknown', '모름')}`
    const self = L(lang, 'the self', '본인')
    const up = `${stemWords(q.stem, lang, true)} = ${k === 'day' ? self : roleOf(q.stem)}`
    const down = `${branchWords(q.branch, lang, 'full')} = ${roleOf(mainStem(q.branch))}`
    return `- ${name}: ${up}${lang === 'ko' ? ' / ' : '. '}${down}`
  }
  const elements = own.map(({ el, group }) => {
    const n = facts.fiveElements[el]
    const name = L(lang, upperFirst(elementWords(el, lang)), elementWords(el, lang))
    return `- ${name} ${n}, ${everydayWords(group, who, lang)}: ${groupWords(group, who, lang)}`
  })
  const missing = own
    .filter(({ el }) => !facts.fiveElements[el])
    .map(({ el }) => {
      const inside = SHEET_PILLARS.filter((k) =>
        facts.pillars[k]?.jijanggan.some((s) => elementOf(s) === el)
      ).map((k) => placedLetter([k], facts.pillars[k]!.branch, lang))
      const where = inside.length
        ? L(lang, `only hidden in ${inside.join(', ')}`, `${inside.join(', ')} 속에만`)
        : L(lang, 'not even hidden', '속에도 없음')
      return `${elementWords(el, lang)}${lang === 'ko' ? '' : ' '}(${where})`
    })
  const y = natal.roles ? facts.yongsin : undefined
  const names = (...els: (string | null | undefined)[]) =>
    [...new Set(els.filter((x): x is string => !!x))]
      .map((ko) => elementWords(elementOfKo(ko), lang))
      .join(L(lang, ', then ', ', 그다음 '))
  const helps = names(y?.primaryYongsin, y?.secondaryYongsin)
  const weighs = y?.kibsin ? names(y.kibsin, y.gusin) : ''
  const inside = insideWords(facts, lang)
  const voids = natal.voidBranches.map((b) => branchWords(b, lang)).join(', ')
  const stars = opts.short ? '' : starLine(v, facts, lang)

  return [
    ...SHEET_PILLARS.flatMap((k) => sheetLine(`pillar ${k}`, () => pillar(k))),
    ...sheetLine('elements', () => [
      L(
        lang,
        `The ${count} letters by element, and what each is in this life:`,
        `${count}글자의 오행 개수와, 이 사람의 삶에서 무엇인지:`
      ),
      ...elements,
    ]),
    ...sheetLine('missing', () =>
      missing.length
        ? `${facts.pillars.time ? L(lang, 'Has none: ', '하나도 없는 것: ') : L(lang, 'Has none, the hour aside: ', '시를 빼고 하나도 없는 것: ')}${missing.join(', ')}`
        : ''
    ),
    ...sheetLine('helps', () =>
      helps
        ? `${L(lang, 'Helps this person most: ', '이 사람에게 가장 도움이 되는 것: ')}${helps}.${weighs ? ` ${L(lang, 'Weighs: ', '부담이 되는 것: ')}${weighs}.` : ''}`
        : ''
    ),
    ...sheetLine('strength', () =>
      facts.strengthLevel5
        ? L(
            lang,
            `The self is ${strengthWords(facts.strengthLevel5, lang)}.`,
            `본인 글자의 힘: ${strengthWords(facts.strengthLevel5, lang)}.`
          )
        : ''
    ),
    ...sheetLine('inside', () =>
      inside ? `${L(lang, 'Inside the chart: ', '차트 안에서: ')}${inside}` : ''
    ),
    ...sheetLine('empty', () =>
      voids
        ? `${L(lang, 'Count for less when they come (empty): ', '와도 힘이 덜한 글자(공망): ')}${voids}`
        : ''
    ),
    ...sheetLine('stars', () =>
      stars ? `${L(lang, 'Named stars: ', '이름 붙은 글자: ')}${stars}` : ''
    ),
  ]
}
/** 본인의 오행부터 차례로 — 다섯 자리의 오행. */
const groupedElements = (n: PeriodNatal) => {
  const first = SHEET_ELEMENTS.indexOf(elementOf(n.dayStem))
  return ([0, 1, 2, 3, 4] as const).map((group) => ({
    group,
    el: SHEET_ELEMENTS[(first + group) % 5],
  }))
}

/** 아래 글자 속에 든 글자 — 사주만 볼 때. */
export function hiddenLettersLine(v: SheetView, lang: SheetLang): string {
  const P = v.saju?.facts.pillars
  if (!P) return ''
  const rows = SHEET_PILLARS.flatMap((k) => {
    const q = P[k]
    return q
      ? [
          `${placedLetter([k], q.branch, lang)}: ${q.jijanggan.map((s) => stemWords(s, lang)).join(', ')}`,
        ]
      : []
  })
  return `${L(lang, 'Hidden inside each animal: ', '아래 글자 속에 든 글자: ')}${rows.join('; ')}`
}

// ─── 별자리 ───────────────────────────────────────────────────────────────────────────

const OUTER = new Set(['Uranus', 'Neptune', 'Pluto'])
const natalSky = (v: SheetView) => {
  if (!v.sky) throw new Error('sheet row without astrology')
  return v.sky
}

/** 태어날 때의 별자리와 가장 가까운 각도. 시간을 모르면 달의 각도는 싣지 않는다(하루에 열두 도 넘게 움직인다). */
export function astroNatalLines(
  v: SheetView,
  lang: SheetLang,
  opts: { max?: number } = {}
): string[] {
  if (!v.sky) return []
  const { natal, aspects } = v.sky
  const unknown = v.person.birthTimeUnknown
  const placed = natal.planets
    .filter((x) => isSheetBody(x.name))
    .map((x) => {
      // 그날 더 오래 머문 별자리가 먼저다 — 정오 전에 바뀌면 바뀐 뒤의 것.
      const change = natal.signChanges?.[x.name]
      const early = !!change && change.at < '12:00'
      const clock = change ? clockWords(change.at, lang) : ''
      const other = change ? signWords(early ? change.from : change.to, lang) : ''
      const when = early
        ? L(lang, `${other} if born before ${clock}`, `${clock} 전에 태어났으면 ${other}`)
        : L(lang, `${other} if born from ${clock} on`, `${clock}부터 태어났으면 ${other}`)
      const sign = change ? (early ? change.to : change.from) : x.sign
      const house = x.house ? L(lang, ` house ${x.house}`, ` ${x.house}하우스`) : ''
      const back = x.retrograde && !OUTER.has(x.name) ? L(lang, ' (backward)', ' 역행') : ''
      return `${bodyWords(x.name, lang)} ${signWords(sign, lang)}${change ? `${L(lang, ' ', '')}(${when})` : ''}${house}${back}`
    })
  const angles = [...aspects.strong, ...aspects.mid]
    .filter((a) => isSheetBody(a.from) && isSheetBody(a.to))
    // 이 셋끼리의 각도는 한 세대가 다 같다.
    .filter((a) => !(OUTER.has(a.from) && OUTER.has(a.to)))
    .filter((a) => !unknown || (a.from !== 'Moon' && a.to !== 'Moon'))
    .sort((a, b) => a.orb - b.orb)
    .slice(0, opts.max ?? 8)
    .map((a) => {
      const off = unknown ? String(Math.round(a.orb)) : a.orb.toFixed(1)
      return `${bodyWords(a.from, lang)} ${aspectWords(a.type, a.to, lang)} ${off}`
    })
  return [
    ...sheetLine('rising', () =>
      natal.ascendant && natal.mc
        ? L(
            lang,
            `Rising sign ${signWords(natal.ascendant.sign, lang)}. Midheaven (career, name) ${signWords(natal.mc.sign, lang)}.`,
            `상승점(첫인상) ${signWords(natal.ascendant.sign, lang)}, 중천점(일과 이름) ${signWords(natal.mc.sign, lang)}.`
          )
        : ''
    ),
    ...sheetLine('planets', () => placed.join(' · ')),
    ...sheetLine('angles', () =>
      angles.length
        ? `${L(lang, 'Closest angles at birth (degrees off exact): ', '태어날 때 가장 가까운 각도(어긋난 도수): ')}${angles.join('; ')}`
        : ''
    ),
  ]
}

const housesOf = (v: SheetView) => {
  const { natal, _chart } = natalSky(v)
  return !natal.placeUnreliable && _chart?.houses?.length === 12 ? _chart.houses : null
}

/** 하우스마다의 별자리와 주인, 별자리의 성질 — 점성만 볼 때. */
export function houseLines(v: SheetView, lang: SheetLang): string[] {
  const { natal } = natalSky(v)
  const planets = natal.planets.filter((x) => isSheetBody(x.name))
  const houses = housesOf(v)
  const rows = (houses ?? []).map((h, i) => {
    const sign = signOfLongitude(h.cusp)
    const ruler = planets.find((x) => x.name === SIGN_RULER[sign])
    if (!ruler?.house) throw new SheetWordError('ruler', sign)
    const topic = houseTopic(i + 1, v.who, lang)
    const name = bodyWords(ruler.name, lang)
    return L(
      lang,
      `${i + 1} (${topic}) ${signWords(sign, lang)}, ruler ${name} in ${ruler.house}`,
      `${i + 1}(${topic}) ${signWords(sign, lang)}, 주인 ${name}은 ${ruler.house}하우스`
    )
  })
  const kinds = SIGN_KINDS.map((kind, i) => {
    const names = planets
      .filter((x) => SHEET_SIGNS.indexOf(x.sign) % 4 === i)
      .map((x) => bodyWords(x.name, lang))
    return `${kind[lang]} ${names.length}${names.length ? ` (${names.join(', ')})` : ''}`
  })
  return [
    ...sheetLine('houses', () =>
      rows.length
        ? `${L(lang, 'Sign on each house: ', '하우스가 시작하는 별자리: ')}${rows.join('; ')}`
        : ''
    ),
    ...sheetLine('kinds', () =>
      // 하루 안에 별자리가 바뀌는 행성이 있으면 개수도 바뀐다.
      natal.signChanges
        ? ''
        : `${L(lang, 'Planets by kind of sign: ', '별자리 성질: ')}${kinds.join('; ')}`
    ),
  ]
}

interface DateRange {
  from: string
  through: string
}

/**
 * 느린 행성이 태어난 해 · 달 · 수성 · 금성 · 화성 · 상승점 · 중천점에 정확히 닿는 날 — 행성마다 한 줄.
 * 목성은 빨라서 jupiterFrom 부터, 60도는 뺀다. 시간을 모르면 날짜마다 '대략'.
 */
export function slowPlanetLines(
  v: SheetView,
  range: DateRange & { jupiterFrom?: string },
  lang: SheetLang,
  keep: (h: ExactHit) => boolean = () => true
): string[] {
  const sky = natalSky(v)
  const hits = slowExactsIn(
    {
      chart: sky._chart,
      placeUnreliable: sky.natal.placeUnreliable,
      timeUnknown: v.person.birthTimeUnknown,
    },
    [range],
    v.person.timeZone
  )
    .filter((h) => range.from <= h.ymd && h.ymd <= range.through)
    .filter(
      (h) =>
        h.body !== 'Jupiter' ||
        (h.aspect !== 'sextile' && h.ymd >= (range.jupiterFrom ?? range.from))
    )
    // 달은 하루에 열두 도 넘게 움직인다 — 시간을 모르면 날짜를 말할 수 없다.
    .filter((h) => !(v.person.birthTimeUnknown && h.target === 'Moon'))
    .filter(keep)
  return exactLines(v, SLOW_PLANETS, hits, lang)
}
/** 행성마다 한 줄 — 어디에 무슨 각도로 며칠에 닿는지. */
export const exactLines = (
  v: SheetView,
  bodies: readonly string[],
  hits: readonly ExactHit[],
  lang: SheetLang
): string[] =>
  bodies.flatMap((body) =>
    sheetLine(`exact ${body}`, () => {
      const by = new Map<string, { first: ExactHit; days: string[] }>()
      for (const h of hits.filter((x) => x.body === body)) {
        const key = `${h.aspect}|${h.target}`
        const row = by.get(key) ?? { first: h, days: [] }
        row.days.push(h.ymd)
        by.set(key, row)
      }
      if (!by.size) return ''
      const rows = [...by.values()]
        .sort((a, b) => a.days[0].localeCompare(b.days[0]))
        .map(({ first, days }) => {
          const about = aboutWord(v, lang)
          return `${aspectWords(first.aspect, first.target, lang)} ${about}${dateList(days, lang)}`
        })
      return `- ${bodyWords(body, lang)}: ${rows.join('; ')}`
    })
  )

/** 느린 행성이 태어난 자리로 돌아오거나 맞서는 때 — 평생 지도의 마디 가운데 이 구간의 것. */
export function returnsLine(v: SheetView, range: DateRange, lang: SheetLang): string {
  const got = (v.map?.milestones ?? []).filter(
    (m) => m.lastExact >= range.from && m.exact <= range.through
  )
  if (!got.length) return ''
  const rows = got.map((m) => {
    const last =
      m.lastExact !== m.exact
        ? L(
            lang,
            ` (last time ${dateWords(m.lastExact, lang)})`,
            `(마지막 ${dateWords(m.lastExact, lang)})`
          )
        : ''
    return `${milestoneName(m, lang)} ${aboutWord(v, lang)}${dateWords(m.exact, lang)}${last}`
  })
  return `- ${L(lang, 'Returns and oppositions: ', '제자리로 돌아오거나 맞서는 때: ')}${rows.join('; ')}`
}

interface PlanetStep {
  from: string
  house?: number
  sign?: string
}
/** 이만큼 건너뛰며 보고, 자리나 방향이 달라진 토막만 날마다 다시 본다(그사이 나갔다 돌아올 수 없다). */
const STEP_DAYS = 8
/** 행성이 어디 있는가(그날 정오) — 하우스를 알면 하우스, 모르면 별자리. 바뀌는 날만 돌려준다. */
export function planetSteps(v: SheetView, body: string, range: DateRange): PlanetStep[] {
  const houses = housesOf(v)
  const look = (ymd: string) => {
    const noon = dayStartUtcMs(ymd, v.person.timeZone) + 12 * 3_600_000
    const sky = bodyAt(body, msToJd(noon))
    if (!sky) return null
    const at = houses ? findHouseForLongitude(sky.lon, houses) : signOfLongitude(sky.lon)
    return { at, forward: sky.speed >= 0 }
  }
  const steps: PlanetStep[] = []
  let last = look(range.from)
  const put = (from: string, at: number | string) =>
    steps.push(typeof at === 'number' ? { from, house: at } : { from, sign: at })
  if (last) put(range.from, last.at)
  let from = range.from
  while (last && from < range.through) {
    const reach = addDaysYmd(from, STEP_DAYS)
    const to = reach < range.through ? reach : range.through
    const end = look(to)
    if (!end) return []
    if (end.at !== last.at || end.forward !== last.forward)
      for (let d = addDaysYmd(from, 1); d <= to; d = addDaysYmd(d, 1)) {
        const here = look(d)
        if (!here) return []
        if (here.at !== last.at) put(d, here.at)
        last = here
      }
    last = end
    from = to
  }
  return steps
}

const HOUSE_SIGN = {
  jupiter7: { body: 'Jupiter', house: 7 },
  saturn7: { body: 'Saturn', house: 7 },
  jupiter5: { body: 'Jupiter', house: 5 },
} as const
/**
 * 한 해의 까닭이 된 하우스에 행성이 그해 내내 있지 않으면 있는 동안을 적는다 — 'until Mar 12' / '3월 12일까지'.
 * 해만 적으면 3월에 나간 토성으로 가을을 권했다. 내내 있거나 세 번 넘게 드나들면 ''.
 */
export function houseTimeWords(
  v: SheetView,
  sign: string,
  { from, through }: DateRange,
  lang: SheetLang
): string {
  const at = HOUSE_SIGN[sign as keyof typeof HOUSE_SIGN]
  if (!at || !v.sky) return ''
  const steps = planetSteps(v, at.body, { from, through })
  const stays = steps.flatMap((s, i) =>
    s.house === at.house
      ? [{ from: s.from, through: steps[i + 1] ? addDaysYmd(steps[i + 1].from, -1) : through }]
      : []
  )
  if (!stays.length || stays.length > 2) return ''
  const day = (d: string) => dateWords(d, lang, d.slice(0, 4) === from.slice(0, 4))
  const said = stays.map((s) => {
    const [a, b] = [s.from > from, s.through < through]
    if (a && b)
      return L(lang, `${day(s.from)} to ${day(s.through)}`, `${day(s.from)}~${day(s.through)}`)
    if (a) return L(lang, `from ${day(s.from)}`, `${day(s.from)}부터`)
    return b ? L(lang, `until ${day(s.through)}`, `${day(s.through)}까지`) : ''
  })
  return said.filter(Boolean).join(L(lang, ' and ', ', '))
}
/** 'Jupiter now in house 9, house 10 from Aug 3, 2027' — 해는 바뀔 때만 다시 적는다. */
export function passageWords(
  v: SheetView,
  body: string,
  range: DateRange,
  lang: SheetLang
): string {
  const steps = planetSteps(v, body, range)
  if (!steps.length) return ''
  const [now, ...later] = steps
  const place = (s: (typeof steps)[number]) =>
    s.house ? L(lang, `house ${s.house}`, `${s.house}하우스`) : signWords(s.sign ?? '', lang)
  const rest = later.map((s, i) => {
    const sameYear = (later[i - 1] ?? now).from.slice(0, 4) === s.from.slice(0, 4)
    const day = dateWords(s.from, lang, i > 0 && sameYear)
    const there = place(s)
    return L(lang, `, ${there} from ${day}`, `, ${day}부터 ${there}`)
  })
  const name = bodyWords(body, lang)
  const here = place(now)
  return `${L(lang, `${name} now in ${here}`, `${name} 지금 ${here}`)}${rest.join('')}`
}

const BACKWARD = ['Mercury', 'Venus', 'Mars'] as const
/** 가장 긴 역행(금성 · 화성)도 이 안에 시작해 끝난다. */
const BACKWARD_REACH = 100
/** 수성 · 금성 · 화성이 뒤로 가는 때 — 이 구간에 걸리는 것만. 누구에게나 같다. */
export function backwardLine(range: DateRange, timeZone: string, lang: SheetLang): string {
  const first = addDaysYmd(range.from, -BACKWARD_REACH)
  const end = addDaysYmd(range.through, BACKWARD_REACH)
  const rows = BACKWARD.flatMap((body) => {
    const stations: Array<{ kind: 'R' | 'D'; ymd: string }> = []
    for (let from = first; from < end; from = addDaysYmd(from, 365)) {
      const next = addDaysYmd(from, 365)
      const to = next < end ? next : end
      stations.push(
        ...findStations(body, dayStartUtcMs(from, timeZone), dayStartUtcMs(to, timeZone), timeZone)
      )
    }
    const spans = stations.flatMap((s, i) => {
      const back = stations[i + 1]
      return s.kind === 'R' && back && back.ymd >= range.from && s.ymd <= range.through
        ? [[s.ymd, back.ymd] as const]
        : []
    })
    return spans.length ? [`${bodyWords(body, lang)} ${spanList(spans, lang)}`] : []
  })
  return rows.length
    ? `${L(lang, 'Moving backward (for everybody): ', '뒤로 가는 때(누구에게나 같음): ')}${rows.join('; ')}`
    : ''
}
