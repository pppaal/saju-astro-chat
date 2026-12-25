/**
 * Second reader for the counselor sheet (src/lib/destiny/counselorSheet.ts): turns the text the
 * model reads back into facts. Both languages give the same structure, so a test can compare each
 * of them with an independent calculation, and the two with each other.
 *
 * The words below are written again by hand from what a reader understands, not imported from
 * sheetWords: a word that means something else there shows up here as a line that does not parse
 * or a fact that does not match.
 */
import { BRANCHES, STEMS } from './sajuRef'

export type Lang = 'en' | 'ko'
export type Place = 'year' | 'month' | 'day' | 'hour'

const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'] as const
const KO_ELEMENTS = ['나무', '불', '흙', '쇠', '물']
const EN_ANIMALS = 'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ')
const KO_ANIMALS = '쥐 소 호랑이 토끼 용 뱀 말 양 원숭이 닭 개 돼지'.split(' ')
const KO_STEM_NAMES = '갑을병정무기경신임계'
const KO_BRANCH_NAMES = '자축인묘진사오미신유술해'
const KO_SIGNS =
  '양자리 황소자리 쌍둥이자리 게자리 사자자리 처녀자리 천칭자리 전갈자리 사수자리 염소자리 물병자리 물고기자리'.split(
    ' '
  )
const EN_SIGNS =
  'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(
    ' '
  )
const EN_BODIES =
  'Sun Moon Mercury Venus Mars Jupiter Saturn Uranus Neptune Pluto Ascendant MC'.split(' ')
const KO_BODIES = '태양 달 수성 금성 화성 목성 토성 천왕성 해왕성 명왕성 상승점 중천점'.split(' ')
const PRINTED: Record<string, string> = { 'rising point': 'Ascendant', midheaven: 'MC' }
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
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
/** The five everyday words, counted from the self: same, what it gives, manages, rules it, feeds it. */
const EVERYDAY: Record<Lang, string[][]> = {
  en: [['own people'], ['speaking up'], ['pay', 'money'], ['duty'], ['rest']],
  ko: [['내 사람들'], ['말과 솜씨'], ['돈'], ['책임'], ['쉼']],
}
/** How the line of each ten-god role opens: [same polarity, other polarity] from the self outward. */
const ROLE_OPENS: Record<Lang, Array<[string, string]>> = {
  en: [
    ['friend, sibling', 'a rival'],
    ['making things', 'open talk'],
    ['money that comes and goes', 'steady money'],
    ['pressure', 'rules'],
    ['thinking alone', 'care'],
  ],
  ko: [
    ['친구, 형제', '내 몫을'],
    ['꾸준히 만드는', '할 말을'],
    ['들고 나는 돈', '꾸준한 돈'],
    ['압박', '규칙'],
    ['혼자 하는', '돌봄'],
  ],
}

const fail = (what: string, line: string): never => {
  throw new Error(`sheet reader: ${what} in "${line}"`)
}
const indexIn = (names: readonly string[], name: string, line: string) => {
  const i = names.indexOf(name)
  return i < 0 ? fail(`unknown word "${name}"`, line) : i
}

// ─── dates ──────────────────────────────────────────────────────────────────

const ymd = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Every date of a text, in order. A year written once counts for its neighbours. */
export function datesIn(text: string, lang: Lang): string[] {
  if (lang === 'ko') {
    let year = 0
    return [...text.matchAll(/(?:(\d{4})년 )?(\d{1,2})월 (\d{1,2})일/g)].map(([, y, m, d]) => {
      if (y) year = Number(y)
      return ymd(year || fail('date without a year', text), Number(m), Number(d))
    })
  }
  const found = [
    ...text.matchAll(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})(?:, (\d{4}))?\b/g
    ),
  ]
  let year = 0
  return found
    .reverse()
    .map(([, m, d, y]) => {
      if (y) year = Number(y)
      return ymd(year || fail('date without a year', text), MONTHS.indexOf(m) + 1, Number(d))
    })
    .reverse()
}

// ─── letters ────────────────────────────────────────────────────────────────

const stemOf = (polarity: string, element: string, lang: Lang, line: string) => {
  const e = indexIn(lang === 'ko' ? KO_ELEMENTS : ELEMENTS, element, line)
  return STEMS[e * 2 + (polarity === 'yin' || polarity === '음' ? 1 : 0)]
}
const branchOf = (name: string, lang: Lang, line: string) =>
  BRANCHES[indexIn(lang === 'ko' ? KO_ANIMALS : EN_ANIMALS, name, line)]
