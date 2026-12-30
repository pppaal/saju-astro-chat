/** 점성의 어긋남 — 태어난 자리의 별자리와 하우스, 하우스가 시작하는 별자리, 회귀의 해. 순수. */
import { bodyName, houseName } from '@/lib/destiny/rawTables/words'
import { signWords } from '@/lib/destiny/sheetWords'
import type { Hit } from './calendar'
import { yearsIn } from './dates'
import type { AnswerFacts } from './facts'
import type { Sentence } from './text'
import type { AnswerLang } from './types'
import type { Who } from './who'
import { bodyLexicon, signLexicon } from './words'

/** 지금 하늘이나 움직이는 자리를 말한다 — 태어난 자리와 견줄 수 없다. */
const MOVING: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /들어(?:가|와|오|온|옵|서|선)|옮|지나|머무|머물|도착|떠나|벗어|건너|닿|트랜짓|프로그레션|진행|솔라\s?리턴|생일 차트|생일에 뽑|하늘에서/,
  en: /\b(?:enters?|entering|moves?|moving|pass(?:es|ing)?|transit\w*|travels?|cross(?:es)?|arriv\w+|leaves?|stays?|goes|going|returns?|reach\w*|progressed|solar return|birthday chart|in the sky|overhead)\b/i,
}
const TIMED: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:19|20)\d\d년|\d월|올해|내년|지금|요즘|이번|다음|무렵/,
  en: /\b(?:19|20)\d\d\b|\b(?:January|February|March|April|June|July|August|September|October|November|December|this year|next year|now|currently|will)\b/,
}
/** 한 해짜리 차트나 두 사람을 합친 차트를 풀이하는 문단 — 그 자리는 태어난 자리가 아니다. */
const YEAR_CHART: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /솔라\s?리턴|컴포지트|컴포짓|(?:합친|합성|하나로 합|관계(?:의)?)\s?차트|(?:한|올)\s?해 차트|1년 차트|생일(?:에|부터|날)?[^.]{0,14}차트|프로그레션/,
  en: /solar return|composite|birthday (?:year )?chart|(?:year(?:'s|ly)?|annual) chart|chart for (?:the|your) year|progressed/i,
}
const NATAL: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /태어날 때|태어난 (?:순간|때|시각)|타고난|원래/,
  en: /\b(?:birth chart|natal|born|at birth)\b/i,
}
/** 태어난 자리를 말하는 문장인가 — 때나 움직임이 앞이나 바로 뒤에 있으면 아니다. */
function isNatal(s: Sentence, at: number, end: number, lang: AnswerLang): boolean {
  const { text } = s
  if (NATAL[lang].test(text)) return true
  if (YEAR_CHART[lang].test(s.paragraph) || YEAR_CHART[lang].test(s.heading)) return false
  return (
    !TIMED[lang].test(text.slice(0, at)) &&
    !MOVING[lang].test(text.slice(Math.max(0, at - 12), end + 14))
  )
}

const NOTE = '(?:\\s?\\([^)]{1,40}\\))?'
const RULES: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /맡|주인|다스|이끄|없|비어|맞은편|마주/,
  en: /\brul|lord|govern|in charge|no planets?|empty|\bnot\b|angle|aspect|oppos|across|facing|against|squar|trine|support|help|meets?|connect|touch|link|\b(?:sun|moon)\b/i,
}
const BOTH: Readonly<Record<AnswerLang, RegExp>> = { ko: /둘 다/, en: /\bboth\b/ }
const OVERLAY: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /들어|서로|두 분|상대|본인|옆|겹/,
  en: /\b(?:falls?|lands?|comes? into|sits? in (?:his|her|your|[A-Z][a-z]+'s)|each other|both)\b/,
}
const HOUSE_WORDS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
]
const HOUSE: Readonly<Record<AnswerLang, string>> = {
  ko: '(?<![\\d~–-])(\\d{1,2})\\s?하우스',
  en: `(?:\\b[Hh]ouse\\s(\\d{1,2})|\\b(\\d{1,2})(?:st|nd|rd|th)\\s[Hh]ouse|\\b(${HOUSE_WORDS.join('|')})\\s[Hh]ouse)`,
}
const houseOf = (groups: readonly (string | undefined)[]): number => {
  const word = groups.find((g) => g !== undefined) ?? ''
  const n = /^\d/.test(word) ? Number(word) : HOUSE_WORDS.indexOf(word) + 1
  return n >= 1 && n <= 12 ? n : 0
}

