/** 날짜끼리의 어긋남 — 없는 날짜, 요일, 거꾸로 된 기간, 기간 밖의 날, 지난 날의 권유. 순수. */
import {
  datedMonths,
  dayNumber,
  lastDay,
  spanIn,
  WEEKDAYS,
  whensOf,
  ymd,
  yearsIn,
  yearsOfTalk,
  type Span,
  type When,
  type YearContext,
} from './dates'
import type { Sentence } from './text'
import type { AnswerLang, FindingKind } from './types'

/** 규칙이 돌려주는 것 — 자리는 문장 안의 자리다. */
export interface Hit {
  kind: FindingKind
  data: string
  at: number
  end: number
}

const weekdayOfYmd = (day: string) => (((dayNumber(day) + 4) % 7) + 7) % 7
const dateWord = (day: string, lang: AnswerLang) => {
  const [y, m, d] = day.split('-').map(Number)
  if (lang === 'ko') return `${y}년 ${m}월 ${d}일 ${WEEKDAYS.ko[weekdayOfYmd(day)]}`
  const month = new Date(`${day}T00:00:00Z`).toLocaleString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  })
  return `${WEEKDAYS.en[weekdayOfYmd(day)]}, ${month} ${d}, ${y}`
}

const KO_DAY_AFTER = /^\s*(?:\(\s*([일월화수목금토])(?:요일)?\s*\)|([일월화수목금토])요일)/
const KO_DAY_BEFORE = /([일월화수목금토])요일인?\s*$/
const EN_NAME = `(${WEEKDAYS.en.join('|')})`
const EN_DAY_BEFORE = new RegExp(
  `\\b${EN_NAME},?\\s+(?:the\\s+\\d{1,2}(?:st|nd|rd|th)?\\s+of\\s+)?$`
)
const EN_DAY_AFTER = new RegExp(
  `^(?:\\s*\\(\\s*(?:a\\s+)?${EN_NAME}\\s*\\)|,?\\s+(?:is|was|falls on)\\s+a\\s+${EN_NAME}|,\\s+a\\s+${EN_NAME})`
)

/** 날짜 바로 옆에 적힌 요일의 번호(일=0). */
function weekdayBeside(
  text: string,
  at: number,
  end: number,
  lang: AnswerLang
): { day: number; at: number; end: number } | null {
  const after = (lang === 'ko' ? KO_DAY_AFTER : EN_DAY_AFTER).exec(text.slice(end))
  const before = after
    ? null
    : (lang === 'ko' ? KO_DAY_BEFORE : EN_DAY_BEFORE).exec(text.slice(0, at))
  const hit = after ?? before
  if (!hit) return null
  const word = hit.slice(1).find(Boolean) as string
  const day = lang === 'ko' ? '일월화수목금토'.indexOf(word) : WEEKDAYS.en.indexOf(word)
  return after ? { day, at, end: end + after[0].length } : { day, at: hit.index, end }
}

/** 달 없이 적힌 날과 요일 — '9일 토요일' · 'Tuesday the 29th'. 앞에 나온 달을 빌린다. */
const BARE: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<![\d월]\s?)(\d{1,2})일\s*(?:\(\s*([일월화수목금토])(?:요일)?\s*\)|([일월화수목금토])요일)/g,
  en: new RegExp(`\\b${EN_NAME}\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+of)`, 'g'),
}

const NEXT_MONTH = /다음\s?달|이달|그달|지난달|next month|following month|month after/i

interface MonthTold {
  month: number
  years: readonly number[]
}
const monthsIn = (whens: readonly When[]): MonthTold[] =>
  whens.flatMap((w) => [
    { month: w.from.month, years: w.years },
    { month: w.to.month, years: w.years.map((y) => (w.to.month < w.from.month ? y + 1 : y)) },
  ])

