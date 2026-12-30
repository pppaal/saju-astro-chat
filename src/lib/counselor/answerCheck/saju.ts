/** 사주의 어긋남 — 해와 간지, 읽는 소리, 타고난 기둥, 10년, 오행의 수, 나이. 순수. */
import { SHEET_ELEMENTS, type SheetElement } from '@/lib/destiny/sheetWords'
import type { AnswerFacts, CycleFact, PersonFacts } from './facts'
import type { Hit } from './calendar'
import { dayNumber, looseWhens, spanIn, whensOf, yearsOfTalk, type YearContext } from './dates'
import type { Sentence } from './text'
import type { AnswerLang } from './types'
import type { Who } from './who'
import {
  animalLexicon,
  animalWord,
  BRANCH,
  BRANCH_READING,
  pairAt,
  pairIndex,
  pairOfReading,
  pairWord,
  readingOf,
  STEM,
  stemInEn,
  stemOfEn,
  stemOfReading,
  STEM_READING,
  yearPair,
} from './words'

interface PairMention {
  pair: string
  at: number
  end: number
}
const KO_PAIR = new RegExp(
  `(${STEM}${BRANCH})(?:\\((${STEM_READING}${BRANCH_READING})[^)]{0,6}\\))?|(${STEM_READING}${BRANCH_READING})년?\\((${STEM}${BRANCH})[^)]{0,6}\\)|(?<![가-힣])(${STEM_READING}${BRANCH_READING})(?=년(?!\\s?[동간])|월(?!요)|일주|\\s대운|\\s10년)`,
  'g'
)
const EN_ANIMAL = animalLexicon('en')
const EN_PAIR = new RegExp(
  `\\b(Yin|Yang)\\s(Wood|Fire|Earth|Metal|Water)\\s(?:over\\s(?:the\\s|a\\s)?)?(${EN_ANIMAL.source})\\b`,
  'g'
)

/** 네 기둥을 이어 적은 말 — '정해년 기유월 신해일 기해시'. */
const KO_ONE = `(?:(?:${STEM}${BRANCH})(?:\\([가-힣]{2}\\))?|${STEM_READING}${BRANCH_READING}(?:\\(${STEM}${BRANCH}\\))?)`
const FOUR = new RegExp(
  `(?<![가-힣])(${KO_ONE})년,?\\s(${KO_ONE})월,?\\s(${KO_ONE})일(?:,?\\s(${KO_ONE})시)?`,
  'g'
)
const hanjaIn = (word: string) =>
  new RegExp(`${STEM}${BRANCH}`).exec(word)?.[0] ?? pairOfReading(word)

/** 글자 하나와 읽는 소리 — 辛(신) · 신(辛). */
const LETTER_READING = new RegExp(
  `(?<!${STEM}|${BRANCH})(${STEM}|${BRANCH})\\(([가-힣])\\)|(?<![가-힣])([가-힣])\\((${STEM}|${BRANCH})\\)`,
  'g'
)

const READING = new RegExp(`${STEM_READING}|${BRANCH_READING}`)

function mentions(text: string, lang: AnswerLang, out: Hit[]): PairMention[] {
  /** 음양이 어긋나 예순 가지에 없는 짝. */
  const noSuchPair = (at: number, end: number) =>
    out.push({
      kind: 'no_such_pair',
      data: lang === 'ko' ? '60갑자에 없는 짝' : 'not one of the sixty pairs',
      at,
      end,
    })
  if (lang === 'en')
    return [...text.matchAll(EN_PAIR)].flatMap((m) => {
      const pair = `${stemOfEn(m[1], m[2])}${EN_ANIMAL.idOf(m[3])}`
      const [at, end] = [m.index, m.index + m[0].length]
      if (pairIndex(pair) >= 0) return [{ pair, at, end }]
      noSuchPair(at, end)
      return []
    })
  for (const m of text.matchAll(LETTER_READING)) {
    const [hanja, said] = m[1] ? [m[1], m[2]] : [m[4], m[3]]
    // '물(癸)' · '소(丑)' 는 소리가 아니라 뜻이다.
    if (READING.test(said) && readingOf(hanja) !== said)
      out.push({
        kind: 'reading',
        data: `${hanja}(${readingOf(hanja)})`,
        at: m.index,
        end: m.index + m[0].length,
      })
  }
  return [...text.matchAll(KO_PAIR)].flatMap((m) => {
    const hanja = m[1] ?? m[4]
    const said = m[2] ?? m[3]
    const [at, end] = [m.index, m.index + m[0].length]
    if (hanja && said && readingOf(hanja) !== said) {
      out.push({ kind: 'reading', data: `${hanja}(${readingOf(hanja)})`, at, end })
      return []
    }
    const pair = hanja ?? pairOfReading(m[5])
    if (pairIndex(pair) >= 0) return [{ pair, at, end }]
    if (hanja && said) noSuchPair(at, end)
    return []
  })
}