const onlyHouse = (cell: string, lang: AnswerLang) => new RegExp(`^${HOUSE[lang]}$`).exec(cell)
const isHouse = (cell: string, lang: AnswerLang) => onlyHouse(cell, lang) !== null

interface Patterns {
  /** 행성(들) … 별자리. */
  bodySign: RegExp
  /** 별자리 … 행성(들). */
  signBody: RegExp
  /** 행성 바로 앞에 붙은 별자리. */
  ownSign: RegExp
  /** 행성(들) … 하우스. */
  bodyHouse: RegExp
  /** 하우스 … 행성들 — 두 번째 묶음에서 행성을 찾는다. */
  houseBody: RegExp
  /** 하우스가 어느 별자리에서 시작하나. */
  cusp: RegExp
  /** 별자리가 먼저 — '전갈자리로 시작하는 2하우스'. */
  cuspBefore: RegExp | null
  body: RegExp
}
function patterns(lang: AnswerLang): Patterns {
  const sign = signLexicon(lang).source
  const raw = bodyLexicon(lang).source
  const anyHouse = lang === 'ko' ? '\\d하우스' : '[Hh]ouse'
  if (lang === 'ko') {
    const body = `(?<![가-힣])${raw}`
    const list = `(${body}${NOTE}(?:\\s?(?:,|과|와|하고|이랑)\\s?${raw}${NOTE}){0,4})`
    const gap = (n: number) => `((?:(?!${raw}|${sign}|${anyHouse})[^.!?,;|]){0,${n}}?)`
    const held =
      '(?=\\s?(?:에|이[고라에었며]|예|여[서요]|고|라|로\\s|,|\\.|\\)|$|\\||\\d{1,2}\\s?하우스))'
    return {
      bodySign: new RegExp(
        `${list}\\)?(?:이|가|은|는|도|:|\\s)${gap(45)}(?:\\d{1,2}하우스\\)?(?:의|에서|,)?\\s)?(${sign})${held}`,
        'g'
      ),
      signBody: new RegExp(
        `(${sign})(?:에 있는|에 놓인|의)?\\s(${raw})(?=[은이의과와,.)]|에|\\s|$)`,
        'g'
      ),
      ownSign: new RegExp(`${sign}(?:에 있는|에 놓인|의)?\\s$`),
      bodyHouse: new RegExp(
        `${list}(?:이|가|은|는|도|:|\\s?\\()?${gap(45)}(?:${sign}(?:에\\s있고,|에,|이고,?|로|의|,)?\\s)?${gap(25)}${HOUSE.ko}(?=\\)|에|예요|이에요|이고|라|,|\\.|$|\\s\\||\\s${sign})`,
        'g'
      ),
      houseBody: new RegExp(
        `${HOUSE.ko}\\)?${NOTE}(?:에|에는|에도|엔)\\s((?:(?!${anyHouse}|있|놓|모여|모인)[^.!?;|]){1,60})(?=있|놓|모여|모인)`,
        'g'
      ),
      cuspBefore: new RegExp(`(${sign})(?:에서|로)\\s시작하는\\s${HOUSE.ko}`, 'g'),
      cusp: new RegExp(
        `${HOUSE.ko}\\)?(?:가|는|은|도)?\\s(?:(?!${sign}|${anyHouse}|시작)[^.!?;|]){0,30}?(${sign})(?:에서|로|부터)(?:\\s?시작|,)`,
        'g'
      ),
      body: new RegExp(`(${body})(?=\\)?${NOTE}(?:이|가|도|은|는|,|과|와|까지|하고|\\s))`, 'g'),
    }
  }
  const body = `\\b${raw}\\b`
  const join = `(?:,\\s(?:and\\s)?|\\sand\\s|\\s&\\s)(?:your\\s|his\\s|her\\s|the\\s)?`
  const list = `(${body}${NOTE}(?:${join}${body}${NOTE}){0,4})`
  const gap = (n: number) => `((?:(?!${body}|\\b${sign}\\b|${anyHouse})[^.!?;:|]){0,${n}}?)`
  return {
    cuspBefore: null,
    bodySign: new RegExp(
      `${list}${gap(50)}\\b(?:in|is|at|:)\\s(?:the sign of\\s)?(${sign})\\b(?!\\s(?:rising|Ascendant|Midheaven|MC)|'s)`,
      'g'
    ),
    signBody: new RegExp(`\\b(${sign})\\s(${raw}|rising)\\b`, 'g'),
    ownSign: new RegExp(`\\b${sign}\\s$`),
    bodyHouse: new RegExp(
      `${list}(?:${gap(50)})(?:(?:in|:)\\s${sign},?\\s)?(?:${gap(20)})(?:in|\\()\\s?(?:(?:your|his|her|the|[A-Z][a-z]+'s)\\s)?${HOUSE.en}`,
      'g'
    ),
    houseBody: new RegExp(
      `${HOUSE.en}\\)?${NOTE},?\\s(?:also\\s)?(?:has|holds|contains|carries)\\s((?:(?!${anyHouse}|\\b(?:in|but|while|which|because)\\b)[^.!?;|]){1,60})`,
      'g'
    ),
    cusp: new RegExp(
      `${HOUSE.en}\\)?(?:,(?:(?!${anyHouse})[^.!?;|]){1,70},)?\\s(?:starts|begins|opens|is)\\s(?:off\\s)?in\\s(${sign})\\b`,
      'g'
    ),
    body: new RegExp(`(${body})`, 'g'),
  }
}
const PATTERNS: Readonly<Record<AnswerLang, Patterns>> = { ko: patterns('ko'), en: patterns('en') }