const STEM_RE = {
  en: /^(yang|yin) (wood|fire|earth|metal|water)/,
  ko: /^(양|음)의 (나무|불|흙|쇠|물)/,
}
/** The letter a phrase opens with ('yin metal', 'Rooster', '양의 물(임)', '양(미)'). */
export function letterAt(text: string, lang: Lang): string {
  const s = STEM_RE[lang].exec(text)
  if (s) return stemOf(s[1], s[2], lang, text)
  const names = lang === 'ko' ? KO_ANIMALS : EN_ANIMALS
  const name = names.find((n) => text.startsWith(n)) ?? fail('no letter', text)
  return branchOf(name, lang, text)
}
/** 'yang water over Tiger (wood)' / '양의 물 + 호랑이(인, 양의 나무)' → 壬寅, with its element words checked. */
function pairOf(text: string, lang: Lang): string {
  const m =
    lang === 'ko'
      ? /^(양|음)의 (\S+?) \+ ([^(]+)\((?:(.), )?(?:(양|음)의 )?(\S+)\)$/.exec(text)
      : /^(yang|yin) (\w+) over (\w+) \((?:()?(yang|yin) )?(\w+)\)$/.exec(text)
  if (!m) return fail('letters', text)
  const branch = branchOf(m[3], lang, text)
  const main = mainOf(branch)
  const i = STEMS.indexOf(main)
  if (indexIn(lang === 'ko' ? KO_ELEMENTS : ELEMENTS, m[6], text) !== Math.floor(i / 2))
    fail('element of the branch', text)
  if (m[4] && m[4] !== KO_BRANCH_NAMES[BRANCHES.indexOf(branch)]) fail('name of the branch', text)
  if (m[5] && (m[5] === 'yin' || m[5] === '음') !== (i % 2 === 1)) fail('yin or yang', text)
  return stemOf(m[1], m[2], lang, text) + branch
}
/** Main stem inside each branch (textbook 本氣). */
const MAIN = '癸己甲乙戊丙丁己庚辛戊壬'
export const mainOf = (branch: string) => MAIN[BRANCHES.indexOf(branch)]

/** 0 same element as the self … 4 the element that feeds it. */
export const groupFromSelf = (self: string, letter: string) => {
  const e = (c: string) => Math.floor(STEMS.indexOf(STEMS.includes(c) ? c : mainOf(c)) / 2)
  return (e(letter) - e(self) + 5) % 5
}
const samePolarity = (self: string, letter: string) => {
  const p = (c: string) => STEMS.indexOf(STEMS.includes(c) ? c : mainOf(c)) % 2
  return p(self) === p(letter)
}
/** Does a role text open as the ten-god of `letter` seen from `self` must? */
export const roleFits = (text: string, self: string, letter: string, lang: Lang) =>
  text.startsWith(ROLE_OPENS[lang][groupFromSelf(self, letter)][samePolarity(self, letter) ? 0 : 1])

const STAR_NAMES = {
  en: ['peach', 'travel', 'canopy', 'helper', 'study', 'blade', 'strong-will', 'white tiger'],
  ko: ['도화', '역마', '화개', '천을귀인', '문창', '양인', '괴강', '백호'],
}
/** 'helper star (…) in the year and hour' / '연주·시주에 천을귀인(…)' → ['3 year', '3 hour']. */
export function starsIn(line: string, lang: Lang): string[] {
  return line.split('; ').flatMap((x) => {
    const n = STAR_NAMES[lang].findIndex((name) => x.replace(/^\S+에 /, '').startsWith(name))
    if (n < 0) return fail('named star', x)
    return lang === 'ko'
      ? [...x.split('에 ')[0].matchAll(/([연월일시])주/g)].map((m) => `${n} ${KO_PLACES[m[1]]}`)
      : x
          .split(') in the ')[1]
          .split(' and ')
          .map((place) => `${n} ${place}`)
  })
}

// ─── rows ───────────────────────────────────────────────────────────────────

export type MeetKind =
  | 'join'
  | 'half'
  | 'trio'
  | 'season'
  | 'clash'
  | 'friction'
  | 'same'
  | 'dislike'
const EN_VERBS: Array<[string, MeetKind]> = [
  ['makes a full trio with ', 'trio'],
  ['fills the season with ', 'season'],
  ['half-joins ', 'half'],
  ['joins ', 'join'],
  ['clashes with ', 'clash'],
  ['friction with ', 'friction'],
  ['same letter as ', 'same'],
]
const EN_NOUNS: Record<string, MeetKind> = {
  'full trio': 'trio',
  'full season': 'season',
  'half-join': 'half',
  join: 'join',
  clash: 'clash',
  friction: 'friction',
  'same letter': 'same',
  'quiet dislike': 'dislike',
}
const KO_NOUNS: Record<string, MeetKind> = {
  삼합: 'trio',
  방합: 'season',
  반합: 'half',
  합: 'join',
  충: 'clash',
  '마찰(형)': 'friction',
  '같은 글자': 'same',
  원진: 'dislike',
}
const kindOf = (word: string, lang: Lang, line: string): MeetKind =>
  (lang === 'ko' ? KO_NOUNS : EN_NOUNS)[word] ?? fail(`relation "${word}"`, line)

const KO_PLACES: Record<string, Place> = { 연: 'year', 월: 'month', 일: 'day', 시: 'hour' }
/** 'year and day yin metal, month Dragon' / '연간·일간 음의 쇠, 월지 용' → [place, letter] pairs. */
export function placedIn(text: string, lang: Lang): Array<[Place, string]> {
  const re =
    lang === 'ko'
      ? /([연월일시][간지](?:·[연월일시][간지])*) ((?:양|음)의 [가-힣]+|양\(미\)|[가-힣]+)/g
      : /((?:year|month|day|hour)(?:(?:, | and )(?:year|month|day|hour))*) ((?:yin|yang) \w+|[A-Z]\w+)/g
  return [...text.matchAll(re)].flatMap(([, where, letter]) => {
    const char = letterAt(letter, lang)
    const places =
      lang === 'ko'
        ? where.split('·').map((w) => {
            if ((w[1] === '간') !== STEMS.includes(char)) fail('upper or lower letter', text)
            return KO_PLACES[w[0]]
          })
        : (where.split(/, | and /) as Place[])
    return places.map((p): [Place, string] => [p, char])
  })
}
/** Sorted 'kind place letter' of the sentence on what meets. */
function meetsOf(sentence: string, lang: Lang): string[] {
  if (!sentence) return []
  const out = sentence.split('; ').flatMap((part) => {
    if (lang === 'ko') {
      const [kinds, at] = part.split(' → ')
      return placedIn(at, lang).flatMap(([p, c]) =>
        kinds.split(', ').map((k) => `${kindOf(k, lang, sentence)} ${p} ${c}`)
      )
    }
    const low = part[0].toLowerCase() + part.slice(1)
    const verb = EN_VERBS.find(([v]) => low.startsWith(v)) ?? fail('verb', sentence)
    const also = / \(also ([^)]+)\)$/.exec(low)
    const kinds = [
      verb[1],
      ...(also ? also[1].split(', ').map((k) => kindOf(k, lang, sentence)) : []),
    ]
    const at = low.slice(verb[0].length, also ? also.index : undefined)
    return placedIn(at, lang).flatMap(([p, c]) => kinds.map((k) => `${k} ${p} ${c}`))
  })
  return out.sort()
}

