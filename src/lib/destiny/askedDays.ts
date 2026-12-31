/**
 * 질문이 말한 날들 — '3월 5일이나 12일', 'june 5-20', '50일 뒤', '추석', '어제'. 어느 날의 줄이 필요한지(sheetExtras)와,
 * 세어야 아는 날이 며칠인지(이름 붙은 날)를 낸다. 달과 해를 읽는 잣대는 lifeYearQuery 와 같다(saidMonths). 순수: 시계 없음.
 *
 * 확실히 읽히는 꼴만 읽는다. 못 읽은 말은 그대로 둔다 — 늘 가는 표가 있고, 틀린 날의 줄은 없느니만 못하다.
 */
import { weekdayNo, type DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { namedHolidays } from '@/lib/destiny/holidayDates'
import { isToldTime, type SaidMonth } from '@/lib/destiny/lifeYearQuery'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { lunarToSolar } from '@/lib/saju/lunarDate'

export interface AskedDay extends DayRange {
  /** 짚은 하루, 구간, 세거나 이름으로 부른 날, 지나간 날. */
  kind: 'day' | 'range' | 'counted' | 'past'
  /** 줄을 적을 동안 — 짚은 날과 그 둘레. */
  rows: DayRange
  /** 코드가 센 날의 이름 — '50일 뒤', 'Chuseok'. 날짜를 글로도 알려 준다. */
  name?: Readonly<Record<SheetLang, string>>
  /** 달수로 어림한 날('18개월 뒤') — 그날이 아니라 그달을 말한다. 적힌 날을 읽을 때만(writtenDays). */
  about?: true
}

export interface DayOptions {
  /** 보는 사람의 오늘. */
  today: string
  /** 이번 질문이 말한 달들과 그 자리(saidMonths) — 같은 글에서 읽은 것. */
  months: readonly SaidMonth[]
  /** 지난 일을 묻나 — 그러면 해 없이 말한 날은 가장 최근의 그날이다. */
  over: boolean
  /** 어느 날이 좋은지 고르라고 하나. */
  picking: boolean
  /** 묻는 날이 아니라 적힌 날을 모두 읽나(writtenDays) — 앞날도 지난날도, 말해 둔 일의 날도. */
  written?: true
}

const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const wide = (from: string, through: string, before: number, after: number): DayRange => ({
  from: addDaysYmd(from, -before),
  through: addDaysYmd(through, after),
})
/** 짚은 날 하나의 앞뒤 — 그 둘레의 날과 견줄 수 있게. 여럿을 짚었거나 세어야 아는 날은 조금만. */
const ONE = [10, 4] as const
const NEAR = [3, 3] as const
/** '3월 20일 전후로' — 앞뒤로 닷새. */
const ABOUT = [5, 5] as const
/** '3/31까지' — 그날까지의 두 주. */
const UNTIL = [14, 0] as const
/** 그날까지나 그날부터의 날을 고르라면 한 달. */
const MONTH = 30

// ─── 달과 날로 말한 것 ──────────────────────────────────────────────────────────────────

const DAY = '(3[01]|[12]\\d|0?[1-9])'
const EN_ORDINAL = '(?:st|nd|rd|th)'
/** 뒤에 오면 날이 아니라 개수나 시각이다. */
const EN_UNIT =
  '(?!\\s*(?:[ap]\\.?m\\b|%|(?:o.?clock|people|friends|guests|kids|days?|weeks?|months?|years?|hours?|minutes?|times?|more|other|k|dollars|bucks|miles?|km)\\b))'
const EN_AFTER_MONTH = new RegExp(
  `^\\s+(?:the\\s+)?${DAY}${EN_ORDINAL}?(?![\\d:/%])${EN_UNIT}`,
  'i'
)
const EN_BEFORE_MONTH = new RegExp(`(?<![\\d:/.])${DAY}${EN_ORDINAL}?\\s+(?:of\\s+)?$`, 'i')
/** '10일' — '10일 뒤', '10일 동안', '10일째' 는 날짜가 아니다. */
const KO_DAY = `${DAY}\\s*일(?!\\s*(?:뒤|후|전(?![가-힣])|동안|간|째|차|정도|이상|만에|내내|곱|씩))`
const KO_JOIN = '\\s*(?:[-–~,·/]|부터|에서)\\s*'
const KO_AFTER_MONTH = new RegExp(`^\\s*(?:${KO_DAY}|${DAY}(?=${KO_JOIN}${KO_DAY}))`)
const KO_LATER = new RegExp(`(?<![\\d./:])${KO_DAY}`, 'g')
/** 'march 5 or 12', 'june 5-20', 'feb 9th, 12th or 15th'. */
const EN_CHAIN = new RegExp(
  `^(?:\\s*,\\s*(?:(?:or|and)\\s+)?|\\s+(?:or|and|vs\\.?|versus|to|through|thru|until|till)\\s+|\\s*[-–~/&]\\s*)(?:the\\s+)?${DAY}${EN_ORDINAL}?(?![\\d:/%])${EN_UNIT}`,
  'i'
)
/** 'march 5th is out, how about the 12th' — 차례를 붙인 날. */
const EN_LATER = new RegExp(
  `\\bthe\\s+${DAY}${EN_ORDINAL}\\b(?!\\s+(?:of|house|birthday|anniversary|grade|floor|street|time|child|kid|date|month|year|week|day|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\\w*)`,
  'gi'
)
/** 두 날 사이가 구간인가. */
const RANGE_JOIN = /^\s*(?:부터|에서|[-–~]|to|through|thru|until|till)\s*(?:the\s+)?$/i
const PAIR_JOIN = /^\s*(?:and|하고|와|과|이랑|랑)\s*(?:the\s+)?$/i

interface Said {
  at: number
  end: number
  ymd: string
  /** 음력으로 말한 날의 이름 — 양력으로 며칠인지 글로도 알려 준다. */
  name?: AskedDay['name']
}

/** '음력 1월 15일' — 한국 달력으로 센 양력 날. 해를 말하지 않았으면 오늘 뒤(지난 일이면 앞)의 첫 그날. */
function lunarDate(m: SaidMonth, day: number, { today, over }: DayOptions): string | null {
  const thisYear = Number(today.slice(0, 4))
  const near = over ? [thisYear, thisYear - 1] : [thisYear - 1, thisYear, thisYear + 1]
  return (
    (m.dated && m.year !== thisYear ? [m.year] : near)
      .map((y) => lunarToSolar(y, m.month, day))
      .flatMap((r) => (r.ok ? [ymdOf(r.solar.year, r.solar.month, r.solar.day)] : []))
      .find((d) => (m.dated && m.year !== thisYear) || (over ? d <= today : d >= today)) ?? null
  )
}

/** 숫자로만 쓴 날짜('3/15', '2027-03-15', '15/3/2027')의 날. */
function dayInside(said: string, month: number): number | undefined {
  const n = said.match(/\d+/g)?.map(Number) ?? []
  if (/^\d{4}/.test(said)) return n[2]
  if (n.length < 2 || !/^\d{1,2}\s?[./-]\s?\d{1,2}(?!\d)/.test(said)) return undefined
  return said.includes('/') && n[0] === month ? n[1] : n[0]
}

/** 해를 말하지 않은 날은 오늘 뒤에 처음 오는 그날(지난 일이면 가장 최근의 그날). 없는 날이면 다음에 있는 해. */
function dateOf(m: SaidMonth, day: number, today: string, over: boolean): string | null {
  if (day < 1 || day > lastDay(2000, m.month)) return null
  const fits = (y: number) => day <= lastDay(y, m.month)
  if (m.dated) return fits(m.year) ? ymdOf(m.year, m.month, day) : null
  const step = over ? -1 : 1
  const wrong = (y: number) => {
    const d = ymdOf(y, m.month, day)
    return !fits(y) || (over ? d > today : d < today)
  }
  const thisYear = Number(today.slice(0, 4))
  let year = over ? thisYear : Math.min(m.year, thisYear)
  while (wrong(year)) year += step
  return ymdOf(year, m.month, day)
}

/** 달과 함께 말한 날들과, 달 없이 이어 말한 날들('2월 10일이나 20일'). */
function saidDates(text: string, opts: DayOptions): Said[] {
  const { today, over } = opts
  const places = [...opts.months].sort((a, b) => a.at - b.at)
  const out: Said[] = []
  places.forEach((m, i) => {
    const [before, said, after] = [text.slice(0, m.at), text.slice(m.at, m.end), text.slice(m.end)]
    const inside = dayInside(said, m.month)
    // '3월 4월 중에' 의 4 는 날이 아니다 — 한국어 달 뒤에는 '일'이 붙은 수만 날이다.
    const next = (
      /월/.test(said) ? KO_AFTER_MONTH : /[a-z]/i.test(said) ? EN_AFTER_MONTH : KO_AFTER_MONTH
    ).exec(after)
    const prev = inside || next || !/[a-z]/i.test(said) ? null : EN_BEFORE_MONTH.exec(before)
    const day = inside ?? Number(next?.[1] ?? next?.[2] ?? prev?.[1] ?? 0)
    const lunar = /음력(?:으로)?\s*$/.test(before)
    const ymd = !day ? null : lunar ? lunarDate(m, day, opts) : dateOf(m, day, today, over)
    if (!ymd) return
    const first = {
      at: m.at - (prev?.[0].length ?? 0),
      end: m.end + (inside ? 0 : (next?.[0].length ?? 0)),
      ymd,
    }
    if (lunar) {
      const name = { en: `lunar ${m.month}/${day}`, ko: `음력 ${m.month}월 ${day}일` }
      out.push({ ...first, name })
      return
    }
    out.push(first)
    // 달을 한 번만 말한 날들 — 다음 달을 말하기 전까지.
    const until = places[i + 1]?.at ?? text.length
    const same = (d: number) => {
      const [y, month] = ymd.split('-').map(Number)
      return d <= lastDay(y, month) ? ymdOf(y, month, d) : null
    }
    const add = (at: number, end: number, d: number) => {
      const date = same(d)
      if (date && end <= until && !out.some((x) => x.ymd === date)) out.push({ at, end, ymd: date })
    }
    for (let end = first.end, c; (c = EN_CHAIN.exec(text.slice(end, until))); ) {
      const digits = c[0].search(/\d/)
      add(end + digits, end + c[0].length, Number(c[1]))
      end += c[0].length
    }
    const rest = text.slice(first.end, until)
    for (const re of [KO_LATER, EN_LATER])
      for (const c of rest.matchAll(re)) {
        const at = first.end + (c.index ?? 0)
        add(at, at + c[0].length, Number(c[1]))
      }
  })
  return out.sort((a, b) => a.at - b.at)
}

/** '~까지'의 날 — 그 뒤의 날은 답이 아니다. */
const KO_DUE = /^\s*(?:까지|전까지|안에|에\s*(?:끝나|만료|마감))/
const EN_DUE =
  /\b(?:by|before|until|till|due(?:\s+on)?|no\s+later\s+than|ends?(?:\s+on)?|expires?(?:\s+on)?|is\s+up(?:\s+on)?|deadline(?:\s+is)?(?:\s+on)?)\s+(?:the\s+)?$/i
const EN_DUE_AFTER = /^\s*(?:is\s+(?:the|my)\s+)?deadline\b/i
/** '3월 20일 이후로 언제가 좋아?' — 그 앞의 날은 답이 아니다. */
const KO_FROM = /^\s*(?:이후|부터|지나|넘어)/
const EN_FROM = /\b(?:after|from|starting(?:\s+(?:on|from))?)\s+(?:the\s+)?$/i

/** 그날 하루가 아니라 그 무렵을 말한다. */
const KO_ABOUT = /^\s*(?:전후|쯤|경|무렵|즈음|언저리|근처)/
const EN_ABOUT = /\b(?:around|about|near|close\s+to)\s+(?:the\s+)?$/i

function calendarDays(text: string, opts: DayOptions): AskedDay[] {
  const said = saidDates(text, opts)
  const out: AskedDay[] = []
  for (let i = 0; i < said.length; i++) {
    const [a, b] = [said[i], said[i + 1]]
    const between = b ? text.slice(a.end, b.at) : ''
    const paired =
      b &&
      PAIR_JOIN.test(between) &&
      (/\bbetween\s+(?:the\s+)?$/i.test(text.slice(0, a.at)) || /^\s*사이/.test(text.slice(b.end)))
    if (b && (RANGE_JOIN.test(between) || paired)) {
      // '3월 28일부터 5일까지' — 다음 달로 넘어간다.
      const [y, m, d] = b.ymd.split('-').map(Number)
      const through =
        b.ymd >= a.ymd ? b.ymd : ymdOf(m === 12 ? y + 1 : y, (m % 12) + 1, Math.min(d, 28))
      out.push({ kind: 'range', from: a.ymd, through, rows: { from: a.ymd, through } })
      i++
      continue
    }
    if (/\bweek\s+of\s+(?:the\s+)?$/i.test(text.slice(0, a.at))) {
      const through = addDaysYmd(a.ymd, 6)
      out.push({ kind: 'range', from: a.ymd, through, rows: { from: a.ymd, through } })
      continue
    }
    const due =
      KO_DUE.test(text.slice(a.end)) ||
      EN_DUE.test(text.slice(0, a.at)) ||
      EN_DUE_AFTER.test(text.slice(a.end))
    const later = KO_FROM.test(text.slice(a.end)) || EN_FROM.test(text.slice(0, a.at))
    if (!opts.over && opts.picking && (due || later)) {
      const rows = wide(a.ymd, a.ymd, due ? MONTH : 0, due ? 0 : MONTH)
      out.push({ kind: 'range', from: a.ymd, through: a.ymd, rows })
      continue
    }
    const about = KO_ABOUT.test(text.slice(a.end)) || EN_ABOUT.test(text.slice(0, a.at))
    const [before, after] = opts.over
      ? NEAR
      : due
        ? UNTIL
        : about
          ? ABOUT
          : said.length > 1
            ? NEAR
            : ONE
    out.push({
      kind: opts.over ? 'past' : a.name ? 'counted' : 'day',
      from: a.ymd,
      through: a.ymd,
      rows: wide(a.ymd, a.ymd, before, after),
      ...(a.name ? { name: a.name } : {}),
    })
  }
  return out
}

// ─── 오늘에서 센 날 ─────────────────────────────────────────────────────────────────────

const EN_COUNT =
  '\\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|(?:a\\s+)?couple(?:\\s+of)?'
const EN_SMALL = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ')
const KO_COUNT = '\\d{1,3}|[일이삼사오육칠팔구십한두세네]'
const KO_SMALL: Readonly<Record<string, number>> = {
  ...{ 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10 },
  ...{ 한: 1, 두: 2, 세: 3, 네: 4 },
}
const KO_DAY_WORD: Readonly<Record<string, number>> = {
  ...{ 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9 },
  ...{ 열흘: 10, 보름: 15 },
}
const count = (word: string): number => {
  const w = word.toLowerCase().trim()
  if (/^\d/.test(w)) return Number(w)
  if (/couple/.test(w)) return 2
  if (/^an?$/.test(w)) return 1
  return KO_SMALL[w] ?? KO_DAY_WORD[w] ?? EN_SMALL.indexOf(w)
}
const EN_UNIT_NAME = 'days?|weeks?|wks?|months?'
const KO_LATER_WORD = '(?:쯤|정도)?\\s*(?:뒤|후(?![배반원])|있다가|있으면)'
const KO_AGO_WORD = '(?:쯤|정도)?\\s*전(?=에|\\s|$|[?.!,])'
interface Counted {
  re: RegExp
  /** 오늘에서의 방향. */
  sign: 1 | -1
}
const COUNTED: readonly Counted[] = [
  {
    re: new RegExp(
      `\\bin\\s+(?:about\\s+|exactly\\s+|like\\s+)?(${EN_COUNT})\\s+(${EN_UNIT_NAME})\\b(?!\\s+of\\b)`,
      'gi'
    ),
    sign: 1,
  },
  {
    re: new RegExp(`\\b(${EN_COUNT})\\s+(${EN_UNIT_NAME})\\s+from\\s+(?:now|today)\\b`, 'gi'),
    sign: 1,
  },
  { re: new RegExp(`\\b(${EN_COUNT})\\s+(${EN_UNIT_NAME})\\s+ago\\b`, 'gi'), sign: -1 },
  {
    re: new RegExp(
      `(?<![\\d가-힣])(${KO_COUNT})\\s*(일|주일?|개월|달)\\s*(반\\s*)?${KO_LATER_WORD}`,
      'g'
    ),
    sign: 1,
  },
  {
    re: new RegExp(`(${Object.keys(KO_DAY_WORD).join('|')})()\\s*()${KO_LATER_WORD}`, 'g'),
    sign: 1,
  },
  {
    re: new RegExp(`(?<![\\d가-힣])(${KO_COUNT})\\s*(일|주일?|개월|달)\\s*()${KO_AGO_WORD}`, 'g'),
    sign: -1,
  },
  {
    re: new RegExp(`(${Object.keys(KO_DAY_WORD).join('|')})()\\s*()${KO_AGO_WORD}`, 'g'),
    sign: -1,
  },
]

const addMonths = (ymd: string, n: number): string => {
  const [y, m, d] = ymd.split('-').map(Number)
  const k = y * 12 + m - 1 + n
  const [year, month] = [Math.floor(k / 12), (k % 12) + 1]
  return ymdOf(year, month, Math.min(d, lastDay(year, month)))
}
/** 그 날이 든 주의 월요일. */
const mondayOf = (ymd: string): string => addDaysYmd(ymd, -((weekdayNo(ymd) + 6) % 7))
const KO_WEEKDAYS = '월화수목금토일'
const EN_WEEKDAYS = ['mon', 'tues', 'wednes', 'thurs', 'fri', 'satur', 'sun']
const EN_WEEKDAY = '(mon|tues|wednes|thurs|fri|satur|sun)day'
/** 월요일부터 센 요일의 자리 — 요일을 말하지 않았으면 -1. */
const weekdayIn = (after: string, before = ''): number => {
  const ko = /^\s*(?:에|의)?\s*([월화수목금토일])요일/.exec(after)
  if (ko) return KO_WEEKDAYS.indexOf(ko[1])
  const en =
    new RegExp(`^\\s+(?:on\\s+(?:a\\s+)?)?${EN_WEEKDAY}\\b`, 'i').exec(after) ??
    new RegExp(`\\b${EN_WEEKDAY}\\s+$`, 'i').exec(before)
  return en ? EN_WEEKDAYS.indexOf(en[1].toLowerCase()) : -1
}
const sameName = (said: string): Readonly<Record<SheetLang, string>> => {
  const name = said.trim().replace(/\s+/g, ' ')
  return { en: name, ko: name }
}

/** 'the wedding is 3 months from now, how will the day be' — 그날을 묻는다. */
const THE_DAY = /\bthe\s+day\b|그\s*날(?!씨)|당일/i

/** 오늘에서 세는 말 앞에 오는 낱말 — 토씨가 붙은 말도 그렇다('남자친구랑 2주 전에'). */
const BEFORE_COUNT = new Set(
  '저 나 우리 딱 약 한 벌써 바로 정확히 대략 거의 겨우 불과 지금 오늘 앞으로 이제 혹시 그럼 그리고 사실 아마'.split(
    ' '
  )
)
const PARTICLE = /[은는이가을를에와과랑도서고데만면요터지로]$/
const NOT_PARTICLE = /^(?:휴가|평가|회의|나이|진로|지도|피로)$/
/**
 * '결혼식 3일 전에', '이사 2주 뒤에' — 오늘이 아니라 그 일에서 센 날이다. 앞말로 가리고, 모르면 읽지 않는다: 틀린
 * 날을 적느니 비워 둔다.
 */
const isFromToday = (before: string): boolean => {
  const word = /([가-힣]+)\s*$/.exec(before)?.[1]
  return !word || BEFORE_COUNT.has(word) || (PARTICLE.test(word) && !NOT_PARTICLE.test(word))
}

function countedDays(text: string, { today, over, picking, written }: DayOptions): AskedDay[] {
  return COUNTED.flatMap(({ re, sign }) =>
    [...text.matchAll(re)].flatMap((m): AskedDay[] => {
      const at = m.index ?? 0
      const end = at + m[0].length
      const n = count(m[1])
      const unit = m[2].toLowerCase()
      // '3일 전에 만난 사람' — 지난 날은 그날의 까닭을 물을 때만. '헤어진 지 3주 뒤' 는 오늘에서 센 것이 아니다.
      if (n < 1) return []
      if (written ? !isFromToday(text.slice(0, at)) : sign < 0 ? !over : over) return []
      if (sign > 0 && isToldTime(text, at, end)) return []
      if (/지\s*$/.test(text.slice(0, at))) return []
      const half = !!m[3]?.trim()
      const monthly = /^(?:month|개월|달)/.test(unit)
      // 두 달보다 먼 달수는 어림이다 — 날을 물을 때만, 그 앞뒤로 넉넉히.
      if (monthly && n > 1 && sign > 0 && !picking && !THE_DAY.test(text)) return []
      const step = /^(?:w|주)/.test(unit) ? 7 * n : n
      const target = monthly
        ? addDaysYmd(addMonths(today, sign * n), half ? 15 : 0)
        : addDaysYmd(today, sign * step)
      const weekday = weekdayIn(text.slice(end), text.slice(0, at))
      const day = weekday < 0 ? target : addDaysYmd(mondayOf(target), weekday)
      const some = step >= 7 ? 3 : 0
      const vague = monthly && (n > 1 || sign < 0)
      const [before, after] = vague ? [10, 10] : sign < 0 ? [some, some] : NEAR
      return [
        {
          kind: sign < 0 ? 'past' : 'counted',
          from: day,
          through: day,
          rows: wide(day, day, before, after),
          name: sameName(
            m[0] + (weekday < 0 ? '' : /[가-힣]/.test(m[0]) ? ` ${KO_WEEKDAYS[weekday]}요일` : '')
          ),
          ...(written && vague ? { about: true as const } : {}),
        },
      ]
    })
  )
}

/** '다다음 주' — 그 주의 날들. 두 사람 상담의 날 표는 두 주뿐이라 그 끝이 모자란다. */
function laterWeek(text: string, { today, over }: DayOptions): AskedDay[] {
  const m = /다다음\s*주(?![가-힣]*(?:문|식|택))|\bthe\s+week\s+after\s+next\b/i.exec(text)
  if (!m || over) return []
  const monday = addDaysYmd(mondayOf(today), 14)
  const weekday = weekdayIn(text.slice(m.index + m[0].length))
  const [from, through] =
    weekday < 0
      ? [monday, addDaysYmd(monday, 6)]
      : [addDaysYmd(monday, weekday), addDaysYmd(monday, weekday)]
  return [{ kind: 'range', from, through, rows: { from, through } }]
}
/** '다음 주 금요일', '이번 주 토요일', '다다음 주 화요일' — 며칠인지 상담사가 세지 않게. 'next Friday' 는 두 주로 읽혀 뺀다. */
function weekdaysAhead(text: string, today: string): AskedDay[] {
  const WEEKS: Readonly<Record<string, number>> = { 이번: 0, 다음: 1, 다다음: 2 }
  const day = (said: string, weeks: number, weekday: number): AskedDay[] => {
    const ymd = addDaysYmd(mondayOf(today), 7 * weeks + weekday)
    const at = { from: ymd, through: ymd }
    return ymd < today ? [] : [{ kind: 'counted', ...at, rows: at, name: sameName(said) }]
  }
  return [
    ...[...text.matchAll(/(이번|다음|다다음)\s*주\s*([월화수목금토일])요일/g)].flatMap((m) =>
      day(m[0], WEEKS[m[1]], KO_WEEKDAYS.indexOf(m[2]))
    ),
    ...[
      ...text.matchAll(new RegExp(`\\b${EN_WEEKDAY}\\s+(?:of\\s+)?(next)\\s+week\\b`, 'gi')),
    ].flatMap((m) => day(m[0], 1, EN_WEEKDAYS.indexOf(m[1].toLowerCase()))),
    ...[
      ...text.matchAll(new RegExp(`\\bnext\\s+week\\s+(?:on\\s+)?${EN_WEEKDAY}\\b`, 'gi')),
    ].flatMap((m) => day(m[0], 1, EN_WEEKDAYS.indexOf(m[1].toLowerCase()))),
  ]
}

// ─── 지나간 날 ──────────────────────────────────────────────────────────────────────────

/** 어제, 지난주, 'last saturday' — 그날의 까닭을 물을 때만 읽는다(over). */
function pastDays(text: string, { today, over, written }: DayOptions): AskedDay[] {
  if (!over && !written) return []
  const out: AskedDay[] = []
  const add = (from: string, through = from, said = '') =>
    out.push({
      ...{ kind: 'past' as const, from, through, rows: { from, through } },
      ...(written && said ? { name: sameName(said) } : {}),
    })
  const ago = (n: number) => addDaysYmd(today, -n)
  const twoAgo = /그저께|그제|엊그제|\bthe\s+day\s+before\s+yesterday\b/i
  if (twoAgo.test(text)) add(ago(2))
  if (/어제|어젯밤|\byesterday\b|\blast\s+night\b/i.test(text.replace(twoAgo, ' '))) add(ago(1))
  const monday = addDaysYmd(mondayOf(today), -7)
  for (const m of text.matchAll(/(?:지난|저번)\s*주(?!말)/g)) {
    const weekday = weekdayIn(text.slice((m.index ?? 0) + m[0].length))
    const day = addDaysYmd(monday, weekday)
    if (weekday < 0) add(monday, addDaysYmd(monday, 6))
    else add(day, day, `${m[0]} ${KO_WEEKDAYS[weekday]}요일`)
  }
  if (/\blast\s+week\b/i.test(text)) add(monday, addDaysYmd(monday, 6))
  // '이번 주 왜 이렇게 힘들었지' — 월요일부터 어제까지.
  if (over && /이번\s*주|\bthis\s+week\b/i.test(text) && mondayOf(today) < today)
    add(mondayOf(today), ago(1))
  if (/(?:지난|저번)\s*주말|\blast\s+weekend\b/i.test(text))
    add(addDaysYmd(monday, 5), addDaysYmd(monday, 6))
  /** 오늘 앞의 가장 가까운 그 요일. */
  const lastOf = (weekday: number, said: string) => {
    const back = (((weekdayNo(today) + 6) % 7) - weekday + 7) % 7 || 7
    add(ago(back), ago(back), said)
  }
  for (const m of text.matchAll(new RegExp(`\\blast\\s+${EN_WEEKDAY}\\b`, 'gi')))
    lastOf(EN_WEEKDAYS.indexOf(m[1].toLowerCase()), m[0])
  for (const m of text.matchAll(/지난\s*([월화수목금토일])요일/g))
    lastOf(KO_WEEKDAYS.indexOf(m[1]), m[0])
  return out
}

// ─── 이름으로 부른 날 ────────────────────────────────────────────────────────────────────

function holidays(text: string, { today, over, written }: DayOptions): AskedDay[] {
  const thisYear = Number(today.slice(0, 4))
  return namedHolidays(text).flatMap((h): AskedDay[] => {
    const told = !over && isToldTime(text, h.at, h.end)
    if (told && !written) return []
    const [before, after] = [text.slice(0, h.at), text.slice(h.end)]
    const said =
      /((?:19|20|21)\d{2})\s*년?\s*$/.exec(before)?.[1] ??
      /^,?\s*(?:of\s+|in\s+)?((?:19|20|21)\d{2})(?!\d)/.exec(after)?.[1]
    const cue = /(내후년|내년|작년|재작년|올해)\s*$/.exec(before)?.[1]
    const word = /^\s*(next|last|this)\s+year\b/i.exec(after)?.[1].toLowerCase()
    const shift = { 내후년: 2, 내년: 1, 올해: 0, 작년: -1, 재작년: -2, next: 1, this: 0, last: -1 }[
      cue ?? word ?? ''
    ]
    const back = over || told || /(?:\blast|지난)\s+$/i.test(before)
    const years = said
      ? [Number(said)]
      : shift !== undefined
        ? [thisYear + shift]
        : back
          ? [thisYear, thisYear - 1]
          : [thisYear, thisYear + 1]
    const day = years
      .map((y) => h.day(y))
      .find((d) => d && (said || shift !== undefined || (back ? d <= today : d >= today)))
    if (!day) return []
    const until =
      /^\s*(?:전|이전)(?![가-힣]*[날야])/.test(after) || /\b(?:before|by)\s+$/i.test(before)
    const [b, a] = back ? [1, 1] : until ? ONE_BEFORE : NEAR
    return [
      {
        kind: back ? 'past' : 'counted',
        from: day,
        through: day,
        rows: wide(day, day, b, a),
        name: h.name,
      },
    ]
  })
}
/** '설 전에' — 그날까지의 열흘. */
const ONE_BEFORE = [10, 0] as const

/** 글이 말한 날들 — 없으면 []. */
export function askedDays(text: string, opts: DayOptions): AskedDay[] {
  return [
    ...calendarDays(text, opts),
    ...countedDays(text, opts),
    ...laterWeek(text, opts),
    ...pastDays(text, opts),
    ...holidays(text, opts),
  ]
}

/**
 * 글에 적힌 날 모두 — 묻는 날인지, 사정으로 나온 날인지, 지난 일의 날인지 가리지 않는다. 둘레의 날(rows)은 쓰지 않고
 * 짚은 날과 구간만 본다. months 는 writtenMonths 의 것.
 */
export const writtenDays = (
  text: string,
  opts: Pick<DayOptions, 'today' | 'months'>
): AskedDay[] => [
  ...askedDays(text, { ...opts, over: false, picking: true, written: true }),
  ...weekdaysAhead(text, opts.today),
]