function weekdayHits(
  s: Sentence,
  whens: readonly When[],
  months: readonly MonthTold[],
  lang: AnswerLang
): Hit[] {
  const out: Hit[] = []
  const judge = (
    years: readonly number[],
    month: number,
    date: number,
    said: number,
    at: number,
    end: number
  ) => {
    const days = years.filter((y) => date <= lastDay(y, month)).map((y) => ymd(y, month, date))
    if (!days.length || days.some((d) => weekdayOfYmd(d) === said)) return
    out.push({ kind: 'weekday', data: days.map((d) => dateWord(d, lang)).join(' / '), at, end })
  }
  // 바로 앞에 적은 날 — 뒤따르는 '10일(화)'은 그 달이다. 더 작은 날이면 다음 달일 수도 있다.
  const anchors: { at: number; month: number; day: number; years: readonly number[] }[] = []
  for (const w of whens)
    for (const p of w.range ? [w.from, w.to] : [w.from]) {
      if (p.day === null) continue
      const day = p.day
      const beside = weekdayBeside(s.text, p.at, p.end, lang)
      const years =
        p.year !== null
          ? [p.year]
          : p === w.to && w.range
            ? w.years.map((y) => (w.to.month < w.from.month ? y + 1 : y))
            : w.years
      if (beside) judge(years, p.month, day, beside.day, beside.at, beside.end)
      const fit = beside
        ? years.filter(
            (y) => day <= lastDay(y, p.month) && weekdayOfYmd(ymd(y, p.month, day)) === beside.day
          )
        : years
      anchors.push({ at: p.at, month: p.month, day, years: fit.length ? fit : years })
    }
  for (const m of s.text.matchAll(BARE[lang])) {
    const date = Number(lang === 'ko' ? m[1] : m[2])
    const word = lang === 'ko' ? (m[2] ?? m[3]) : m[1]
    const said = lang === 'ko' ? '일월화수목금토'.indexOf(word) : WEEKDAYS.en.indexOf(word)
    if (!date || date > 31) continue
    const monthTold = whens.filter((w) => w.at < m.index)
    const anchor = anchors.filter((a) => a.at < m.index).at(-1)
    const near =
      anchor &&
      anchor.at === monthTold.at(-1)?.at &&
      !NEXT_MONTH.test(s.text.slice(anchor.at, m.index))
        ? anchor
        : null
    // 앞의 날이 없으면 같은 문단에서 말한 달과 그다음 달 어디에도 그 요일이 없을 때만.
    const places = near
      ? near.years.map((y) => ({ y, month: near.month, plus: date > near.day ? [0] : [0, 1] }))
      : [...months, ...monthsIn(monthTold)].flatMap((t) =>
          t.years.map((y) => ({ y, month: t.month, plus: [0, 1] }))
        )
    const options = [
      ...new Set(
        places.flatMap((t) =>
          t.plus
            .map((k) => ({
              y: t.y + Math.floor((t.month - 1 + k) / 12),
              m: ((t.month - 1 + k) % 12) + 1,
            }))
            .filter((x) => date <= lastDay(x.y, x.m))
            .map((x) => ymd(x.y, x.m, date))
        )
      ),
    ]
    if (!options.length || options.some((d) => weekdayOfYmd(d) === said)) continue
    out.push({
      kind: 'weekday',
      data: options.map((d) => dateWord(d, lang)).join(' / '),
      at: m.index,
      end: m.index + m[0].length,
    })
  }
  return out
}

/** 앞에 말한 기간 안에서 고른다는 말. */
const INSIDE: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /그\s?중(?:에서도?|에|엔)?|(?:그|이)\s가운데(?:서도?|에서도?)?|(?:그|이)\s(?:안|사이|기간)(?:에서도?|에|엔|\s안에서)/,
  en: /\bwith(?:in)?\s(?:it|that|this|those)\b|\bof those\b|\bin that (?:window|stretch|span|time|period)\b|\binside (?:it|that)\b|\bwith\b[^.;]{0,80}\b(?:as|being) the (?:best|strongest)\b|\b(?:the|its) (?:best|strongest) days?\b/i,
}
const overlaps = (a: Span, b: Span) => a.from <= b.through && b.from <= a.through