// ─── 해의 간지 ────────────────────────────────────────────────────────────────────────

const YEAR_BEFORE: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<![\d~∼–-]|부터 )((?:19|20)\d\d)년(?:\s?(?:한\s)?해)?(?:은|는|이|의|인)?[,:]?\s?\(?$/,
  en: /(?<!(?:\bto|through|until|–|—|-)\s?(?:[A-Z][a-z]+\s)?(?:\d{1,2},\s)?)(?<!\d)((?:19|20)\d\d)(?:,|:| is| will be| brings)?\s?\(?(?:(?:a|an|the)\s)?$/,
}
const YEAR_AFTER: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /^\s?(?:대운|달|월|일|시|10년)/,
  en: /^\s?(?:month|day|hour|period|cycle|decade|pillar)/i,
}
/** 글자가 그해의 이름으로 쓰였다 — '丁未(정미)년은' · '庚寅(경인)의 해'. */
const YEAR_LABEL =
  /^(?:년(?!\s?(?:전|동안|간|단위))|의?\s해(?![가-힣]*\s?자리)|인\s(?:19|20)\d\d년)/
/** 문단이 해만 적고 시작했다 — '**2029년.** 기유(己酉)는 …'. */
const YEAR_LEAD = /^\W*((?:19|20)\d\d)년(?:\s?\([^)]{1,20}\))?[.:,\s]*$/
const YEAR_ANIMAL: Readonly<Record<AnswerLang, RegExp>> = {
  ko: new RegExp(
    `(?<!\\d)((?:19|20)\\d\\d)년(?:은|는|이|인)?,?\\s(?:[가-힣]{1,3}\\s)?(${animalLexicon('ko').source})(?:띠)?(?:의)?\\s?해`,
    'g'
  ),
  en: new RegExp(
    `(?<!\\d)((?:19|20)\\d\\d)(?:,| is)?\\s(?:(?:a|the)\\s)?(?:year of the\\s(${EN_ANIMAL.source})|(?:(?:Yin|Yang)\\s)?(?:(?:Wood|Fire|Earth|Metal|Water)\\s)?(${EN_ANIMAL.source})\\s[Yy]ear)`,
    'g'
  ),
}

// ─── 타고난 기둥 ──────────────────────────────────────────────────────────────────────

