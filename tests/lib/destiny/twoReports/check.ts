/**
 * What every report has to hold, checked on the finished page data. Returns the faults as text, so a
 * test can show all of them at once.
 */
import type { Bi, MonthRow, YearlyReport, YearVersion } from '@/lib/destiny/twoReports/types'

type Lang = 'en' | 'ko'
interface Text {
  where: string
  text: Bi
}

const isBi = (x: unknown): x is Bi =>
  !!x && typeof x === 'object' && 'en' in x && 'ko' in x && Object.keys(x).length === 2

/** Every text of a part, with its path. */
export function textsOf(value: unknown, where = ''): Text[] {
  if (isBi(value)) return [{ where, text: value }]
  if (Array.isArray(value)) return value.flatMap((x, i) => textsOf(x, `${where}[${i}]`))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, x]) => textsOf(x, where ? `${where}.${k}` : k))
  return []
}

/** Sentences of one text. A quotation stays in one piece. */
export const sentences = (s: string): string[] =>
  (s.match(/“[^”]*”|[^.!?“]+[.!?]*/g) ?? []).map((x) => x.trim()).filter((x) => /[\p{L}]/u.test(x))

/** Fixed names, headings and buttons: they may come back, sentences may not. */
const NAMES =
  /(\.label|\.name|\.tag\.text|\.about|\.day|\.title|\.button|Title|otherVersion|\.alt|promise|artNote|months\.lead|^share|^calendar)/

const MONTHS_EN =
  'January|February|March|April|May|June|July|August|September|October|November|December'
const SHORT_EN = 'Jan|Feb|Aug|Sept|Oct|Nov|Dec'
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEKDAYS_KO = '일월화수목금토'
const weekday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay()

/** Days named in a text, as month and day. `month` stands for "the 3rd". */
function daysIn(text: Bi, lang: Lang, month: number | null): string[] {
  const out: string[] = []
  const s = text[lang]
  if (lang === 'en') {
    for (const m of s.matchAll(
      new RegExp(`\\b(${MONTHS_EN}|${SHORT_EN}) (\\d{1,2})(?: to (\\d{1,2})(?!\\d|:\\d))?`, 'g')
    )) {
      const n = MONTHS_EN.split('|').findIndex((x) => x.startsWith(m[1].slice(0, 3))) + 1
      out.push(`${n}/${m[2]}`)
      if (m[3]) out.push(`${n}/${m[3]}`)
    }
    if (month)
      for (const m of s.matchAll(/the (\d{1,2})(?:st|nd|rd|th)/g)) out.push(`${month}/${m[1]}`)
  } else {
    let last = month
    for (const m of s.matchAll(/(?:(\d{1,2})월 )?(\d{1,2})일(?!\S*\d*(?:주일|째))/g)) {
      if (m[1]) last = Number(m[1])
      if (last) out.push(`${last}/${m[2]}`)
    }
  }
  return [...new Set(out)].sort()
}

function weekdayFaults(where: string, text: Bi, year: number, month: number | null): string[] {
  const out: string[] = []
  for (const m of text.en.matchAll(new RegExp(`(\\w+day), (${MONTHS_EN}) (\\d{1,2})`, 'g'))) {
    const n = MONTHS_EN.split('|').indexOf(m[2]) + 1
    if (WEEKDAYS_EN[weekday(year, n, Number(m[3]))] !== m[1]) out.push(`${where}: ${m[0]}`)
  }
  if (month)
    for (const m of text.en.matchAll(/(\w+day) the (\d{1,2})(?:st|nd|rd|th)/g))
      if (WEEKDAYS_EN[weekday(year, month, Number(m[2]))] !== m[1]) out.push(`${where}: ${m[0]}`)
  for (const m of text.ko.matchAll(/(?:(\d{1,2})월 )?(\d{1,2})일 ([일월화수목금토])요일/g)) {
    const n = m[1] ? Number(m[1]) : month
    if (n && WEEKDAYS_KO[weekday(year, n, Number(m[2]))] !== m[3]) out.push(`${where}: ${m[0]}`)
  }
  return out
}

