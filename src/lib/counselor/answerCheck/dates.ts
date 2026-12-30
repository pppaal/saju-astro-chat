/**
 * 문장 속의 때 — '2028년 6월 5일부터 8월 31일까지', 'March 5 to April 3'. 순수.
 *
 * 해를 말하지 않은 때는 해가 될 수 있는 것을 모두 들고 다닌다(years). 하나로 정할 수 없는 때를 틀렸다고 하지 않으려고.
 */
import type { AnswerLang } from './types'
import type { Sentence } from './text'

const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
export const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
/** 줄인 이름은 날이 뒤따를 때만 달이다 — 'May' 와 'March' 는 다른 뜻으로도 쓴다. */
const MONTH_EN = `(?:${MONTHS_EN.join('|')}|(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\b\\.?(?=\\s\\d))`
const monthOfEn = (w: string) => MONTHS_EN.findIndex((m) => m.slice(0, 3) === w.slice(0, 3)) + 1

export const WEEKDAYS: Readonly<Record<AnswerLang, readonly string[]>> = {
  ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
}

/** 글에 적힌 하루나 한 달 — day 가 null 이면 그 달 전체. */
export interface Point {
  /** 글에 적힌 해. */
  year: number | null
  month: number
  day: number | null
  at: number
  end: number
}
/** 때 — 하루, 한 달, 또는 '~부터 ~까지'. */
export interface When {
  from: Point
  to: Point
  at: number
  end: number
  range: boolean
  /** 될 수 있는 해(from 의 해). */
  years: readonly number[]
}

const KO_POINT =
  '(?:(?<y>(?:19|20)\\d\\d)년\\s*)?(?<m>\\d{1,2})월(?!급|요일|세)(?:\\s*(?<d>\\d{1,2})일(?!간|씩|\\s*(?:동안|만에|정도)))?'
const EN_POINT = `(?<mn>${MONTH_EN})(?:\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:|\\s*(?:percent|%)))?(?:,?\\s+(?<y>(?:19|20)\\d\\d))?`
const POINT: Readonly<Record<AnswerLang, RegExp>> = {
  ko: new RegExp(`(?<![\\d~.])${KO_POINT}`, 'g'),
  en: new RegExp(`\\b${EN_POINT}(?!\\w)`, 'g'),
}
/** '9~11월' — 앞의 숫자에는 '월'이 없다. */
const KO_BARE_FROM = /(?<![\d.])(?:((?:19|20)\d\d)년\s*)?(\d{1,2})(?:월)?\s*[~∼–-]\s*$/
/** 두 때를 잇는 말. */
const LINK: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /^(?:\([^)]{1,6}\))?\s*(?:부터|에서|[~∼–-])\s*$/,
  en: /^(?:\s*(?:[–—-]|to|through|until|till|and)\s*)$/i,
}
/** 두 번째 때에 달이 없다 — '11월 1일부터 27일까지' · 'March 5–20'. */
const TAIL_DAY: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /^(?:\([^)]{1,6}\))?\s*(?:부터|에서|[~∼–-])\s*(\d{1,2})일(?!간|씩|\s*(?:동안|만에|정도))/,
  en: /^\s*(?:[–—-]|to|through|until)\s*(\d{1,2})(?:st|nd|rd|th)?(?!\d|:|\s*(?:percent|%|days|weeks|months|years|[A-Z][a-z]))(?:,?\s+((?:19|20)\d\d))?/,
}
/** 'between A and B' 가 아니면 and 는 때를 잇지 않는다. */
const BETWEEN = /\bbetween\s+(?:the\s+)?(?:\w+day,?\s+)?$/i