export type Mark = 'most' | 'helps' | 'weighs' | ''
const MARKS: Record<string, Mark> = {
  'helps most': 'most',
  helps: 'helps',
  weighs: 'weighs',
  '가장 도움': 'most',
  도움: 'helps',
  부담: 'weighs',
}
export interface Theme {
  group: number
  mark: Mark
  /** The longer text of a year or a ten-year period. */
  role: string
}
const themeOf = (text: string, lang: Lang, line: string): Theme => {
  const m = /^([^(:]+?) ?(?:\(([^)]+)\))?(?:: (.+))?$/.exec(text) ?? fail('daily words', line)
  const word = lang === 'en' ? m[1].toLowerCase() : m[1]
  const group = EVERYDAY[lang].findIndex((ws) => ws.includes(word))
  if (group < 0) fail(`daily word "${word}"`, line)
  return { group, mark: m[2] ? (MARKS[m[2]] ?? fail('mark', line)) : '', role: m[3] ?? '' }
}
function themesOf(sentences: string[], lang: Lang, line: string): [Theme, Theme] {
  const both = (text: string): [Theme, Theme] | null => {
    const m =
      lang === 'ko'
        ? /^둘 다 (.+)$/.exec(text)
        : /^(.+?) twice((?: \([^)]+\))?(?:: .+)?)$/.exec(text)
    if (!m) return null
    const t = themeOf(lang === 'ko' ? m[1] : m[1] + m[2], lang, line)
    const [one, two = one] = t.role.split('; ')
    return [
      { ...t, role: one },
      { ...t, role: two },
    ]
  }
  if (sentences.length === 1) {
    const twice = both(sentences[0])
    if (twice) return twice
    const parts = sentences[0].split(', ')
    if (parts.length !== 2) fail('two daily words', line)
    return [themeOf(parts[0], lang, line), themeOf(parts[1], lang, line)]
  }
  if (sentences.length !== 2) fail('two daily sentences', line)
  return [themeOf(sentences[0], lang, line), themeOf(sentences[1], lang, line)]
}