/** Words that sound like a horoscope or a manual, and things we never say about a person. */
export const NEVER: Readonly<Record<Lang, RegExp>> = {
  en: /\b(energy|energies|flow|flows|grain|universe|cosmic|cosmos|vibes?|destin(?:y|ed)|fated?|soulmates?|journey|embrace|manifest|aura|whispers?|abundance|the stars|the sky|blessings?|unlock|navigate|delve|transformative|breakup|break up|divorce|death|die|dies|illness|sick|disease|accident|pregnan\w*|surgery|lottery|gambl\w*|invest\w*|stocks?|guaranteed?|definitely|skin|race|ethnic\w*|overweight|slim|fat|sexy|handsome|beautiful|pretty|husband|wife|boyfriend|girlfriend)\b|only yours|strongest day/i,
  ko: /기운|에너지|흐름|하늘은|하늘이|별은|별이 |별들|우주|운명|인연|숙명|소울메이트|물결|바람이 분|이혼|이별|헤어지|죽|사망|질병|아프|사고|임신(?!\()|수술|복권|도박|투자|주식|반드시|틀림없|확실히|피부|인종|뚱뚱|날씬|잘생|예쁜|남편|(?<!찾)아내|남자 ?친구|여자 ?친구|신랑|신부|아우라|여정|풍요|축복/,
}
/** Not a word about love for somebody under 19. */
const LOVE: Readonly<Record<Lang, RegExp>> = {
  en: /\b(partner|dating|date with|romance|romantic|crush|single|with someone|love life|flirt\w*|kiss\w*|marr\w*)\b/i,
  ko: /짝을|짝 자리|데이트|연애|사귀|결혼|혼자예요|만나는 사람|호감 가는/,
}

const overlaps = (a: MonthRow, b: MonthRow) => a.span.from <= b.span.to && b.span.from <= a.span.to

/** "June 5 to July 6." may stand in two rows of the page: it is a date, not a sentence. */
const isRange = (s: string): boolean =>
  !s.replace(
    new RegExp(`${MONTHS_EN}|\\b(?:${SHORT_EN}|to|and|maybe)\\b|[\\d\\s,.~()월일]`, 'g'),
    ''
  )

export function faultsOf(r: YearlyReport, v: YearVersion): string[] {
  const bad: string[] = []
  const rows = v.months.rows
  const all = textsOf(v)

  // Nothing empty, nothing unfilled, no lost full stop, both languages.
  for (const { where, text } of [
    ...all,
    ...(r.timeEdge ? [{ where: 'timeEdge', text: r.timeEdge }] : []),
  ])
    for (const lang of ['en', 'ko'] as const) {
      const s = text[lang]
      if (!s.trim()) bad.push(`empty ${where}.${lang}`)
      if (/[{}]|undefined|null|NaN|  |\.\.|,\.|\s[.,]/.test(s))
        bad.push(`broken ${where}.${lang}: ${s}`)
      if (/["']/.test(s)) bad.push(`straight quote ${where}.${lang}: ${s}`)
      if ((s.match(/“/g) ?? []).length !== (s.match(/”/g) ?? []).length)
        bad.push(`quote ${where}.${lang}: ${s}`)
      if (NEVER[lang].test(s)) bad.push(`word ${where}.${lang}: ${s} [${NEVER[lang].exec(s)?.[0]}]`)
      if (v.version === 'young' && LOVE[lang].test(s)) bad.push(`love ${where}.${lang}: ${s}`)
    }
  for (const { where, text } of all) {
    if (/[가-힣一-鿿]/.test(text.en)) bad.push(`Korean in ${where}.en: ${text.en}`)
    if (!/[가-힣]/.test(text.ko)) bad.push(`no Korean in ${where}.ko: ${text.ko}`)
  }

  // One order for each month, in order.
  if (rows.map((m) => m.month).join() !== '1,2,3,4,5,6,7,8,9,10,11,12') bad.push('months')
  for (const m of rows) {
    if (sentences(m.order.en).length > 3) bad.push(`long order ${m.month}: ${m.order.en}`)
    // The one plan of a heavy month stands outside its heavy week, every other day inside its stretch.
    const inside = !!m.date && m.date >= m.span.from && m.date <= m.span.to
    if (m.date && inside === (m.rule === 'less')) bad.push(`date and stretch of ${m.month}`)
    if (m.date && Number(m.date.slice(5, 7)) !== m.month)
      bad.push(`date in another month ${m.month}`)
    if (m.date) {
      const named = daysIn(m.order, 'en', m.month)
      if (!named.includes(`${m.month}/${Number(m.date.slice(8))}`))
        bad.push(`order without its date ${m.month}`)
    }
  }

  // Asking and waiting never share a day, and no two orders name the same day.
  for (const a of rows.filter((m) => m.rule === 'ask'))
    for (const w of rows.filter((m) => m.rule === 'wait'))
      if (overlaps(a, w)) bad.push(`ask ${a.month} against wait ${w.month}`)
  const dates = rows.flatMap((m) => (m.date ? [m.date] : []))
  if (new Set(dates).size !== dates.length) bad.push('two orders on one day')
  const dated = rows.filter((m) => m.date || daysIn(m.order, 'en', m.month).length)
  if (dated.length > 7) bad.push(`${dated.length} dated rows`)

  // Weekdays, and the same days in both languages.
  const withMonth = [
    ...all.filter((t) => !t.where.startsWith('months.rows')).map((t) => ({ ...t, month: null })),
    ...rows.flatMap((m) => textsOf(m, `months.${m.month}`).map((t) => ({ ...t, month: m.month }))),
  ]
  for (const { where, text, month } of withMonth) {
    bad.push(...weekdayFaults(where, text, r.year, month))
    const [en, ko] = [daysIn(text, 'en', month), daysIn(text, 'ko', month)]
    if (en.join() !== ko.join()) bad.push(`days differ ${where}: ${text.en} | ${text.ko}`)
  }

  // Screen 1, the scene and the month name the same day.
  if (v.scene) {
    const row = rows.find((m) => m.date === v.scene?.date)
    if (v.top.date !== v.scene.date) bad.push('top and scene differ')
    if (row?.rule !== 'go') bad.push('the scene has no month')
    for (const m of v.scene.more)
      if (rows.find((x) => x.date === m.date)?.rule !== 'go')
        bad.push(`more ${m.date} has no month`)
  }

  // No sentence twice.
  for (const lang of ['en', 'ko'] as const) {
    const seen = new Map<string, string>()
    for (const { where, text } of all) {
      if (NAMES.test(where)) continue
      for (const s of sentences(text[lang])) {
        const before = seen.get(s)
        if (before && s.length > 6 && !isRange(s))
          bad.push(`twice ${lang}: ${s} [${before}, ${where}]`)
        seen.set(s, where)
      }
    }
  }
  return bad
}

/** Share of the words of `a` that stand in sentences `b` has too. Headings and buttons do not count. */
export function shared(a: YearVersion, b: YearVersion, lang: Lang): number {
  const list = (v: YearVersion) =>
    textsOf({ ...v, sure: null })
      .filter((t) => !NAMES.test(t.where) && !t.where.endsWith('.exact'))
      .flatMap((t) => sentences(t.text[lang]))
  const other = new Set(list(b))
  const words = (s: string) => s.split(/\s+/).length
  const mine = list(a)
  return (
    mine.filter((s) => other.has(s)).reduce((n, s) => n + words(s), 0) /
    mine.reduce((n, s) => n + words(s), 0)
  )
}

/** Which parts the shared words stand in, for finding what to widen. */
export function sharedParts(a: YearVersion, b: YearVersion): Record<string, number> {
  const list = (v: YearVersion) =>
    textsOf({ ...v, sure: null })
      .filter((t) => !NAMES.test(t.where) && !t.where.endsWith('.exact'))
      .flatMap((t) => sentences(t.text.en).map((s) => ({ s, where: t.where })))
  const other = new Set(list(b).map((x) => x.s))
  const out: Record<string, number> = {}
  for (const { s, where } of list(a))
    if (other.has(s)) {
      const key = where
        .replace(/\[(\d+)\]/g, (_, i: string) =>
          where.startsWith('parts') ? `:${a.parts[Number(i)]?.id ?? i}` : ''
        )
        .replace(/^months\.rows/, 'rows')
      out[key] = (out[key] ?? 0) + s.split(/\s+/).length
    }
  return out
}