const isPast = (w: When, today: string) => {
  const spans = w.years.map((y) => spanIn(w, y))
  return spans.every((x) => x !== null && x.through < today)
}
/** 앞으로 하라는 말 — 문장의 끝에서만 본다. */
const ADVICE: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:하세요|보세요|두세요|잡으세요|쓰세요|고르세요|옮기세요|미루세요|피하세요|정하세요|시작하세요|맞추세요|으세요|권해요|추천해요|게 좋아요|좋겠어요)[.!"”’)\s]*$/,
  en: /^(?:["“(]?\s*)?(?:(?:So|Then|And|Instead|For now|Personally),?\s+)?(?:Pick|Choose|Plan|Book|Set|Start|Use|Aim|Go|Keep|Schedule|Sign|Wait|Hold|Avoid|Skip|Send|Talk|Tell|Ask|Make|Put|Open|Apply|Try|Take|Save|Move|Write|Call|Check|Leave|Do|Don't|Give|Finish|Meet)\b/,
}

export interface CalendarState {
  years: YearContext
  /** 같은 문단에서 마지막으로 말한 기간. */
  span: When | null
  /** 같은 문단에서 말한 달들. */
  months: MonthTold[]
}
/** talk = 앞의 대화와 이번 물음(마지막). */
export function startCalendar(talk: readonly string[], today: string): CalendarState {
  const text = talk.join('\n')
  return {
    years: {
      block: -1,
      year: null,
      told: new Set(yearsOfTalk(text, today)),
      asked: new Set(yearsOfTalk(talk.at(-1) ?? '', today)),
      dated: new Set([...datedMonths(text, 'ko'), ...datedMonths(text, 'en')]),
    },
    span: null,
    months: [],
  }
}
/** 답의 첫머리 — 물음을 받아 어느 해의 이야기인지 말하는 곳. */
const OPENING = 2

export function calendarHits(
  s: Sentence,
  state: CalendarState,
  lang: AnswerLang,
  today: string
): Hit[] {
  if (state.years.block !== s.block) {
    state.years = { ...state.years, block: s.block, year: null }
    state.span = null
    state.months = []
  }
  const years = yearsIn(s.text, lang).map((x) => x.year)
  const { told, asked, dated } = state.years
  state.years = {
    ...state.years,
    told: new Set([...told, ...years]),
    asked: s.block <= OPENING ? new Set([...asked, ...years]) : asked,
    dated: new Set([...dated, ...datedMonths(s.text, lang)]),
  }
  const whens = whensOf(s, state.years, lang, today)
  const out = weekdayHits(s, whens, state.months, lang)
  const inside = INSIDE[lang].exec(s.text)
  for (const w of whens) {
    const spans = w.years.map((y) => spanIn(w, y))
    if (spans.every((x) => x === null)) {
      out.push({
        kind: 'no_such_date',
        data: lang === 'ko' ? '달력에 없는 날짜' : 'no such day in the calendar',
        at: w.at,
        end: w.end,
      })
      continue
    }
    const { from, to } = w
    if (
      w.range &&
      from.year !== null &&
      to.year !== null &&
      spans.every((x) => x !== null && x.through < x.from)
    )
      out.push({
        kind: 'span_backwards',
        data: lang === 'ko' ? '끝이 시작보다 앞선다' : 'the end comes before the start',
        at: w.at,
        end: w.end,
      })
    // 기간을 말하고 그 안에서 고른 날 — 될 수 있는 해 어느 짝으로도 겹치지 않을 때만.
    const outer = whens.filter((x) => x.range && x.end <= w.at).at(-1) ?? state.span
    if (
      inside &&
      outer &&
      outer !== w &&
      inside.index < w.at &&
      (outer.at < inside.index || outer === state.span)
    ) {
      const outers = outer.years.flatMap((y) => spanIn(outer, y) ?? [])
      const mine = spans.flatMap((x) => x ?? [])
      if (!mine.some((a) => outers.some((b) => overlaps(a, b))))
        out.push({
          kind: 'outside_span',
          data: outers.map((x) => `${x.from}~${x.through}`).join(' / '),
          at: w.at,
          end: w.end,
        })
    }
    if (ADVICE[lang].test(s.text) && isPast(w, today))
      out.push({
        kind: 'past_advice',
        data:
          lang === 'ko' ? `오늘은 ${dateWord(today, 'ko')}` : `today is ${dateWord(today, 'en')}`,
        at: w.at,
        end: w.end,
      })
  }
  const last = years.at(-1)
  if (last !== undefined) state.years = { ...state.years, year: last }
  state.span = whens.filter((w) => w.range).at(-1) ?? state.span
  state.months.push(...monthsIn(whens))
  return out
}
