/**
 * 질문이 말한 구간과 철, 요일, 마감, 하루 — 어떤 때의 줄을 덧붙일지(sheetExtras)가 읽는다(순수, 시계 없음).
 *
 * lifeYearQuery 는 달 하나하나를 읽고 '9월부터 3월까지'나 '2028년 봄 사이 토요일'은 읽지 않는다.
 */
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { isToldTime, type NamedMonth } from '@/lib/destiny/lifeYearQuery'

export interface DayRange {
  from: string
  through: string
}
/** 겹치거나 잇닿은 동안은 하나로 — 사이가 gap 일 안이어도. */
export const merged = (ranges: readonly DayRange[], gap = 1): DayRange[] =>
  [...ranges]
    .sort((a, b) => a.from.localeCompare(b.from))
    .reduce<DayRange[]>((out, r) => {
      const last = out.at(-1)
      if (!last || r.from > addDaysYmd(last.through, gap)) return [...out, { ...r }]
      if (r.through > last.through) last.through = r.through
      return out
    }, [])
/** 이미 실은 동안의 앞과 뒤만. */
export const outside = (r: DayRange, shown: DayRange): DayRange[] => {
  const [before, after] = [addDaysYmd(shown.from, -1), addDaysYmd(shown.through, 1)]
  return [
    { from: r.from, through: r.through < before ? r.through : before },
    { from: r.from > after ? r.from : after, through: r.through },
  ].filter((x) => x.from <= x.through)
}

// ─── 달과 철 ───────────────────────────────────────────────────────────────────────────

const EN_MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const EN_MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
/** 철의 첫 달 — 석 달씩, 겨울은 이듬해 2월까지. */
const SEASON: Readonly<Record<string, number>> = {
  spring: 3,
  summer: 6,
  fall: 9,
  autumn: 9,
  winter: 12,
  봄: 3,
  여름: 6,
  가을: 9,
  겨울: 12,
}
const YEAR = '(?:19|20|21)\\d{2}'