export interface SheetRow {
  label: string
  dates: string[]
  pillar: string
  meets: string[]
  themes: [Theme, Theme]
}
/** One row of a period, year, month or day. */
export function readRow(line: string, lang: Lang): SheetRow {
  const m = /^- (.+?): (.+)$/.exec(line) ?? fail('row', line)
  const [letters, ...rest] = m[2].split('. ')
  const isMeet = (s: string) =>
    lang === 'ko' ? s.includes(' → ') : EN_VERBS.some(([v]) => s.toLowerCase().startsWith(v))
  // 'Speaking up (helps): …' is a daily word, not a verb.
  const meets = rest.length && isMeet(rest[0]) ? rest[0] : ''
  return {
    label: m[1],
    // '2027 (from Feb 3)' says its year in front.
    dates: datesIn(
      m[1].replace(/^(\d{4})년? ?\((?:from )?([^)]+)\)$/, lang === 'ko' ? '$1년 $2' : '$2, $1'),
      lang
    ),
    pillar: pairOf(letters, lang),
    meets: meetsOf(meets, lang),
    themes: themesOf(meets ? rest.slice(1) : rest, lang, line),
  }
}

// ─── the whole sheet ────────────────────────────────────────────────────────

const TITLES: Record<string, string> = {
  SAJU: 'saju',
  사주: 'saju',
  'WESTERN ASTROLOGY': 'sky',
  '서양 점성술': 'sky',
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
/** The lines of each block; the lines before the first title are 'head', today's line is 'today'. */
export function blocksOf(text: string, lang: Lang): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [i, part] of text.split('\n\n').entries()) {
    const lines = part.split('\n')
    const title = /^\[([^\]]+)\]/.exec(lines[0])
    if (title) out[TITLES[title[1]] ?? fail('title', lines[0])] = lines.slice(1)
    else if (i === 0) out.head = lines
    else if (/^(Today is|오늘은) /.test(part)) out.today = lines
    else if (/^(Dates people keep|앞으로 석 달)/.test(part)) out.holidays = lines
    else fail(`block in ${lang}`, part)
  }
  return out
}
export const lineOf = (lines: readonly string[] | undefined, ...starts: string[]): string => {
  const hit = (lines ?? []).find((l) => starts.some((s) => l.startsWith(s)))
  const start = starts.find((s) => hit?.startsWith(s)) ?? ''
  return hit ? hit.slice(start.length) : ''
}

export interface PillarLine {
  stem: string
  branch: string
  stemRole: string
  branchRole: string
}
/** The four pillar lines (null = the hour is not known). */
export function pillarsOf(lines: readonly string[], lang: Lang): Record<Place, PillarLine | null> {
  const names = lang === 'ko' ? ['연', '월', '일', '시'] : ['Year', 'Month', 'Day', 'Hour']
  const at = (i: number): PillarLine | null => {
    const line = lines.find(
      (l) => l.startsWith(`- ${names[i]} (`) || l.startsWith(`- ${names[i]}(`)
    )
    if (!line) return fail('pillar line', names[i])
    const rest = line.slice(line.indexOf('): ') + 3)
    if (rest === 'unknown' || rest === '모름') return null
    const parts = lang === 'ko' ? rest.split(' / ') : rest.split('. ')
    const [[up, upRole], [down, downRole]] = parts.map((x) => x.split(' = '))
    if (lang === 'ko') {
      const [s, b] = [letterAt(up, lang), letterAt(down, lang)]
      if (!up.endsWith(`(${KO_STEM_NAMES[STEMS.indexOf(s)]})`)) fail('name of the stem', line)
      if (!down.includes(`(${KO_BRANCH_NAMES[BRANCHES.indexOf(b)]}, `)) fail('branch name', line)
    }
    return {
      stem: letterAt(up, lang),
      branch: letterAt(down, lang),
      stemRole: upRole,
      branchRole: downRole,
    }
  }
  return { year: at(0), month: at(1), day: at(2), hour: at(3) }
}

