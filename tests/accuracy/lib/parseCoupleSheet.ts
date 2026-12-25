/**
 * Second reader for the couple sheet (src/lib/compatibility/coupleSheet.ts). Each half of it is
 * turned back into the form of the one-person sheet and read by parseSheet; only what stands between
 * the two people is read here, again with words written by hand.
 */
import {
  bodyIn,
  datesIn,
  elementNames,
  letterAt,
  placedIn,
  readRow,
  type Lang,
  type Place,
  type SheetRow,
} from './parseSheet'

const fail = (what: string, line: string): never => {
  throw new Error(`couple sheet reader: ${what} in "${line}"`)
}

export type Who = 'A' | 'B'
export const WHO: Who[] = ['A', 'B']
export type Halves<T> = Record<Who, T>

const TITLES: Record<string, string> = {
  SAJU: 'saju',
  사주: 'saju',
  'BETWEEN THE TWO, SAJU': 'letters',
  '두 사람 사이, 사주': 'letters',
  'WESTERN ASTROLOGY': 'sky',
  '서양 점성술': 'sky',
  'BETWEEN THE TWO, ASTROLOGY': 'angles',
  '두 사람 사이, 점성술': 'angles',
  'NOT KNOWN': 'unknown',
  '모르는 것': 'unknown',
  'TEN-YEAR PERIODS': 'periods',
  '10년 단위': 'periods',
  YEARS: 'years',
  해: 'years',
  MONTHS: 'months',
  달: 'months',
  'SLOW PLANETS': 'slow',
  '느린 행성': 'slow',
  'OUR COUNT': 'picks',
  '고른 때': 'picks',
}
/** The lines of each block; the first one is 'head', today's line 'today'. */
export function coupleBlocks(text: string, lang: Lang): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [i, part] of text.split('\n\n').entries()) {
    const lines = part.split('\n')
    const title = /^\[([^\]]+)\]/.exec(lines[0])
    const name = title
      ? (TITLES[title[1]] ?? fail('title', lines[0]))
      : i === 0
        ? 'head'
        : /^(Today is|오늘은) /.test(part)
          ? 'today'
          : /^(Dates people keep|앞으로 석 달)/.test(part)
            ? 'holidays'
            : fail(`block in ${lang}`, part)
    if (out[name]) fail('block twice', lines[0])
    out[name] = title ? lines.slice(1) : lines
  }
  return out
}

/** The lines under '{A}' and '{B}'; pillar lines get the empty brackets the one-person reader wants. */
export function halvesOf(lines: readonly string[] | undefined): Halves<string[]> {
  const out: Halves<string[]> = { A: [], B: [] }
  let who: Who | null = null
  for (const l of lines ?? []) {
    const name = /^\{([AB])\}$/.exec(l)
    if (name) who = name[1] as Who
    else if (who) out[who].push(l.replace(/^- (Year|Month|Day|Hour|연|월|일|시): /, '- $1(): '))
  }
  for (const w of WHO)
    out[w] = out[w].map((l) => l.replace(/^- (Year|Month|Day|Hour)\(\)/, '- $1 ()'))
  return out
}
/** '{A}: …' lines of a block; 'Both: …' counts for each. */
export function linesOf(lines: readonly string[] | undefined, who: Who): string[] {
  return (lines ?? []).flatMap((l) => {
    const m =
      /^(?:\{([AB])\}(?: \(the one who asks\)|\(묻는 사람\))?|(Both|두 사람 모두)): (.+)$/.exec(
        l
      ) ?? fail('name', l)
    return m[2] || m[1] === who ? [m[3]] : []
  })
}

const alone = (half: string, lang: Lang) =>
  lang === 'ko' ? half.replace(/두 글자 모두 /, '둘 다 ') : half