const PILLAR_OF: Readonly<Record<string, 'year' | 'month' | 'day' | 'time'>> = {
  해: 'year',
  연: 'year',
  년: 'year',
  달: 'month',
  월: 'month',
  날: 'day',
  일: 'day',
  시간: 'time',
  시: 'time',
  year: 'year',
  month: 'month',
  day: 'day',
  hour: 'time',
  time: 'time',
}
const PILLAR_BEFORE: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:태어난\s(해|달|날|시간|시)|(?<![가-힣])([연년월일시])주)(?:의|은|는|이|가|인)?(?:\s?(?:글자|기둥|자리)(?:는|은|인|가|이)?)?(?:\s?(?:모두|바로|곧))?[,:]?\s?\(?$/,
  en: /\b(year|month|day|hour|time) (?:pillar|pair)(?:,| is|:| \()?\s?(?:(?:a|the)\s)?$/i,
}
/** 표의 칸 이름 — '일주' · '태어난 날' · 'Day pillar'. */
const PILLAR_CELL =
  /^(?:태어난\s)?(해|달|날|시간|시)(?:의 기둥| 기둥)?$|^([연년월일시])주$|^(year|month|day|hour)(?: pillar)?$/i
const pillarCell = (cell: string | undefined) =>
  PILLAR_CELL.exec(cell ?? '')
    ?.slice(1)
    .find(Boolean)
    ?.toLowerCase()
const BORN_AFTER = /^\s(day|month|year|hour)\b/
const BORN_BEFORE = /\bborn (?:on|in) (?:a|an|the)\s$/i
const LETTER_OF_PILLAR = new RegExp(
  `태어난\\s(해|달|날|시간|시)(?:의)?\\s(?:윗|아랫|윗쪽\\s|아래\\s|위\\s)?글자(?:인|는|은|가)?\\s?(${STEM}|${BRANCH})(?!${STEM}|${BRANCH})`,
  'g'
)

// ─── 나를 뜻하는 글자 ─────────────────────────────────────────────────────────────────

const ELEMENT_KO: Readonly<Record<string, SheetElement>> = {
  나무: 'wood',
  불: 'fire',
  흙: 'earth',
  쇠: 'metal',
  금속: 'metal',
  물: 'water',
}
const ELEMENT_WORD_KO: Readonly<Record<SheetElement, string>> = {
  wood: '나무',
  fire: '불',
  earth: '흙',
  metal: '쇠',
  water: '물',
}
const elementWord = (e: SheetElement, lang: AnswerLang) =>
  lang === 'ko' ? ELEMENT_WORD_KO[e] : `${e[0].toUpperCase()}${e.slice(1)}`
const elementOfStem = (stem: string): SheetElement =>
  stemInEn(stem).split(' ')[1].toLowerCase() as SheetElement
const EL_KO = '(나무|불|흙|쇠|금속|물)'
const MASTER_KO = new RegExp(
  `(?:일간(?:\\([^)]{1,20}\\))?(?:은|이|인)?|나를 뜻하는(?:\\s글자(?:는|가|인)?)?)\\s(?:[가-힣\\s]{0,14}가리키는\\s)?(?:(${STEM})|(${STEM_READING})(?=\\(|[목화토금수](?![가-힣]))|${EL_KO}(?=이에요|예요|이고|이라|이며|이니|인데|[이인을를]?(?![가-힣])))`,
  'g'
)
/** '준호님은 甲木' · '기토 일간'. */
const MASTER_KO_SHORT = new RegExp(
  `(?:님은|님이)\\s(${STEM})(?=[木火土金水])|(?:(${STEM})[木火土金水]|(?<![가-힣])(${STEM_READING})[목화토금수])(?=\\s일간)`,
  'g'
)
const MASTER_EN =
  /\b(?:[Yy]ou're|[Yy]ou are|[Hh]e's|[Hh]e is|[Ss]he's|[Ss]he is|letter that stands for (?:you|him|her|each of you) is|Day Master(?: \([^)]{1,40}\))?(?: is|,|:)?|(?:core|self|own letter|day letter|day stem) is|(?<=[A-Z][a-z]{1,14}) is) (?:an? )?(?:"?(?:weak|strong)"? )?(Yin|Yang) (Wood|Fire|Earth|Metal|Water)\b(?!\s(?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Sheep|Monkey|Rooster|Dog|Pig|over|on top))/g

// ─── 오행의 수 ────────────────────────────────────────────────────────────────────────

const COUNT_KO = ['영', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱']
const COUNT_EN = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']
const NONE_KO = new RegExp(
  `${EL_KO}(?:\\([^)]{1,8}\\))?(?:이|가|은|는|도)?\\s(?:하나도|전혀|아예)\\s?없(?!으면|다면|을)`,
  'g'
)
const SOME_KO = new RegExp(
  `(?<![가-힣])${EL_KO}(?:\\([^)]{1,8}\\))?(?:이|가|은)\\s(하나|둘|셋|넷|다섯|여섯)(?!\\s?더)(?=[,.\\s이예고나])`,
  'g'
)
const NONE_EN =
  /\b(?:you have|there(?:'s| is)|chart has|with|has|have) no (?:visible )?(Wood|Fire|Earth|Metal|Water)\b(?! (?:year|month))/g

function elementHits(s: Sentence, who: Who, lang: AnswerLang): Hit[] {
  const out: Hit[] = []
  const judge = (e: SheetElement, n: number, at: number, end: number) => {
    const counts = who(at).map((p) => p.elements?.[e])
    if (!counts.length || counts.some((c) => c === undefined || c === n)) return
    out.push({
      kind: 'element',
      data: `${elementWord(e, lang)} ${[...new Set(counts)].join(' / ')}`,
      at,
      end,
    })
  }
  if (lang === 'ko') {
    if (!/여덟 글자|사주/.test(s.text)) return out
    for (const m of s.text.matchAll(NONE_KO))
      judge(ELEMENT_KO[m[1]], 0, m.index, m.index + m[0].length)
    if (/여덟 글자/.test(s.text) && !/말고|빼고/.test(s.text))
      for (const m of s.text.matchAll(SOME_KO))
        judge(ELEMENT_KO[m[1]], COUNT_KO.indexOf(m[2]), m.index, m.index + m[0].length)
    return out
  }
  if (/\b(?:eight|letters|characters|saju|chart)\b/i.test(s.text) && !/\b20\d\d\b/.test(s.text))
    for (const m of s.text.matchAll(NONE_EN))
      judge(
        m[1].toLowerCase() as SheetElement,
        COUNT_EN.indexOf('no'),
        m.index,
        m.index + m[0].length
      )
  return out
}

// ─── 달의 간지 ────────────────────────────────────────────────────────────────────────

/** 그날이 든 절기 달의 간지 — 경계(4~9일)에 가까우면 모른다고 한다. */
function monthPairAt(day: string): string | null {
  const [y, m, d] = day.split('-').map(Number)
  if (d >= 3 && d <= 9) return null
  // 절기 달의 순서: 寅월(2월 초)이 0.
  const k = ((((d > 9 ? m : m - 1) - 2) % 12) + 12) % 12
  const sajuYear = m === 1 || (m === 2 && d < 3) ? y - 1 : y
  const stem = ((((pairIndex(yearPair(sajuYear)) % 5) * 2 + 2) % 10) + k) % 10
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === (k + 2) % 12) return pairAt(i)
  return null
}
const middle = (from: string, through: string) =>
  new Date((Date.parse(`${from}T00:00:00Z`) + Date.parse(`${through}T00:00:00Z`)) / 2)
    .toISOString()
    .slice(0, 10)

// ─── 나이 ─────────────────────────────────────────────────────────────────────────────

const AGE_KO: readonly RegExp[] = [
  /(?<!\d)((?:19|20)\d\d)년\s?\(\s?(?:만\s)?(\d{1,2})세\s?\)/g,
  /(?<!\d)((?:19|20)\d\d)년,\s?(?:만\s)?(\d{1,2})세(?!\s?(?:부터|에서|[~∼–-]))/g,
]
const AGE_KO_REVERSED =
  /(?<![\d~∼–-])(?:만\s)?(\d{1,2})세(?:\s?\(\s?|(?:가|이)?\s(?:되는|되시는|인)\s)((?:19|20)\d\d)년/g
/** '48세인 지금' — 오늘의 나이. */
const AGE_KO_NOW =
  /(?<![\d~∼–-])(만\s)?(\d{1,2})세인\s(?:지금|올해)|지금\s(만\s)?(\d{1,2})세(?!\s?[~∼–-]|부터)/g
const AGE_EN: readonly RegExp[] = [
  /(?<!\d)((?:19|20)\d\d)\s?\(\s?(?:at )?(?:age|aged|turning|you turn|you're|when you turn)\s(\d{1,2})\s?\)/gi,
  /(?<!\d)((?:19|20)\d\d),?\s(?:turning|at age|age|when you(?:'ll)? turn|you(?:'ll)? turn|the year you turn)\s(\d{1,2})\b/gi,
]
/** '43~53세(2022년 10월~2032년 10월)' · 'ages 43 to 53, 2022 to 2032'. */
const AGES_YEARS: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)(\d{1,2})(?:세)?\s?(?:부터|에서|[~∼–-])\s?(\d{1,2})세(?:까지)?,?\s?\(?((?:19|20)\d\d)년?(?:\s\d{1,2}월)?(?:\s\d{1,2}일)?\s?(?:부터|에서|[~∼–-])\s?((?:19|20)\d\d)(?!\d)/g,
  en: /(?<!\d)(\d{1,2})\s?(?:to|–|—|-)\s?(\d{1,2}),?\s?\(?(?:about |around |from )?(?:[A-Z][a-z]+ (?:\d{1,2}, )?)?((?:19|20)\d\d)\s?(?:to|–|—|-)\s?(?:[A-Z][a-z]+ (?:\d{1,2}, )?)?((?:19|20)\d\d)/g,
}

/** 해가 먼저 — '2039년부터 2048년, 만 54~63세' · '2034 to 2043, the years you turn 44 to 53'. */
const YEARS_AGES: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)((?:19|20)\d\d)년?(?:\s\d{1,2}월)?\s?(?:부터|에서|[~∼–-])\s?((?:19|20)\d\d)년(?:\s\d{1,2}월)?(?:까지)?(?:,\s?|\s?\()(?:만\s)?(\d{1,2})(?:세)?\s?(?:부터|에서|[~∼–-])\s?(\d{1,2})세/g,
  en: /(?<!\d)((?:19|20)\d\d)\s?(?:to|through|–|—|-)\s?((?:19|20)\d\d),?\s?\(?(?:(?:the\s)?years\syou\sturn|when\syou(?:'re|\sturn)|ages?)\s(\d{1,2})\s?(?:to|through|–|—|-)\s?(\d{1,2})/gi,
}

function ageHits(s: Sentence, who: Who, lang: AnswerLang): Hit[] {
  const out: Hit[] = []
  /** 그해에 될 수 있는 나이 — 생일 앞과 뒤. 한국어로 '만'을 붙이지 않은 나이는 세는 나이일 수도 있다. */
  const fits = (p: PersonFacts, year: number, age: number, loose: boolean) => {
    const turning = year - Number(p.birth.slice(0, 4))
    return age === turning || age === turning - 1 || (loose && age === turning + 1)
  }
  const judge = (
    pairs: ReadonlyArray<[number, number]>,
    at: number,
    end: number,
    loose: boolean
  ) => {
    const people = who(at)
    if (!people.length || people.some((p) => pairs.every(([y, a]) => fits(p, y, a, loose)))) return
    out.push({
      kind: 'age',
      data: people
        .map((p) => pairs.map(([y]) => `${y}: ${y - Number(p.birth.slice(0, 4))}`).join(', '))
        .join(' / '),
      at,
      end,
    })
  }
  const loose = (claim: string) => lang === 'ko' && !claim.includes('만')
  for (const re of lang === 'ko' ? AGE_KO : AGE_EN)
    for (const m of s.text.matchAll(re))
      judge([[Number(m[1]), Number(m[2])]], m.index, m.index + m[0].length, loose(m[0]))
  if (lang === 'ko')
    for (const m of s.text.matchAll(AGE_KO_REVERSED))
      judge([[Number(m[2]), Number(m[1])]], m.index, m.index + m[0].length, loose(m[0]))
  // 그 사람의 10년을 그대로 적은 것이면 맞는 말이다 — 끝 나이와 끝 해가 한 살 어긋나 보여도.
  const isCycle = (at: number, ages: readonly [number, number], years: readonly [number, number]) =>
    who(at).some((p) => p.cycles.some((c) => sameSpan(c, { years, ages })))
  // 끝 나이는 다음 10년이 시작하는 나이로도, 마지막 생일의 나이로도 적는다.
  for (const m of s.text.matchAll(AGES_YEARS[lang])) {
    if (isCycle(m.index, [Number(m[1]), Number(m[2])], [Number(m[3]), Number(m[4])])) continue
    judge(
      [
        [Number(m[3]), Number(m[1])],
        [Number(m[4]), Number(m[2])],
      ],
      m.index,
      m.index + m[0].length,
      true
    )
  }
  for (const m of s.text.matchAll(YEARS_AGES[lang])) {
    if (isCycle(m.index, [Number(m[3]), Number(m[4])], [Number(m[1]), Number(m[2])])) continue
    judge(
      [
        [Number(m[1]), Number(m[3])],
        [Number(m[2]), Number(m[4])],
      ],
      m.index,
      m.index + m[0].length,
      true
    )
  }
  if (lang === 'ko')
    for (const m of s.text.matchAll(AGE_KO_NOW)) {
      const said = Number(m[2] ?? m[4])
      const top = m[1] || m[3] ? 0 : 2
      const people = who(m.index)
      if (!people.length || people.some((p) => said >= p.age && said <= p.age + top)) continue
      out.push({
        kind: 'age',
        data: people.map((p) => `만 ${p.age}세`).join(' / '),
        at: m.index,
        end: m.index + m[0].length,
      })
    }
  return out
}

// ─── 모으기 ───────────────────────────────────────────────────────────────────────────

interface TenYears {
  years: readonly [number, number] | null
  ages: readonly [number, number] | null
}
const YEAR_SPAN: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)((?:19|20)\d\d)년?(?:\s\d{1,2}월)?(?:\s\d{1,2}일)?\s?(?:부터|에서|[~∼–-])\s?((?:19|20)\d\d)(?!\d)/g,
  en: /(?<!\d)((?:19|20)\d\d),?\s?(?:to|through|until|–|—|-)\s?(?:[A-Z][a-z]+\s(?:\d{1,2},\s)?)?((?:19|20)\d\d)(?!\d)/g,
}
const AGE_SPAN: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)(\d{1,2})(?:세)?\s?(?:부터|에서|[~∼–-])\s?(\d{1,2})세/g,
  en: /(?:\bages?\s|\bfrom\s|^\|?\s?)(\d{1,2})\s?(?:to|through|–|—|-)\s?(\d{1,2})(?!\d|\s?(?:minutes|hours|days|weeks|months|percent|%))/g,
}
const FAR = 60
/** 글자 바로 앞에서 말한 10년 — 글자와의 사이에 다른 글자나 다른 때가 없을 때만. */
function spanBefore(before: string, lang: AnswerLang): TenYears | null {
  const last = (re: RegExp) => [...before.matchAll(re)].at(-1)
  const near = (m: RegExpMatchArray | undefined) =>
    m && before.length - (m.index! + m[0].length) <= FAR ? m : undefined
  const [y, a] = [near(last(YEAR_SPAN[lang])), near(last(AGE_SPAN[lang]))]
  if (!y && !a) return null
  const from = Math.min(y?.index ?? Infinity, a?.index ?? Infinity)
  const between = before.slice(from)
  if (
    new RegExp(`${STEM}${BRANCH}`).test(between) ||
    (lang === 'en' && between.search(EN_PAIR) >= 0)
  )
    return null
  const pairOf = (m: RegExpMatchArray | undefined) =>
    m ? ([Number(m[1]), Number(m[2])] as const) : null
  return { years: pairOf(y), ages: pairOf(a) }
}
const sameSpan = (c: CycleFact, { years, ages }: TenYears) => {
  const from = Number(c.from.slice(0, 4))
  const through = Number(c.through.slice(0, 4))
  return (
    (!years || (years[0] === from && (years[1] === through || years[1] === through - 1))) &&
    (!ages || (ages[0] === c.fromAge && (ages[1] === c.toAge || ages[1] === c.toAge + 1)))
  )
}

const NO_YEAR: YearContext = {
  block: 0,
  year: null,
  told: new Set(),
  asked: new Set(),
  dated: new Set(),
}
/** 1970-01-01 은 辛巳. */
const dayPair = (day: string) => pairAt(17 + dayNumber(day))
/** 날 바로 뒤에 적힌 일진 — '3월 2일 庚辰(경진)'. 날이 없으면 false. */
function dayBefore(
  before: string,
  pair: string,
  whens: ReturnType<typeof looseWhens>,
  s: Sentence,
  today: string,
  lang: AnswerLang,
  say: (kind: Hit['kind'], data: string) => void
): boolean {
  const w = whens.find((x) => !x.range && x.to.day !== null && DAY_GAP.test(before.slice(x.end)))
  if (!w || w.at >= before.length || lang === 'en') return false
  const dated = whensOf(s, NO_YEAR, lang, today)
  const year = Number(today.slice(0, 4))
  const years = [...(dated.find((x) => x.at === w.at)?.years ?? []), year, year + 1, year + 2]
  const days = [...new Set(years)].flatMap((y) => spanIn(w, y)?.from ?? [])
  if (days.length && days.every((d) => dayPair(d) !== pair))
    say('pillar', days.map((d) => `${d} ${pairWord(dayPair(d), lang)}`).join(' / '))
  return true
}
const DAY_GAP = /^(?:\([일월화수목금토]\)|\s?[일월화수목금토]요일)?,?\s?$/
const ZIWEI_TALK: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /자미두수|대한|[가-힣]{2}궁/,
  en: /Zi Wei|Palace/,
}
const ELEMENTS = new Set<string>(SHEET_ELEMENTS)

export function sajuHits(s: Sentence, who: Who, facts: AnswerFacts, lang: AnswerLang): Hit[] {
  const out: Hit[] = []
  const { text } = s
  const whens = looseWhens(text, lang)
  const fours = lang === 'ko' ? [...text.matchAll(FOUR)] : []
  for (const m of fours) {
    const said = m.slice(1).flatMap((w) => (w ? [hanjaIn(w)] : []))
    const known = who(m.index).map((p) =>
      (['year', 'month', 'day', 'time'] as const).map((k) => p.pillars[k])
    )
    if (
      known.length &&
      known.every((ps) => said.some((x, i) => ps[i] !== undefined && ps[i] !== x))
    )
      out.push({
        kind: 'pillar',
        data: known.map((ps) => ps.map((x) => x ?? '?').join(' ')).join(' / '),
        at: m.index,
        end: m.index + m[0].length,
      })
  }
  for (const m of mentions(text, lang, out)) {
    if (fours.some((f) => m.at >= f.index && m.at < f.index + f[0].length)) continue
    const before = text.slice(0, m.at)
    const after = text.slice(m.end)
    const say = (kind: Hit['kind'], data: string) => out.push({ kind, data, at: m.at, end: m.end })
    const people = who(m.at)

    const year = YEAR_BEFORE[lang].exec(before)
    if (year && !YEAR_AFTER[lang].test(after)) {
      const y = Number(year[1])
      const right = yearPair(y)
      // 태어난 해는 입춘 앞이면 앞 해의 글자다.
      if (m.pair !== right && !people.some((p) => p.birth.startsWith(`${y}`)))
        say('year_pair', `${y}: ${pairWord(right, lang)}`)
      continue
    }
    const lead = lang === 'ko' ? YEAR_LEAD.exec(s.paragraph.slice(0, s.start + m.at)) : null
    if (lead || (lang === 'ko' && YEAR_LABEL.test(after) && !/태어난|나신/.test(before))) {
      // 같은 문단과 머리말이 말한 해 가운데 어느 해의 글자도 아닐 때만. 입춘 앞은 앞 해의 글자다.
      const near = `${s.heading} ${s.paragraph}`
      const said = lead ? [Number(lead[1])] : yearsOfTalk(near, facts.today)
      const told = /[12]월|입춘|설|아직/.test(near) ? said.flatMap((y) => [y, y - 1]) : said
      if (told.length && told.every((y) => yearPair(y) !== m.pair))
        say(
          'year_pair',
          [...new Set(told)].map((y) => `${y}: ${pairWord(yearPair(y), lang)}`).join(' / ')
        )
      continue
    }
    const column = s.cells ? before.split('|').length - 2 : 0
    const pillarWord =
      PILLAR_BEFORE[lang].exec(before)?.slice(1).find(Boolean)?.toLowerCase() ??
      (BORN_BEFORE.test(before) ? BORN_AFTER.exec(after)?.[1] : undefined) ??
      (column > 0 ? (pillarCell(s.cells?.[0]) ?? pillarCell(s.head?.[column])) : undefined)
    if (pillarWord) {
      const k = PILLAR_OF[pillarWord]
      const known = people.map((p) => p.pillars[k])
      if (known.length && known.every((x) => x !== undefined && x !== m.pair))
        say('pillar', [...new Set(known)].map((x) => pairWord(x as string, lang)).join(' / '))
      continue
    }
    // 절기의 한 달 — '12월 7일~1월 4일 庚子(경자) 달' · 'September 7 to October 7, Yin Earth Rooster'.
    const monthly = whens
      .filter((w) => w.range && w.from.day !== null && w.to.day !== null && w.end <= m.at)
      .at(-1)
    const labelled =
      /^\s?(?:달|월)|^ month/.test(after) || (lang === 'en' && /saju month[^.]*$/.test(before))
    if (labelled || (monthly && /^[\s,:;(|—–-]*$/.test(text.slice(monthly.end, m.at)))) {
      if (!monthly) continue
      const dated = whensOf(s, NO_YEAR, lang, facts.today).find((x) => x.at === monthly.at)
      const rights = (dated?.years ?? []).flatMap((y) => {
        const x = spanIn(monthly, y)
        const days = x ? dayNumber(x.through) - dayNumber(x.from) : 0
        return x && days >= 20 && days <= 40 ? [monthPairAt(middle(x.from, x.through))] : [null]
      })
      if (rights.length && rights.every((x) => x !== null && x !== m.pair))
        say('cycle', rights.map((x) => pairWord(x as string, lang)).join(' / '))
      continue
    }
    if (dayBefore(before, m.pair, whens, s, facts.today, lang, say)) continue
    const span = spanBefore(s.paragraph.slice(0, s.start + m.at), lang)
    if (!span || ZIWEI_TALK[lang].test(text)) continue
    // 그 기간을 10년으로 가진 사람이 있고, 그 사람 누구의 글자도 아닐 때.
    const at = people.flatMap((p) => p.cycles.find((c) => sameSpan(c, span)) ?? [])
    if (at.length && at.every((c) => c.pair !== m.pair))
      say('cycle', [...new Set(at.map((c) => pairWord(c.pair, lang)))].join(' / '))
  }
  for (const m of text.matchAll(YEAR_ANIMAL[lang])) {
    const branch = animalLexicon(lang).idOf(m[2] ?? m[3])
    const right = yearPair(Number(m[1]))[1]
    if (branch && branch !== right)
      out.push({
        kind: 'year_pair',
        data: `${m[1]}: ${animalWord(right, lang)}`,
        at: m.index,
        end: m.index + m[0].length,
      })
  }
  const judgeStem = (at: number, end: number, stem: string | null, element: string) => {
    const days = who(at).map((p) => p.pillars.day?.[0])
    if (!days.length) return
    const fits = (d: string | undefined) =>
      d === undefined || (stem ? d === stem : elementOfStem(d) === element)
    if (days.some(fits)) return
    out.push({
      kind: 'day_master',
      data: [...new Set(days as string[])]
        .map((d) =>
          lang === 'ko'
            ? `${d}(${readingOf(d)}), ${elementWord(elementOfStem(d), lang)}`
            : stemInEn(d)
        )
        .join(' / '),
      at,
      end,
    })
  }
  if (lang === 'ko') {
    for (const m of text.matchAll(MASTER_KO))
      judgeStem(
        m.index,
        m.index + m[0].length,
        m[1] ?? (m[2] ? stemOfReading(m[2]) : null),
        ELEMENT_KO[m[3]] ?? ''
      )
    for (const m of text.matchAll(MASTER_KO_SHORT))
      judgeStem(m.index, m.index + m[0].length, m[1] ?? m[2] ?? stemOfReading(m[3]), '')
    for (const m of text.matchAll(LETTER_OF_PILLAR)) {
      const known = who(m.index).map((p) => p.pillars[PILLAR_OF[m[1]]])
      if (known.length && known.every((x) => x !== undefined && !x.includes(m[2])))
        out.push({
          kind: 'pillar',
          data: known.map((x) => pairWord(x as string, lang)).join(' / '),
          at: m.index,
          end: m.index + m[0].length,
        })
    }
  } else
    for (const m of text.matchAll(MASTER_EN))
      if (ELEMENTS.has(m[2].toLowerCase()))
        judgeStem(m.index, m.index + m[0].length, stemOfEn(m[1], m[2]), '')
  out.push(...elementHits(s, who, lang), ...ageHits(s, who, lang))
  return out
}