/** 'Earth 4, own people: …' → element, count, place from the self. */
export function elementsOf(lines: readonly string[], lang: Lang) {
  const names = lang === 'ko' ? KO_ELEMENTS : ELEMENTS
  return lines.flatMap((l) => {
    const m = /^- (\S+) (\d), ([^:]+): /.exec(l)
    const i = m ? names.findIndex((n) => n === m[1].toLowerCase()) : -1
    if (!m || i < 0) return []
    return [
      { element: i, count: Number(m[2]), group: EVERYDAY[lang].findIndex((w) => w.includes(m[3])) },
    ]
  })
}
/** 'water, then wood' → element numbers. */
export const elementNames = (text: string, lang: Lang): number[] =>
  text
    .replace(/\.$/, '')
    .split(lang === 'ko' ? /, 그다음 |, / : /, then |, /)
    .filter(Boolean)
    .map((w) => indexIn(lang === 'ko' ? KO_ELEMENTS : ELEMENTS, w.replace(/ ?\(.*$/, ''), text))
/** 'year Rooster + month Dragon: join' → ['join 'year 酉 + month 辰'']. */
export function insideOf(text: string, lang: Lang): string[] {
  return text.split('; ').flatMap((part) => {
    const at = part.lastIndexOf(': ')
    const kinds = part.slice(at + 2).split(', ')
    // Pairs are parted by a comma too, so take the letters by their ' + '.
    const placed: Array<Array<[Place, string]>> = []
    for (const bit of part.slice(0, at).split(' + ')) {
      const here = placedIn(bit, lang)
      if (!placed.length) placed.push(here)
      else {
        const same = here.filter(([, c]) => c === here[0][1])
        placed[placed.length - 1].push(...same)
        const next = here.slice(same.length)
        if (next.length) placed.push(next)
      }
    }
    return placed.flatMap((letters) =>
      kinds.map((k) => {
        const said = letters.map(([p, c]) => `${p} ${c}`).sort()
        return `${kindOf(k, lang, text)} ${said.join(' + ')}`
      })
    )
  })
}

/** 'wood (only hidden in day Goat)' → without what stands in brackets, nested ones too. */
export function outsideBrackets(text: string): string {
  const next = text.replace(/ ?\([^()]*\)/g, '')
  return next === text ? text : outsideBrackets(next)
}
export const signIn = (text: string, lang: Lang): string => {
  const i = (lang === 'ko' ? KO_SIGNS : EN_SIGNS).findIndex((s) => text.includes(s))
  return i < 0 ? fail('sign', text) : EN_SIGNS[i]
}
export const bodyIn = (text: string, lang: Lang): string => {
  if (lang === 'en') {
    const special = Object.keys(PRINTED).find((n) => text.startsWith(n))
    return special
      ? PRINTED[special]
      : (EN_BODIES.find((n) => text.startsWith(n)) ?? fail('planet', text))
  }
  const i = KO_BODIES.findIndex((n) => text.startsWith(`${n} `) || text === n)
  return i < 0 ? fail('planet', text) : EN_BODIES[i]
}
export interface SkyPlace {
  body: string
  sign: string
  /** The other sign of that day and the clock time between the two, when the birth time is unknown. */
  other: { sign: string; clock: string; before: boolean } | null
  house: number | null
  backward: boolean
}
export function planetsOf(line: string, lang: Lang): SkyPlace[] {
  return line.split(' · ').map((x) => {
    const change = /\(([^)]*(?:if born|태어났으면)[^)]*)\)/.exec(x)
    const plain = change ? x.replace(change[0], '') : x
    const house = lang === 'ko' ? /(\d+)하우스/.exec(plain) : /house (\d+)/.exec(plain)
    return {
      body: bodyIn(x, lang),
      sign: signIn(plain, lang),
      other: change
        ? {
            sign: signIn(change[1], lang),
            clock: clockIn(change[1], lang),
            before: /born before|전에 태어났으면/.test(change[1]),
          }
        : null,
      house: house ? Number(house[1]) : null,
      backward: / \(backward\)$| 역행$/.test(plain),
    }
  })
}
/** '10:32 PM' / '오후 10시 32분' → '22:32'; a border beside midnight has no clock time. */
export function clockIn(text: string, lang: Lang): string {
  if (/just after midnight|자정 바로 뒤에/.test(text)) return '00:10'
  if (/just before midnight|자정 바로 전에/.test(text)) return '23:50'
  const m =
    lang === 'ko'
      ? /(오전|오후) (\d{1,2})시(?: (\d{1,2})분)?/.exec(text)
      : /(\d{1,2}):(\d{2}) (AM|PM)/.exec(text)
  if (!m) return fail('clock', text)
  const [h, min, pm] =
    lang === 'ko' ? [m[2], m[3] ?? '0', m[1] === '오후'] : [m[1], m[2], m[3] === 'PM']
  return `${String((Number(h) % 12) + (pm ? 12 : 0)).padStart(2, '0')}:${String(Number(min)).padStart(2, '0')}`
}