/** The weak friction with a partner's place, written only where both have it. */
const FAINT = {
  en: /(?:; )?small friction with day [^.;/]+/i,
  ko: /(?:; )?작은 마찰 → 일지 [^.;/]+/,
}
/** '- <when>: <letters>. {A}: … / {B}: …' → the row as each of the two has it. */
export function coupleRow(line: string, lang: Lang): Halves<SheetRow & { faint: boolean }> {
  const m = /^- (.+?): (.+?)\. \{A\}: (.+) \/ \{B\}: (.+)$/.exec(line) ?? fail('row', line)
  const of = (half: string) => {
    const rest = half.replace(FAINT[lang], '').replace(/^\. /, '')
    const row = readRow(`- ${m[1]}: ${m[2]}. ${alone(rest, lang)}`, lang)
    return { ...row, faint: FAINT[lang].test(half) }
  }
  return { A: of(m[3]), B: of(m[4]) }
}
/** '- {A}, about Mar 31, 2025 to …' → whose, and the row (null when it was not counted). */
export function couplePeriod(
  line: string,
  lang: Lang
): { who: Who; row: SheetRow | null; about: boolean } {
  const m = /^- \{([AB])\}(?:, |: )(.+)$/.exec(line) ?? fail('ten-year period', line)
  const none = /^not counted|^계산하지 않음/.test(m[2])
  return {
    who: m[1] as Who,
    row: none ? null : readRow(`- ${alone(m[2], lang)}`, lang),
    about: /^about |^대략/.test(m[2]),
  }
}

const KINDS: Record<string, string> = {
  join: 'join',
  'half-join': 'half',
  clash: 'clash',
  friction: 'friction',
  'mild friction': 'dislike',
  'same letter': 'same',
  합: 'join',
  반합: 'half',
  충: 'clash',
  '마찰(형)': 'friction',
  원진: 'dislike',
  '같은 글자': 'same',
}
const after = (line: string, starts: readonly string[]) => {
  const hit = starts.find((s) => line.startsWith(s))
  return hit ? line.slice(hit.length) : null
}
const rest = (lines: readonly string[], ...starts: string[]) =>
  lines.map((l) => after(l, starts)).find((x) => x !== null) ?? ''

const twoSides = (text: string, lang: Lang): Halves<Array<[Place, string]>> => {
  const m =
    (lang === 'ko' ? /^\{A\}의 (.+) \+ \{B\}의 (.+)$/ : /^\{A\}'s (.+) \+ \{B\}'s (.+)$/).exec(
      text
    ) ?? fail('letters of the two', text)
  return { A: placedIn(m[1], lang), B: placedIn(m[2], lang) }
}
/** Every pair of letters that meets, as 'kind A-letter B-letter A-places | B-places'. */
export function meetingsOf(lines: readonly string[], lang: Lang): string[] {
  const line = rest(
    lines,
    '- Letters that meet, those nearest to the two selves first: ',
    '- 만나는 글자, 본인 글자에 가까운 것부터: '
  )
  if (!line) return []
  return line.split('; ').flatMap((part) => {
    const at = part.lastIndexOf(': ')
    const { A, B } = twoSides(part.slice(0, at), lang)
    const places = (xs: Array<[Place, string]>) => xs.map(([p]) => p).join(',')
    return part
      .slice(at + 2)
      .split(', ')
      .map(
        (k) =>
          `${KINDS[k] ?? fail(`relation "${k}"`, part)} ${A[0][1]}${B[0][1]} ${places(A)} | ${places(B)}`
      )
  })
}
/** The full trios the two make together. */
export function triosOf(lines: readonly string[], lang: Lang) {
  return lines.flatMap((l) => {
    const m =
      lang === 'ko'
        ? /^- (둘을 합쳐야|함께) 모이는 (\S+) 삼합: (.+)$/.exec(l)
        : /^- Full trio of (\S+), (only together|together): (.+)$/.exec(l)
    if (!m) return []
    const [el, how] = lang === 'ko' ? [m[2], m[1]] : [m[1], m[2]]
    return [
      {
        element: elementNames(el, lang)[0],
        only: how === 'only together' || how === '둘을 합쳐야',
        ...twoSides(m[3], lang),
      },
    ]
  })
}
/** The two selves, and the role text each letter has for the other. */
export function selvesOf(lines: readonly string[], lang: Lang) {
  const line = rest(lines, '- The two selves: ', '- 본인 글자끼리: ')
  const m =
    lang === 'ko'
      ? /^\{A\} (.+?), \{B\} (.+?)\. \{A\}에게 \{B\}의 글자: (.+)\. \{B\}에게 \{A\}의 글자: (.+)\.$/.exec(
          line
        )
      : /^\{A\} (.+?), \{B\} (.+?)\. For \{A\}, \{B\}'s letter is: (.+)\. For \{B\}, \{A\}'s letter is: (.+)\.$/.exec(
          line
        )
  if (!m) return fail('the two selves', line)
  return {
    A: { self: letterAt(m[1], lang), other: m[3] },
    B: { self: letterAt(m[2], lang), other: m[4] },
  }
}
/** What helps each most, and how many letters of it the other has. */
export function helpsOf(lines: readonly string[], lang: Lang) {
  const re =
    lang === 'ko'
      ? /\{([AB])\}에게 가장 도움이 되는 (\S+): \{[AB]\}에게 (없음|\d)/g
      : /What helps \{([AB])\} most is (\w+): \{[AB]\} has (none|\d)/g
  return lines
    .flatMap((l) => [...l.matchAll(re)])
    .map(([, who, el, n]) => ({
      who: who as Who,
      element: elementNames(el, lang)[0],
      count: Number(n) || 0,
    }))
}