/** 구간의 한 끝 — '2027년 가을', '내년 3월', 'fall 2027', 'next spring', 'March'. */
const EN_POINT = `(?:(?:early|mid|late|the|end\\s+of|start\\s+of|beginning\\s+of)[\\s-]+)*(?:(?<YEAR_BEFORE>${YEAR})\\s+|(?<CUE>next|this|last)\\s+)?(?<WORD>spring|summer|fall|autumn|winter|${EN_MONTH})\\b\\.?(?:,?\\s+(?:of\\s+)?(?<YEAR_AFTER>${YEAR}|next\\s+year|this\\s+year))?`
const KO_POINT = `(?:(?<YEAR_BEFORE>${YEAR})\\s*년\\s*|(?<CUE>내후년|후년|내년|올해|작년|지난해?|다음\\s*해)\\s*)?(?:(?<WORD>봄|여름|가을|겨울)|(?<MONTH>1[0-2]|[1-9])\\s*월)(?:\\s*(?:초|말|중순))?`
const named = (pattern: string, tag: string) => pattern.replace(/\(\?<([A-Z_]+)>/g, `(?<$1${tag}>`)
const JOINED = [
  new RegExp(
    `(?<BETWEEN>\\bbetween\\s+)?\\b${named(EN_POINT, '1')}\\s*(?:(?<AND>and)|to|through|thru|until|till|[-–~])\\s*${named(EN_POINT, '2')}`,
    'gi'
  ),
  new RegExp(
    `(?<!\\d)${named(KO_POINT, '1')}\\s*(?:부터|에서|[-–~])\\s*${named(KO_POINT, '2')}`,
    'g'
  ),
]
const EN_SEASON = 'spring|summer|fall|autumn|winter'
/** 철 하나 — 해나 'next', 'in the' 가 붙은 것만('fall in love', 'spring clean' 이 아니게). */
const ONE_SEASON = [
  new RegExp(
    `\\b(?:(?:in|by|this|until|before|during|for|or)\\s+)(?:the\\s+)?(?:(?:early|mid|late)[\\s-]+)?(?<CUE1>next|this)?\\s*(?<WORD1>spring|summer|fall|autumn|winter)\\b(?!\\s+(?:break|for|in\\s+love))(?:,?\\s+(?:of\\s+)?(?<YEAR_AFTER1>${YEAR}|next\\s+year|this\\s+year))?`,
    'gi'
  ),
  new RegExp(
    `\\b(?<CUE1>next|this)\\s+(?<WORD1>spring|summer|fall|autumn|winter)\\b|\\b(?<WORD2>spring|summer|fall|autumn|winter)\\s+(?:of\\s+)?(?<YEAR_AFTER2>${YEAR})\\b`,
    'gi'
  ),
  // 'and summer?', 'spring or fall?' — 철만으로 된 짧은 물음.
  new RegExp(
    `^\\s*(?:(?:and|or|so|then|what\\s+about|how\\s+about)\\s+)*(?:the\\s+)?(?<WORD1>${EN_SEASON})\\s*(?:(?:or|and|vs\\.?)\\s+(?:the\\s+)?(?<WORD2>${EN_SEASON})\\s*)?[?.!]*\\s*$`,
    'gi'
  ),
  // '그럼 여름은 어때요?' — 한국어도 같다.
  /^\s*(?:(?:그럼|그러면|그리고|근데|혹시|아니면)\s*)?(?<WORD1>봄|여름|가을|겨울)(?:은|엔|에는?|이면|이라면)?\s*(?:요|어때요?|어떤가요|어떨까요?|좋[가-힣]+|괜찮[가-힣]+)?\s*[?？.!]*\s*$/g,
  // 'a summer wedding, which saturday?' — 전치사 없이 일에 붙은 철.
  new RegExp(`\\b(?<WORD1>${EN_SEASON})\\s+(?:wedding|move|trip|vacation|launch)\\b`, 'gi'),
  // 'how is my summer going to be', 'what will spring bring me', 'what about our winter?'.
  new RegExp(
    `\\b(?:how|what)(?:['’]?s|\\s+(?:is|are|will|does|about|would))\\s+(?:(?:my|our|the|this)\\s+)?(?<WORD1>${EN_SEASON})\\b(?!\\s+(?:break|clean\\w*|in\\s+love))`,
    'gi'
  ),
  // 'last summer', '지난 여름' — 지난 일을 물을 때만 읽는다.
  new RegExp(`\\b(?<CUE1>last)\\s+(?<WORD1>${EN_SEASON})\\b`, 'gi'),
  /(?:(?<YEAR_BEFORE1>(?:19|20|21)\d{2})\s*년|(?<CUE1>내후년|후년|내년|올해|다가오는|오는|이번|지난|(?<![가-힣])올))\s*(?<WORD1>봄|여름|가을|겨울)/g,
  // 해 없이 말한 철 — '가을에 결혼하려는데', '봄 토요일'. '봄날', '가을 타나' 는 아니다.
  /(?<![가-힣\d])(?<!(?:년|해|전|는|은|번|난|올)\s*)(?<WORD1>봄|여름|가을|겨울)(?=(?:에|엔|에는|쯤|즈음|까지|이나)(?![가-힣])|(?:은|는)?\s*(?:어때|어떨|어떻|어떤가)|(?:이|가)\s*(?:나[을은아]|낫|좋)|\s+(?:[월화수목금토일]요일|주말|평일|결혼|이사|여행|휴가)|휴가|\s*운세)/g,
]

interface Point {
  month: number
  season: boolean
  year?: number
}
const RELATIVE: Readonly<Record<string, number>> = { 내후년: 2, 후년: 2, 내년: 1, 올해: 0, 올: 0 }

/** 'next' 와 '오는'은 해가 아니라 다음에 오는 그때다. 지난 때를 말하면 null — 지난 일을 물을 때(over)만 받는다. */
function pointOf(
  g: Record<string, string | undefined>,
  tag: string,
  thisYear: number,
  over = false
) {
  const word = (g[`WORD${tag}`] ?? '').toLowerCase()
  const digits = g[`MONTH${tag}`]
  const month = digits ? Number(digits) : (SEASON[word] ?? EN_MONTHS.indexOf(word.slice(0, 3)) + 1)
  if (!month) return null
  const cue = (g[`CUE${tag}`] ?? '').toLowerCase()
  if (!over && /last|작년|지난/.test(cue)) return null
  const said = (g[`YEAR_BEFORE${tag}`] ?? g[`YEAR_AFTER${tag}`] ?? '').toLowerCase()
  const year = /^\d/.test(said)
    ? Number(said)
    : /^next/.test(said) || /다음\s*해/.test(cue)
      ? thisYear + 1
      : /^this/.test(said)
        ? thisYear
        : cue in RELATIVE
          ? thisYear + RELATIVE[cue]
          : undefined
  const point: Point = { month, season: word in SEASON }
  return year === undefined ? point : { ...point, year }
}

const at = (year: number, month: number) => year * 12 + month - 1
const monthAt = (k: number): NamedMonth => ({ year: Math.floor(k / 12), month: (k % 12) + 1 })
const lastOf = (p: Point) => (p.season ? 2 : 0)
/** 이보다 길면 달이 아니라 해를 묻는 말이다. */
const MOST = 12

/** 달들 — 지난 달은 빼고(지난 일을 물으면 오는 달을 빼고), 남는 것이 없거나 한 해가 넘으면 빈 목록. */
function monthsFrom(from: number, through: number, now: number, over = false): NamedMonth[] {
  const [first, last] = over ? [from, Math.min(through, now)] : [Math.max(from, now), through]
  const n = last - first + 1
  return n > 0 && n <= MOST ? Array.from({ length: n }, (_, i) => monthAt(first + i)) : []
}

export interface SpanTalk {
  /** 앞 대화가 짚은 한 해 — "how's 2031?" 뒤의 'and in the fall?' 은 2031년 가을이다. */
  year?: number
  /** 지난 일을 묻나 — 'why was last summer so hard', '올해 여름에 왜 헤어졌을까'. */
  over?: boolean
}

/** 질문이 말한 구간이나 철의 달들 — 없으면 []. today 는 보는 사람의 날짜. */
export function askedSpan(text: string, today: string, talk: SpanTalk = {}): NamedMonth[] {
  const [ty, tm] = today.split('-').map(Number)
  const now = at(ty, tm)
  /** 해가 없으면 다음에 오는 그때 — 철은 아직 안 끝났으면 지금의 것. */
  const upcoming = (p: Point) => {
    const k = at(p.year ?? ty, p.month)
    return p.year === undefined && k + lastOf(p) < now ? k + 12 : k
  }
  for (const re of JOINED)
    for (const m of text.matchAll(re)) {
      const g = m.groups ?? {}
      // 'between' 이 없는 'and' 는 구간이 아니라 두 때다.
      if (g.AND && !g.BETWEEN) continue
      const [a, b] = [pointOf(g, '1', ty), pointOf(g, '2', ty)]
      if (!a || !b) continue
      let from = upcoming(a)
      let through: number
      if (b.year === undefined) {
        through = at(Math.floor(from / 12), b.month)
        if (through < from) through += 12
      } else {
        through = at(b.year, b.month)
        if (a.year === undefined) {
          from = at(b.year, a.month)
          if (from > through) from -= 12
        }
      }
      if (talk.over && a.year === undefined && b.year === undefined && from > now) {
        from -= 12
        through -= 12
      }
      return monthsFrom(from, through + lastOf(b), now, talk.over)
    }
  /** 철 하나의 석 달. */
  const seasonMonths = (p: Point, cue: string): NamedMonth[] => {
    if (talk.over) {
      // 작년 봄은 그해 열두 달이 답한다(lifeYearQuery) — 여기서는 올해나 가장 최근의 그 철만.
      if (/작년/.test(cue) || (p.year !== undefined && p.year !== ty)) return []
      const k = at(ty, p.month)
      // '지난 겨울'은 지금의 겨울이 아니라 그 앞의 겨울이다.
      const from = k > now || (/last|지난/.test(cue) && k + lastOf(p) >= now) ? k - 12 : k
      return monthsFrom(from, from + lastOf(p), now, true)
    }
    // 12월에 말한 '올여름'은 오는 여름이다.
    const lateYear = /^올/.test(cue) && at(ty, p.month) + lastOf(p) < now
    const from =
      p.year === undefined && talk.year !== undefined && !/next|this|오는|이번/.test(cue)
        ? at(talk.year, p.month)
        : lateYear
          ? at(ty + 1, p.month)
          : upcoming(p)
    return monthsFrom(from, from + lastOf(p), now)
  }
  // 철은 둘까지 — 'spring or fall?' 은 두 철을 견주는 말이다.
  const seasons: NamedMonth[][] = []
  for (const re of ONE_SEASON)
    for (const m of text.matchAll(re)) {
      const g = m.groups ?? {}
      const end = (m.index ?? 0) + m[0].length
      if (!talk.over && isToldTime(text, m.index ?? 0, end)) continue
      for (const tag of ['1', '2']) {
        const p = pointOf(g, tag, ty, talk.over)
        const months = p ? seasonMonths(p, (g[`CUE${tag}`] ?? '').toLowerCase()) : []
        if (months.length && !seasons.some((s) => sameStart(s, months))) seasons.push(months)
      }
      if (seasons.length > 1) break
    }
  return seasons
    .slice(0, 2)
    .flat()
    .sort((a, b) => at(a.year, a.month) - at(b.year, b.month))
}
/** 지난 해의 철 — 묻는 때를 읽을 때는 그해 열두 달이 답하므로 읽지 않는 꼴(ONE_SEASON). */
const PAST_SEASON: readonly RegExp[] = [
  /(?<CUE1>재작년|작년|지난해)\s*(?<WORD1>봄|여름|가을|겨울)/g,
  new RegExp(`\\b(?<WORD1>${EN_SEASON})\\s+(?:of\\s+)?(?<YEAR_AFTER1>last\\s+year)\\b`, 'gi'),
]
/**
 * 글에 적힌 철의 달들 — 묻는 철인지, 말해 둔 지난 철인지 가리지 않는다(writtenTimes). 해가 없으면 말해 둔 지난 일은 가장
 * 최근의 그 철, 나머지는 다음에 오는 그 철이다. 많아야 둘.
 */
export function writtenSeasons(text: string, today: string): NamedMonth[][] {
  const [ty, tm] = today.split('-').map(Number)
  const now = at(ty, tm)
  const out: NamedMonth[][] = []
  const startOf = (p: Point, cue: string, told: boolean): number => {
    if (/재작년/.test(cue)) return at(ty - 2, p.month)
    if (/작년|지난해/.test(cue)) return at(ty - 1, p.month)
    if (p.year !== undefined) return at(p.year, p.month)
    const own = at(ty, p.month)
    if (/last|지난/.test(cue)) return own + lastOf(p) >= now ? own - 12 : own
    if (told) return own > now ? own - 12 : own
    return own + lastOf(p) < now ? own + 12 : own
  }
  for (const re of [...PAST_SEASON, ...ONE_SEASON])
    for (const m of text.matchAll(re)) {
      const g = m.groups ?? {}
      const told = isToldTime(text, m.index ?? 0, (m.index ?? 0) + m[0].length)
      for (const tag of ['1', '2']) {
        const lastYear = /^last/i.test(g[`YEAR_AFTER${tag}`] ?? '')
        const cue = lastYear ? '작년' : (g[`CUE${tag}`] ?? '').toLowerCase()
        const p = pointOf(g, tag, ty, true)
        if (!p?.season) continue
        const from = startOf(p, cue, told)
        const months = [0, 1, 2].map((i) => monthAt(from + i))
        if (!out.some((s) => sameStart(s, months))) out.push(months)
      }
    }
  return out.slice(0, 2)
}
const sameStart = (a: readonly NamedMonth[], b: readonly NamedMonth[]): boolean =>
  a[0].year === b[0].year && a[0].month === b[0].month

// ─── 요일 ─────────────────────────────────────────────────────────────────────────────

const EN_DAYS = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur']
const KO_DAYS = '일월화수목금토'
/**
 * 바라는 요일(0 = 일요일) — '토요일이면 좋겠어요', 'a Saturday', '주말'. 정해진 하루('이번 주 토요일')와 늘 하는
 * 일('매주 토요일', 'every weekend')은 아니다.
 */
export function wishedWeekdays(text: string): number[] {
  const got = new Set<number>()
  const plain = text
    .replace(
      /\b(?:this|next|last|every|each|most)\s+(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day|week(?:end|day))s?\b/gi,
      ' '
    )
    .replace(
      /(?:이번|다음|다다음|지난|매)\s*주?\s*(?:[월화수목금토일]요일|주말)|(?:[월화수목금토일]요일|주말)\s*마다/g,
      ' '
    )
  for (const m of plain.matchAll(/\b(sun|mon|tues|wednes|thurs|fri|satur)days?\b/gi))
    got.add(EN_DAYS.indexOf(m[1].toLowerCase()))
  for (const m of plain.matchAll(/([월화수목금토일])요일/g)) got.add(KO_DAYS.indexOf(m[1]))
  if (/\bweekends?\b|주말(?!\s*부부)/i.test(plain)) for (const d of [6, 0]) got.add(d)
  if (/\bweekdays?\b|평일/i.test(plain)) for (const d of [1, 2, 3, 4, 5]) got.add(d)
  return [...got].sort((a, b) => a - b)
}
export const weekdayNo = (ymd: string): number => new Date(`${ymd}T00:00:00Z`).getUTCDay()

// ─── 하루와 마감 ────────────────────────────────────────────────────────────────────────

const DAY = '(3[01]|[12]\\d|0?[1-9])'
/** 글이 말한 날짜 — 'may 15', '15 May', '5/15', '5월 15일'. 해는 today 뒤에 처음 오는 것. */
const EN_DATE = `(?:(${EN_MONTH})\\.?\\s+(?:the\\s+)?${DAY}(?:st|nd|rd|th)?(?![\\d:])|${DAY}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${EN_MONTH})\\b|(?<![\\d/.$])(1[0-2]|0?[1-9])/${DAY}(?![\\d/%]))`
const KO_DATE = `(?<!\\d)(1[0-2]|[1-9])\\s*월\\s*(?:${DAY}\\s*일|(말))`

function dateFrom(month: number, day: number, today: string): string {
  const ty = Number(today.slice(0, 4))
  const ymd = (y: number) => {
    const last = new Date(Date.UTC(y, month, 0)).getUTCDate()
    return `${y}-${String(month).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
  }
  return ymd(ty) >= today ? ymd(ty) : ymd(ty + 1)
}
const enDate = (g: ReadonlyArray<string | undefined>, today: string) => {
  const month = g[4]
    ? Number(g[4])
    : EN_MONTHS.indexOf((g[0] ?? g[3] ?? '').slice(0, 3).toLowerCase()) + 1
  return dateFrom(month, Number(g[1] ?? g[2] ?? g[5]), today)
}
const koDate = (g: ReadonlyArray<string | undefined>, today: string) =>
  dateFrom(Number(g[0]), g[2] ? 31 : Number(g[1]), today)

/** 짚은 하루하루 — 달만 말한 것('3월 말')은 아니다. */
export function namedDates(text: string, today: string): string[] {
  const en = [...text.matchAll(new RegExp(`\\b${EN_DATE}`, 'gi'))].map((m) =>
    enDate(m.slice(1), today)
  )
  const ko = [...text.matchAll(new RegExp(KO_DATE, 'g'))].flatMap((m) =>
    m[3] ? [] : [koDate(m.slice(1), today)]
  )
  return [...new Set([...en, ...ko])].sort()
}

/** 이보다 먼 마감까지는 날마다 적지 않는다. */
const DEADLINE_DAYS = 45
const EN_BY = new RegExp(
  `\\b(?:by|before|until|till|due(?:\\s+on)?|no\\s+later\\s+than|(?:is|are)\\s+up(?:\\s+on)?|ends?(?:\\s+on)?|expires?(?:\\s+on)?)\\s+(?:the\\s+)?${EN_DATE}`,
  'i'
)
const KO_BY = new RegExp(`${KO_DATE}\\s*(?:까지|전|안에|에\\s*(?:끝나|마감))`)
/** 대화가 말한 가장 새 마감('an answer by january 29', '1월 29일까지') — 오늘부터 45일 안의 것만. */
export function deadlineOf(texts: readonly string[], today: string): string | null {
  const last = addDaysYmd(today, DEADLINE_DAYS)
  for (const text of texts) {
    const [en, ko] = [EN_BY.exec(text), KO_BY.exec(text)]
    const ymd = en ? enDate(en.slice(1), today) : ko ? koDate(ko.slice(1), today) : ''
    if (ymd && ymd <= last) return ymd
  }
  return null
}