function points(text: string, lang: AnswerLang): Point[] {
  return [...text.matchAll(POINT[lang])].flatMap((x) => {
    const g = x.groups as Record<string, string | undefined>
    const month = g.mn ? monthOfEn(g.mn) : Number(g.m)
    // 'may' 로 시작하는 문장 등 — 영어의 달은 날도 해도 없으면 앞에 때를 이르는 말이 있을 때만 달이다.
    if (month < 1 || month > 12) return []
    const at = x.index
    if (g.mn && (g.mn === 'May' || g.mn === 'March') && !g.d && !g.y)
      if (
        !/(?:\b(?:in|by|of|from|to|through|until|and|or|early|mid|late|since|before|after|around|for|is|are|next|this|last|between|every)|[–—,(|-])\s*$/i.test(
          text.slice(0, at)
        )
      )
        return []
    return [
      {
        year: g.y ? Number(g.y) : null,
        month,
        day: g.d ? Number(g.d) : null,
        at,
        end: at + x[0].length,
      },
    ]
  })
}

interface Loose extends Omit<When, 'years'> {}

/** 문장 속의 때를 나온 순서로 — 해는 아직 정하지 않는다. */
export function looseWhens(text: string, lang: AnswerLang): Loose[] {
  const all = points(text, lang)
  const out: Loose[] = []
  for (let i = 0; i < all.length; i++) {
    const a = all[i]
    const b = all[i + 1]
    const gap = b ? text.slice(a.end, b.at) : ''
    const linked =
      b &&
      LINK[lang].test(gap) &&
      (lang === 'ko' || !/and/i.test(gap) || BETWEEN.test(text.slice(0, a.at)))
    if (linked) {
      out.push({ from: a, to: b, at: a.at, end: b.end, range: true })
      i++
      continue
    }
    const tail = a.day !== null ? TAIL_DAY[lang].exec(text.slice(a.end)) : null
    if (tail) {
      const end = a.end + tail[0].length
      const to: Point = {
        year: tail[2] ? Number(tail[2]) : a.year,
        month: a.month,
        day: Number(tail[1]),
        at: a.end,
        end,
      }
      out.push({ from: a, to, at: a.at, end, range: true })
      continue
    }
    const bare = lang === 'ko' ? KO_BARE_FROM.exec(text.slice(0, a.at)) : null
    if (bare && Number(bare[2]) >= 1 && Number(bare[2]) <= 12 && a.year === null) {
      const at = bare.index
      const from: Point = {
        year: bare[1] ? Number(bare[1]) : null,
        month: Number(bare[2]),
        day: null,
        at,
        end: a.at,
      }
      out.push({ from, to: a, at, end: a.end, range: true })
      continue
    }
    out.push({ from: a, to: a, at: a.at, end: a.end, range: false })
  }
  return out
}

const YEAR: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)((?:19|20)\d\d)년/g,
  en: /(?<![\d$])((?:19|20)\d\d)(?!\d)/g,
}
export const yearsIn = (text: string, lang: AnswerLang): { year: number; at: number }[] =>
  [...text.matchAll(YEAR[lang])].map((m) => ({ year: Number(m[1]), at: m.index }))

/** '내년' · 'in two years' — 오늘의 해에서 몇 해 뒤인지. */
const FROM_NOW: Readonly<Record<AnswerLang, readonly (readonly [RegExp, number])[]>> = {
  ko: [
    [/올해|금년/, 0],
    [/내년|명년/, 1],
    [/내후년|후년/, 2],
  ],
  en: [
    [/\bthis year\b/i, 0],
    [/\bnext year\b/i, 1],
    [/\byear after next\b|\bin two years\b/i, 2],
  ],
}
/** 대화가 말한 해들 — 물음이 '2028년 5월'이라고 했으면 답은 해를 다시 적지 않는다. */
export function yearsOfTalk(talk: string, today: string): number[] {
  const now = Number(today.slice(0, 4))
  return (['ko', 'en'] as const).flatMap((lang) => [
    ...yearsIn(talk, lang).map((x) => x.year),
    ...FROM_NOW[lang].flatMap(([word, plus]) => (word.test(talk) ? [now + plus] : [])),
  ])
}

const NEXT_YEAR = /이듬해|다음\s?해|following year|year after|next year/i

