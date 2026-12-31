// How many calendar days and months of an answer do not stand in its request. A plain count for the comparison, never
// for visitors: a day inside a range of the tables is right although it is not written there, so a high count says
// where to look, not that the answer is wrong. Months without a year and bare years are left out, because the request
// names nearly all of them and the count would say nothing.
import { sentencesOf } from '../../src/lib/destiny/priorDates'
import { piecesOf, type ApiBody } from './tokens'

const EN = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const EN_MONTH =
  '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?'
const YEAR = '((?:19|20)\\d\\d)'
const TO = '\\s*(?:[~–—-]|to|through|and|에서|부터)\\s*'

const two = (n: string | number) => String(n).padStart(2, '0')
const enMonth = (name: string) => two(EN.indexOf(name.slice(0, 3).toLowerCase()) + 1)

interface Found {
  /** 'MM-DD' or 'YYYY-MM-DD' */
  days: Set<string>
  /** 'YYYY-MM' */
  months: Set<string>
}

function find(text: string): Found {
  const days = new Set<string>()
  const months = new Set<string>()
  const day = (m: string, d: string, y?: string) => {
    if (+m < 1 || +m > 12 || +d < 1 || +d > 31) return
    days.add(`${y ? `${y}-` : ''}${two(m)}-${two(d)}`)
  }
  const month = (y: string, m: string) => {
    if (+m >= 1 && +m <= 12) months.add(`${y}-${two(m)}`)
  }
  const each = (re: string, take: (g: string[]) => void) => {
    for (const g of text.matchAll(new RegExp(re, 'g'))) take(g as unknown as string[])
  }

  each(`${YEAR}-(\\d\\d)(?:-(\\d\\d))?(?!\\d)`, (g) =>
    g[3] ? day(g[2], g[3], g[1]) : month(g[1], g[2])
  )
  // 2027년 3월 5일 · 2027년 3월 · 3월 5일, and the end of a range: 3월 5일~9일 · 3월 5~9일 · 2027년 3월~5월
  each(
    `(?:${YEAR}\\s*년\\s*)?(?<!\\d)(\\d{1,2})\\s*월\\s*(\\d{1,2})(?:\\s*일)?(?:${TO}(\\d{1,2}))?\\s*일`,
    (g) => {
      day(g[2], g[3], g[1])
      if (g[4]) day(g[2], g[4], g[1])
    }
  )
  each(`${YEAR}\\s*년\\s*(\\d{1,2})\\s*월(?:${TO}(\\d{1,2})\\s*월(?!\\s*\\d))?`, (g) => {
    month(g[1], g[2])
    if (g[3]) month(g[1], g[3])
  })
  // March 5, 2027 · March 5 to 9, 2027 · March 5 · March 2027 · March to May 2027
  each(
    `\\b${EN_MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:${TO}(\\d{1,2})(?:st|nd|rd|th)?(?!\\d))?(?:,?\\s+${YEAR})?`,
    (g) => {
      day(enMonth(g[1]), g[2], g[4])
      if (g[3]) day(enMonth(g[1]), g[3], g[4])
    }
  )
  each(`\\b(?:${EN_MONTH}${TO})?${EN_MONTH},?\\s+(?:of\\s+)?${YEAR}`, (g) => {
    month(g[3], enMonth(g[2]))
    if (g[1]) month(g[3], enMonth(g[1]))
  })
  return { days, months }
}

/** Days and months of the answer that the request does not write, sorted. */
export function datesNotInRequest(answer: string, request: string): string[] {
  const said = find(answer)
  const given = find(request)
  const givenDays = new Set([...given.days].map((d) => d.slice(-5)))
  const givenMonths = new Set([...given.months, ...[...given.days].map((d) => d.slice(0, -3))])
  const known = (d: string) =>
    d.length === 5
      ? givenDays.has(d)
      : given.days.has(d) || (given.days.has(d.slice(5)) && !hasOtherYear(given.days, d))
  const days = [...said.days]
  // A month that the answer also names with a day is counted there.
  const months = [...said.months].filter((m) => !days.some((d) => d.startsWith(m)))
  return [
    ...days.filter((d) => !known(d)),
    ...months.filter((m) => !givenMonths.has(m) && !inRange(request, m)),
  ].sort()
}

/** The request writes this month and day only with other years. */
const hasOtherYear = (days: Set<string>, d: string) =>
  [...days].some((x) => x.length === 10 && x.slice(5) === d.slice(5) && x !== d)

/** The month lies inside a written range (2027-03-10~2028-05-20). */
function inRange(request: string, month: string): boolean {
  for (const g of request.matchAll(/(\d{4}-\d\d)(?:-\d\d)?\s*[~–]\s*(\d{4}-\d\d)/g))
    if (g[1] <= month && month <= g[2]) return true
  return false
}

/**
 * What the model was given, without its own earlier words: neither the earlier answers nor the sentences with dates
 * that the site repeats out of them. A date it once made up must not count as given from then on.
 */
export function givenText(body: ApiBody): string {
  const pieces = piecesOf(body)
  const own = pieces.filter((p) => p.where === 'assistant').flatMap((p) => sentencesOf(p.text))
  const repeated = (line: string) => {
    if (!line.startsWith('- ')) return false
    const text = line.slice(2)
    return own.some((s) => s === text || (text.endsWith('…') && s.startsWith(text.slice(0, -1))))
  }
  return pieces
    .filter((p) => p.where !== 'assistant')
    .flatMap((p) => p.text.split('\n'))
    .filter((line) => !repeated(line))
    .join('\n')
}