const ANGLES: Record<string, number> = {
  conjunct: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposite: 180,
  겹침: 0,
  '60도': 60,
  '90도': 90,
  '120도': 120,
  '180도': 180,
}
/** "{A}'s Moon trine {B}'s Venus 0.1" / '{A}의 달 - {B}의 금성 120도 0.1'. */
export function anglesOf(lines: readonly string[], lang: Lang) {
  const line = rest(
    lines,
    '- Closest angles between the two charts (degrees off exact): ',
    '- 두 차트 사이의 가장 가까운 각도(어긋난 도수): '
  )
  if (!line) return []
  return line.split('; ').map((x) => {
    const m =
      lang === 'ko'
        ? /^\{A\}의 (.+) - \{B\}의 (.+) (겹침|\d+도) ([\d.]+)$/.exec(x)
        : /^\{A\}'s (.+) (conjunct|sextile|square|trine|opposite) \{B\}'s (.+) ([\d.]+)$/.exec(x)
    if (!m) return fail('angle between the two', x)
    const [b, angle] = lang === 'ko' ? [m[2], m[3]] : [m[3], m[2]]
    return { a: bodyIn(m[1], lang), b: bodyIn(b, lang), angle: ANGLES[angle], orb: Number(m[4]) }
  })
}
/** Which house of the other chart each planet stands in. */
export function housesOf(lines: readonly string[], from: Who, lang: Lang) {
  const to = from === 'A' ? 'B' : 'A'
  const line = rest(
    lines,
    `- {${from}}'s planets in {${to}}'s houses: `,
    `- {${from}}의 행성이 {${to}}의 차트에서 드는 곳: `
  )
  return line
    ? line.split(', ').map((x) => ({ body: bodyIn(x, lang), house: Number(/\d+/.exec(x)![0]) }))
    : []
}

/** 'better Jun 5 to Jul 6, 2027 (…); avoid (…) Oct 8 to Nov 6, 2027' → the two lists of spans. */
export function spansOf(line: string, lang: Lang): { good: string[][]; hard: string[][] } {
  const [good, hard = ''] = line.split(/; (?:take care|avoid|조심할 때|피할 때) ?\([^)]*\) /)
  const spans = (text: string) => {
    const days = datesIn(text.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, ''), lang)
    return days.flatMap((d, i) => (i % 2 ? [] : [[d, days[i + 1]]]))
  }
  return { good: spans(good), hard: spans(hard) }
}