/** 앞의 해에서 돌아오는 말 — 그 뒤의 날은 앞의 해가 아닐 수 있다. */
const STEP_BACK = /올해|내년|전에|먼저|this year|before|until then|first/i

/** 오늘 뒤로 처음 오는 그달 그날의 해 — 갓 지난 때(60일)는 올해도 된다. */
function nearYears(p: Point, today: string): number[] {
  const y = Number(today.slice(0, 4))
  const last = ymd(y, p.month, p.day ?? lastDay(y, p.month))
  if (last >= today) return [y]
  return dayNumber(today) - dayNumber(last) <= 60 ? [y, y + 1] : [y + 1]
}

/** 앞에서 흘러온 해 — 같은 문단의 마지막 해와, 답이 지금까지 말한 모든 해. */
export interface YearContext {
  block: number
  year: number | null
  /** 해를 적지 않은 날이 어느 해인지는 답 전체의 이야기로만 알 수 있다 — 계획이 후년 봄일 수 있다. */
  told: ReadonlySet<number>
  /** 물음과 답의 첫머리가 말한 해 — 아무리 멀어도 이 이야기의 해다('2031년 5월은 어때요?'). */
  asked: ReadonlySet<number>
  /** 달과 함께 말한 해 — '2031-5'. */
  dated: ReadonlySet<string>
}
export const datedMonths = (text: string, lang: AnswerLang): string[] =>
  looseWhens(text, lang).flatMap((w) =>
    [w.from, w.to].flatMap((p) => (p.year === null ? [] : [`${p.year}-${p.month}`]))
  )

/** 문장의 때마다 될 수 있는 해를 붙인다. */
export function whensOf(s: Sentence, before: YearContext, lang: AnswerLang, today: string): When[] {
  const said = yearsIn(s.text, lang)
  const heads = yearsIn(s.heading, lang).map((x) => x.year)
  return looseWhens(s.text, lang).map((w) => {
    const { from, to } = w
    if (from.year !== null) return { ...w, years: [from.year] }
    if (to.year !== null && w.range)
      return { ...w, years: [from.month > to.month ? to.year - 1 : to.year] }
    const near = nearYears(from, today)
    const here = said.filter((x) => x.at < w.at).at(-1)?.year
    const last = here ?? before.year
    const next = said.find((x) => x.at > w.at)?.year
    // 해를 말한 뒤 겨울을 넘겨 이어지는 글 — '2027년 12월 … 1월 5일'.
    const turned = from.month <= 3 || NEXT_YEAR.test(s.text.slice(0, w.at))
    const context = last === null ? heads : turned ? [last, last + 1] : [last]
    const thisYear = Number(today.slice(0, 4))
    // 같은 문장이 앞에서 해를 말했으면 그 해다. 아니면 될 수 있는 해를 모두 든다.
    if (here !== undefined && !STEP_BACK.test(s.text.slice(0, w.at)))
      return { ...w, years: context }
    const told =
      before.year === null
        ? [
            ...[...before.told].filter((y) => y >= thisYear && y <= thisYear + 3),
            ...[...before.asked].filter((y) => y >= thisYear),
            ...[...before.dated].flatMap((d) => {
              const [y, m] = d.split('-').map(Number)
              return m === from.month && y >= thisYear ? [y] : []
            }),
          ]
        : []
    return {
      ...w,
      years: [...new Set([...context, ...(next === undefined ? [] : [next]), ...near, ...told])],
    }
  })
}

export interface Span {
  from: string
  through: string
}
/** 그 해로 읽은 때. 없는 날짜면 null. */
export function spanIn(w: Loose, year: number): Span | null {
  const { from, to } = w
  const toYear = to.year ?? (to.month < from.month ? year + 1 : year)
  if (from.day !== null && from.day > lastDay(year, from.month)) return null
  if (to.day !== null && to.day > lastDay(toYear, to.month)) return null
  return {
    from: ymd(year, from.month, from.day ?? 1),
    through: ymd(toYear, to.month, to.day ?? lastDay(toYear, to.month)),
  }
}