const RETURN: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(토성|목성|천왕성|카이런)\s?회귀/,
  en: /\b(Saturn|Jupiter|Uranus|Chiron) return/,
}
const RETURN_KIND: Readonly<Record<string, string>> = {
  토성: 'saturn_return',
  목성: 'jupiter_return',
  천왕성: 'uranus_return',
  카이런: 'chiron_return',
  Saturn: 'saturn_return',
  Jupiter: 'jupiter_return',
  Uranus: 'uranus_return',
  Chiron: 'chiron_return',
}

export function skyHits(s: Sentence, who: Who, facts: AnswerFacts, lang: AnswerLang): Hit[] {
  const out: Hit[] = []
  const { text } = s
  const P = PATTERNS[lang]
  const bodies = (list: string, base: number) =>
    [...list.matchAll(P.body)].map((m) => ({
      id: bodyLexicon(lang).idOf(m[1]),
      word: m[1],
      at: base + m.index,
    }))
  const seen = new Set<string>()
  const push = (h: Hit, key: string) => {
    if (seen.has(key)) return
    seen.add(key)
    out.push(h)
  }

  const judgeSign = (id: string, sign: string, whoAt: number, at: number, end: number) => {
    const known = who(whoAt).map((p) => p.sky?.signs[id])
    if (!known.length || known.some((x) => !x || x.includes(sign))) return
    const names = [...new Set(known.flatMap((x) => x ?? []))]
    push(
      {
        kind: 'sign',
        data: `${bodyName(id, lang)}: ${names.map((x) => signWords(x, lang)).join(' / ')}`,
        at,
        end,
      },
      `s${id}${sign}`
    )
  }
  for (const m of text.matchAll(P.bodySign)) {
    const [at, end] = [m.index, m.index + m[0].length]
    if (RULES[lang].test(m[2]) || !isNatal(s, at, end, lang)) continue
    const named = bodies(lang === 'ko' ? `${m[1]} ` : m[1], at)
    // '금성과 …을 뜻하는 화성이 둘 다 사수자리' — 앞에서 말한 하나도 함께 본다.
    const other =
      BOTH[lang].test(m[2]) && named.length === 1 ? bodies(text.slice(0, at), 0).at(-1) : null
    for (const b of other ? [other, ...named] : named) {
      // 'Virgo Sun and Mars in Leo' — 태양은 앞에서 제 별자리를 이미 들었다.
      if (P.ownSign.test(text.slice(0, b.at))) continue
      judgeSign(b.id, signLexicon(lang).idOf(m[3]), b.at, at, end)
    }
  }
  for (const m of text.matchAll(P.signBody)) {
    const [at, end] = [m.index, m.index + m[0].length]
    if (!isNatal(s, at, end, lang)) continue
    const id = m[2] === 'rising' ? 'Ascendant' : bodyLexicon(lang).idOf(m[2])
    judgeSign(id, signLexicon(lang).idOf(m[1]), at, at, end)
  }

  // 서로의 하우스에 들어가는 자리를 말할 수 있는 문장인가 — 한 사람만 말하는 문장은 그 사람의 자리다.
  const acrossTwo =
    facts.people.length > 1 &&
    (OVERLAY[lang].test(text) ||
      facts.people.every((p) => !p.name || text.includes(p.name)) ||
      who(text.length).length > 1)
  const judgeHouse = (id: string, house: number, whoAt: number, at: number, end: number) => {
    if (!house || id === 'Ascendant' || id === 'MC') return
    if (acrossTwo && facts.overlays[id]?.includes(house)) return
    const known = who(whoAt).map((p) => p.sky?.houses?.[id])
    if (!known.length || known.some((x) => x === undefined || x === house)) return
    push(
      {
        kind: 'house',
        data: `${bodyName(id, lang)}: ${[...new Set(known)].map((h) => houseName(h as number, lang)).join(' / ')}`,
        at,
        end,
      },
      `h${id}${house}`
    )
  }
  for (const m of text.matchAll(P.bodyHouse)) {
    const [at, end] = [m.index, m.index + m[0].length]
    if (RULES[lang].test(`${m[2]}${m[3]}`) || !isNatal(s, at, end, lang)) continue
    for (const b of bodies(lang === 'ko' ? `${m[1]} ` : m[1], at))
      judgeHouse(b.id, houseOf(m.slice(4)), b.at, at, end)
  }
  for (const m of text.matchAll(P.houseBody)) {
    const [at, end] = [m.index, m.index + m[0].length]
    const segment = m.at(-1) as string
    if (RULES[lang].test(segment) || !isNatal(s, at, end, lang)) continue
    const base = at + m[0].length - segment.length
    for (const b of bodies(segment, base)) judgeHouse(b.id, houseOf(m.slice(1, -1)), at, at, end)
  }
  const judgeCusp = (house: number, sign: string, at: number, end: number) => {
    const known = who(at).map((p) => p.sky?.cusps?.[house - 1])
    if (!house || !known.length || known.some((x) => !x || x === sign)) return
    push(
      {
        kind: 'cusp',
        data: `${houseName(house, lang)}: ${[...new Set(known)].map((x) => signWords(x as string, lang)).join(' / ')}`,
        at,
        end,
      },
      `c${house}${sign}`
    )
  }
  // 한 해짜리 차트의 하우스는 다른 자리에서 시작한다.
  if (!YEAR_CHART[lang].test(s.paragraph) && !YEAR_CHART[lang].test(s.heading)) {
    for (const m of text.matchAll(P.cusp))
      judgeCusp(
        houseOf(m.slice(1, -1)),
        signLexicon(lang).idOf(m.at(-1) as string),
        m.index,
        m.index + m[0].length
      )
    for (const m of P.cuspBefore ? text.matchAll(P.cuspBefore) : [])
      judgeCusp(houseOf(m.slice(2)), signLexicon(lang).idOf(m[1]), m.index, m.index + m[0].length)
  }

  // 표의 줄 — 첫 칸이 행성이고 다른 칸이 별자리나 하우스 하나뿐일 때.
  if (s.cells && isNatal(s, 0, text.length, lang)) {
    const words = s.cells[0].split(/[·,/&]|\s?(?:과|와|and)\s/).map((w) => w.trim())
    // 첫 칸이 '달, 11하우스'처럼 자리까지 적었으면 그 자리도 본다.
    const inFirst = words.length > 1 && isHouse(words.at(-1) as string, lang) ? words.pop() : null
    const ids = words.map((w) => bodyLexicon(lang).idOf(w))
    const cells = [...(inFirst ? [inFirst] : []), ...s.cells.slice(1)]
    if (ids.every(Boolean) && ids.length)
      for (const c of cells) {
        const sign = signLexicon(lang).idOf(c)
        const house = onlyHouse(c, lang)
        const at = text.indexOf(c)
        if (sign) for (const id of ids) judgeSign(id, sign, at, at, at + c.length)
        if (house)
          for (const id of ids) judgeHouse(id, houseOf(house.slice(1)), at, at, at + c.length)
      }
  }

  const back = RETURN[lang].exec(text)
  const years = yearsIn(text, lang)
  if (back && years.length === 1) {
    const kind = RETURN_KIND[back[1]]
    const spans = who(back.index).flatMap((p) => [
      (p.sky?.milestones ?? []).filter((x) => x.kind.startsWith(kind)),
    ])
    const year = years[0].year
    const fits = (x: { exact: string; lastExact: string }) =>
      year >= Number(x.exact.slice(0, 4)) - 1 && year <= Number(x.lastExact.slice(0, 4)) + 1
    if (spans.length && spans.every((l) => l.length && !l.some(fits)))
      push(
        {
          kind: 'return_year',
          data: spans.map((l) => l.map((x) => x.exact.slice(0, 7)).join(', ')).join(' / '),
          at: Math.min(back.index, years[0].at),
          end: Math.max(back.index + back[0].length, years[0].at + (lang === 'ko' ? 5 : 4)),
        },
        `r${kind}${year}`
      )
  }
  return out
}