export interface AngleAt {
  body: string
  target: string
  angle: number
}
const angleIn = (text: string, body: string, lang: Lang): AngleAt => {
  if (lang === 'ko') {
    const m = /^(\S+) (겹침|\d+도)/.exec(text) ?? fail('angle', text)
    return { body, target: bodyIn(m[1], lang), angle: ANGLES[m[2]] }
  }
  const m = /^(conjunct|sextile|square|trine|opposite) (.+)$/.exec(text) ?? fail('angle', text)
  return { body, target: bodyIn(m[2], lang), angle: ANGLES[m[1]] }
}
/** 'Sun trine midheaven 0.3; …' */
export const birthAnglesOf = (line: string, lang: Lang) =>
  line.split('; ').map((x) => {
    const orb = Number(/ ([\d.]+)$/.exec(x)?.[1] ?? fail('degrees', x))
    const body = bodyIn(x, lang)
    const name = lang === 'ko' ? KO_BODIES[EN_BODIES.indexOf(body)] : body
    const start =
      lang === 'en' && body === 'Ascendant'
        ? 'rising point'
        : body === 'MC' && lang === 'en'
          ? 'midheaven'
          : name
    return { ...angleIn(x.slice(start.length + 1), body, lang), orb }
  })
/** '- Saturn: square Moon Mar 17, 2027; …' → one entry per angle with its days. */
export function slowOf(lines: readonly string[], lang: Lang) {
  return lines.flatMap((l) => {
    const m = /^- (\S+): (.+)$/.exec(l)
    const names = lang === 'ko' ? KO_BODIES : EN_BODIES
    if (!m || !names.includes(m[1])) return []
    const body = bodyIn(m[1], lang)
    return m[2].split('; ').map((x) => ({
      ...angleIn(x, body, lang),
      about: / about | 대략 /.test(x),
      days: datesIn(x, lang),
    }))
  })
}
/** 'Jupiter now in house 3, house 4 from Aug 14, 2027' → the steps, houses or signs. */
export function passagesOf(lines: readonly string[], lang: Lang) {
  return lines.flatMap((l) => {
    if (!/ now in | 지금 /.test(l)) return []
    return l.split(lang === 'ko' ? ' / ' : '. ').map((x) => {
      const at = (text: string): number | string => {
        const h = lang === 'ko' ? /(\d+)하우스/.exec(text) : /house (\d+)/.exec(text)
        return h ? Number(h[1]) : signIn(text, lang)
      }
      const body = bodyIn(x, lang)
      const [first, ...later] =
        lang === 'ko' ? x.split(/, (?=\d{4}년|\d+월)/) : x.split(/, (?=house |[A-Z][a-z]+ from)/)
      let year = ''
      return {
        body,
        now: at(first.replace(/^.*(now in|지금) /, '')),
        later: later.map((t) => {
          // The year is written when it changes.
          const own = lang === 'ko' ? /(\d{4})년/.exec(t) : /, (\d{4})$/.exec(t)
          if (own) year = own[1]
          const dated = own ? t : lang === 'ko' ? `${year}년 ${t}` : `${t}, ${year}`
          return { at: at(t.replace(/, \d{4}$/, '')), day: datesIn(dated, lang)[0] }
        }),
      }
    })
  })
}
