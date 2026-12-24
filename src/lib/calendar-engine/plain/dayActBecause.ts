/**
 * The because sentences of the calendar: finished sentences for one computed fact, in English and Korean.
 *
 *  - A `Clause` is one fact ("the Rat is the opposite of your birth-year Horse (family)"). It ends a
 *    sentence, or stands before "and" or "but"; Korean needs another ending for each.
 *  - `whole`, `plusMinus` and the rest put one or two clauses together for the "Why:" of a day.
 *  - `tieRow`, `helperRow` and `themeRow` are the reasons under a line. They start with what it means for the
 *    reader ("Family needs more patience") and give the cause after it.
 *
 * Rules for a sentence:
 *  - one cause, one effect. A sentence that needs a third step to be understood is left out;
 *  - an element says one thing about a day: it suits the reader, it is hard on them, or it is of the kind
 *    that pairs up with their own. Never two of them on the same day;
 *  - no "today", no picture language, nothing about how much of an element somebody "has too little of":
 *    that is not the rule by which the helping elements are found.
 *
 * Pure: no clock, no locale switch. Nothing is decided here.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { themeWhy, type ThemeTopic } from './dayActWords'
import { ANIMAL, ELEMENT_WORD, josa } from './dayCrossWords'
import type { SignRow } from './plainTypes'

export type Side = 'do' | 'leave'
export type Sign = 'year' | 'month' | 'day' | 'time'
export type SignName = Sign | 'school'
type Pair = { en: string; ko: string }

// ── Small words ─────────────────────────────────────────────────────

/** 'an Ox', 'a Rabbit'. */
export const an = (w: string) => `${/^[AEIOU]/.test(w) ? 'an' : 'a'} ${w}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** 'Wood or Fire' · 'Wood, Fire or Water'. */
export const listEn = (xs: readonly string[], join: 'and' | 'or') =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${join} ${xs[xs.length - 1]}`
/** '나무나 불' · '흙과 쇠'. */
export const listKo = (xs: readonly string[], join: 'and' | 'or') =>
  xs.reduce(
    (s, w) => (s ? `${join === 'or' ? josa(s, '이나', '나') : josa(s, '과', '와')} ${w}` : w),
    ''
  )

/** One fact. `en` starts small (names keep their capital) and has no full stop. */
export interface Clause {
  en: string
  /** The same as a thing that can be outweighed: 'the Rat, the opposite of your birth-year Horse (family)'. */
  thing?: string
  /** What the clause is about, when it is an animal: named once in a sentence, then 'it’s'. */
  about?: { en: string; ko: string }
  ko: { end: string; and: string; but: string }
}
const clause = (en: string, before: string, [end, and, but]: readonly string[]): Clause => ({
  en,
  ko: { end: before + end, and: before + and, but: before + but },
})
/** '짝이에요' · '짝이고' · '짝이지만'. */
const isKo = (noun: string) => [
  josa(noun, '이에요', '예요'),
  josa(noun, '이고', '고'),
  josa(noun, '이지만', '지만'),
]

/** The second clause of a sentence: the same animal is not named twice. */
function after(a: Clause, b: Clause): Clause {
  if (!a.about || a.about.en !== b.about?.en) return b
  const en = `the ${a.about.en} `
  const ko = `${josa(a.about.ko, '은', '는')} `
  const cut = (s: string) => (s.startsWith(ko) ? s.slice(ko.length) : s)
  return {
    ...b,
    en: b.en.startsWith(en) ? `it ${b.en.slice(en.length)}`.replace(/^it is /, 'it’s ') : b.en,
    ko: { end: cut(b.ko.end), and: cut(b.ko.and), but: cut(b.ko.but) },
  }
}

export const whole = (a: Clause, L: AppLocale): string =>
  L === 'ko' ? `${a.ko.end}.` : `${cap(a.en)}.`
export const both = (a: Clause, second: Clause, L: AppLocale): string => {
  const b = after(a, second)
  return L === 'ko' ? `${a.ko.and}, ${b.ko.end}.` : `${cap(a.en)}, and ${b.en}.`
}
export const butWhole = (a: Clause, second: Clause, L: AppLocale): string => {
  const b = after(a, second)
  return L === 'ko' ? `${a.ko.but}, ${b.ko.end}.` : `${cap(a.en)}, but ${b.en}.`
}

// ── The four signs ──────────────────────────────────────────────────

/**
 * `day` and `part`: 'your birth-month Rabbit (work)'. `row`, `from`: the rows of 'Your four signs'. A sign
 * never stands in a sentence without its part of life.
 */
const SIGN: Readonly<Record<Sign | 'school', { day: string; part: Pair; row: Pair; from: Pair }>> =
  {
    year: {
      day: 'birth-year',
      part: { en: 'family', ko: '가족' },
      row: { en: 'Family', ko: '가족' },
      from: { en: 'birth year', ko: '태어난 해' },
    },
    month: {
      day: 'birth-month',
      part: { en: 'work', ko: '일' },
      row: { en: 'Work', ko: '일' },
      from: { en: 'birth month', ko: '태어난 달' },
    },
    day: {
      day: 'birth-day',
      part: { en: 'close people', ko: '가까운 사람' },
      row: { en: 'Close people', ko: '가까운 사람' },
      from: { en: 'birth day', ko: '태어난 날' },
    },
    time: {
      day: 'birth-hour',
      part: { en: 'your projects', ko: '내 프로젝트' },
      row: { en: 'Projects', ko: '내 프로젝트' },
      from: { en: 'birth hour', ko: '태어난 시' },
    },
    school: {
      day: 'birth-month',
      part: { en: 'school', ko: '학교' },
      row: { en: 'School', ko: '학교' },
      from: { en: 'birth month', ko: '태어난 달' },
    },
  }

/** Which row of the table: under 19 the birth month stands for school. */
export const signKey = (sign: Sign, minor: boolean): Sign | 'school' =>
  minor && sign === 'month' ? 'school' : sign

export const signRow = (key: Sign | 'school', branch: string, L: AppLocale): SignRow => ({
  part: SIGN[key].row[L],
  animal: ANIMAL[branch][L],
  from: SIGN[key].from[L],
  art: ANIMAL[branch].en.toLowerCase(),
})

// ── Animals ─────────────────────────────────────────────────────────

export const LIFT_TIES: readonly LuckRelationKind[] = ['지지육합', '반합', '지지삼합']
export const PULL_TIES: readonly LuckRelationKind[] = [
  '지지충',
  '원진',
  '지지형',
  '지지해',
  '지지파',
]

/** `is`: 'the Monkey is … your birth-month Rabbit'. `ko`: '원숭이는 태어난 달의 토끼와 …'. */
interface TieWords {
  is: string
  ko: readonly string[]
}
const TEAM: TieWords = { is: 'a good match for', ko: ['잘 맞아요', '잘 맞고', '잘 맞지만'] }
const AWKWARD: TieWords = {
  is: 'an awkward match for',
  ko: ['잘 안 맞아요', '잘 안 맞고', '잘 안 맞지만'],
}
const TIE: Partial<Record<LuckRelationKind, TieWords>> = {
  // The couple report calls these pairs by the same name.
  지지육합: { is: 'an old partner of', ko: isKo('오래된 짝') },
  반합: TEAM,
  지지삼합: TEAM,
  지지충: { is: 'the opposite of', ko: ['정반대예요', '정반대이고', '정반대지만'] },
  원진: { is: 'a bad match for', ko: ['사이가 나빠요', '사이가 나쁘고', '사이가 나쁘지만'] },
}

export interface TieFact {
  /** Animal of the day and of the birth pillar. */
  x: string
  y: string
  sign: SignName
  tie: LuckRelationKind
}

const many = (animal: string) => (animal === 'Ox' ? 'Oxen' : `${animal}s`)

/**
 * 'the Rat is the opposite of your birth-year Horse (family)'. `more`: the other counted signs on the same
 * side, so two Horses in one birth chart are said in one breath. `part`: with the part of life behind it.
 */
export function tieClause(f: TieFact, more: readonly TieFact[] = [], part = true): Clause {
  const X = ANIMAL[f.x]
  const Y = ANIMAL[f.y]
  const about = { en: X.en, ko: X.ko }
  const t = TIE[f.tie] ?? AWKWARD
  const twin = more.filter((m) => m.y === f.y && m.sign !== f.sign)
  const signs = [f, ...twin].map((m) => SIGN[m.sign])
  const s = signs[0]
  const N = signs.length > 2 ? { en: 'three', ko: '세 마리' } : { en: 'two', ko: '두 마리' }
  const wa = (w: string) => josa(w, '과', '와').slice(w.length)
  const pe = part
    ? ` (${listEn(
        signs.map((x) => x.part.en),
        'and'
      )})`
    : ''
  const pk = part ? `(${signs.map((x) => x.part.ko).join(', ')})` : ''
  if (f.x === f.y)
    return {
      ...clause(
        `the ${X.en} clashes with other ${many(X.en)}, like your ${twin.length ? N.en : `${s.day} one`}${pe}`,
        `${josa(X.ko, '은', '는')} 같은 동물인 ${
          twin.length ? `내 ${Y.ko} ${N.ko}${pk}와` : `${s.from.ko}의 ${Y.ko}${pk}${wa(Y.ko)}`
        } `,
        ['부딪쳐요', '부딪치고', '부딪치지만']
      ),
      thing: `the ${X.en}, which clashes with ${twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`}${pe}`,
      about,
    }
  // A second sign of another animal: 'the opposite of your … Horse (family) and a bad match for your … Dog'.
  const side = twin.length ? undefined : more.find((m) => m.y !== f.y && m.y !== m.x)
  const t2 = side && (TIE[side.tie] ?? AWKWARD)
  const s2 = side && SIGN[side.sign]
  const mine = twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`
  // The same tie twice is said once: 'an awkward match for your … Monkey (work) and your … Tiger (family)'.
  const and =
    side && t2 && s2
      ? ` and ${t2.is === t.is ? '' : `${t2.is} `}your ${s2.day} ${ANIMAL[side.y].en} (${s2.part.en})`
      : ''
  const lead = `${josa(X.ko, '은', '는')} ${
    twin.length ? `내 ${Y.ko} ${N.ko}${pk}${wa(N.ko)}` : `${s.from.ko}의 ${Y.ko}${pk}${wa(Y.ko)}`
  } `
  const koAnd =
    side && t2 && s2
      ? `${t.ko[1]}, ${s2.from.ko}의 ${ANIMAL[side.y].ko}(${s2.part.ko})${wa(ANIMAL[side.y].ko)}도 `
      : ''
  return {
    ...clause(`the ${X.en} is ${t.is} ${mine}${pe}${and}`, lead + koAnd, (t2 ?? t).ko),
    thing: `the ${X.en}, ${t.is} ${mine}${pe}${and}`,
    about,
  }
}

/** 'it’s a Rat day, the opposite of your birth-year Horse': where nothing has named the day yet. */
const tieCause = (f: TieFact): string => {
  const { day } = SIGN[f.sign]
  const X = ANIMAL[f.x].en
  return f.x === f.y
    ? `it’s ${an(X)} day, which clashes with your ${day} ${X}`
    : `it’s ${an(X)} day, ${(TIE[f.tie] ?? AWKWARD).is} your ${day} ${ANIMAL[f.y].en}`
}

/** What a good or a bad match means for the part of life the birth animal stands for. */
const TIE_WHY: Readonly<Record<SignName, Readonly<Record<Side, readonly Pair[]>>>> = {
  year: {
    do: [
      { en: 'Family goes easier than usual', ko: '가족과 평소보다 잘 통해요' },
      { en: 'It’s a good day to be with family', ko: '가족과 보내기 좋아요' },
      { en: 'It’s easier to talk with family', ko: '가족과 얘기하기 쉬워요' },
    ],
    leave: [
      { en: 'Family needs more patience', ko: '가족과 부딪치기 쉬워요' },
      { en: 'It’s easy to argue with family', ko: '가족과 말다툼하기 쉬워요' },
      { en: 'It’s easy to get annoyed with family', ko: '가족 말에 욱하기 쉬워요' },
    ],
  },
  month: {
    do: [
      { en: 'Work goes easier than usual', ko: '일이 평소보다 잘 풀려요' },
      { en: 'It’s easier to work with others', ko: '남과 같이 일하기 쉬워요' },
      { en: 'It’s a good day to be seen at work', ko: '일터에서 나서기 좋아요' },
    ],
    leave: [
      { en: 'Work needs more patience', ko: '일이 더디기 쉬워요' },
      { en: 'It’s easy to argue at work', ko: '일터에서 부딪치기 쉬워요' },
      { en: 'It’s easy to get annoyed at work', ko: '일터에서 욱하기 쉬워요' },
    ],
  },
  day: {
    do: [
      { en: 'It’s easier to be close to someone', ko: '가까운 사람과 더 가까워지기 쉬워요' },
      { en: 'You and close people get along well', ko: '가까운 사람과 평소보다 잘 통해요' },
      { en: 'It’s a good day for close people', ko: '가까운 사람과 함께하기 좋아요' },
    ],
    leave: [
      { en: 'Close people need more patience', ko: '가까운 사람과 부딪치기 쉬워요' },
      { en: 'It’s easy to argue with close people', ko: '가까운 사람과 말다툼하기 쉬워요' },
      { en: 'It’s easy to take things personally', ko: '가까운 사람 말에 서운해지기 쉬워요' },
    ],
  },
  time: {
    do: [
      { en: 'Your own projects go easier', ko: '내 프로젝트가 평소보다 잘 풀려요' },
      { en: 'It’s a good day to make something', ko: '뭔가 만들기 좋아요' },
      { en: 'Your own ideas come easier', ko: '내 아이디어가 잘 떠올라요' },
    ],
    leave: [
      { en: 'Your projects need more patience', ko: '내 프로젝트가 더디기 쉬워요' },
      { en: 'It’s easy to get stuck on a project', ko: '내 프로젝트가 막히기 쉬워요' },
      { en: 'It’s easy to doubt your own project', ko: '내 프로젝트에 자신이 없어지기 쉬워요' },
    ],
  },
  school: {
    do: [
      { en: 'School goes easier than usual', ko: '학교 일이 평소보다 잘 풀려요' },
      { en: 'It’s a good day to be seen at school', ko: '학교에서 나서기 좋아요' },
      { en: 'It’s easier to work with classmates', ko: '친구들과 같이 하기 쉬워요' },
    ],
    leave: [
      { en: 'School needs more patience', ko: '학교 일이 더디기 쉬워요' },
      { en: 'It’s easy to argue at school', ko: '학교에서 부딪치기 쉬워요' },
      { en: 'It’s easy to get annoyed at school', ko: '학교에서 욱하기 쉬워요' },
    ],
  },
}

/**
 * 'Family needs more patience: it’s a Rat day, the opposite of your birth-year Horse.' `named`: the "Why:"
 * above the row has named the day already.
 */
export function tieRow(f: TieFact, side: Side, named: boolean, L: AppLocale): string[] {
  const c = tieClause(f, [], false)
  return TIE_WHY[f.sign][side].map((w) =>
    L === 'ko'
      ? named
        ? `${w.ko}. ${c.ko.end}.`
        : `${w.ko}. 이날의 ${c.ko.end}.`
      : `${w.en}: ${named ? c.en : tieCause(f)}.`
  )
}

export const helperClause = (x: string): Clause => ({
  ...clause(
    `the ${ANIMAL[x].en} is one of your two helper animals`,
    `${josa(ANIMAL[x].ko, '은', '는')} 나를 돕는 동물 둘 중 `,
    isKo('하나')
  ),
  about: { en: ANIMAL[x].en, ko: ANIMAL[x].ko },
})

const HELP_WHY: readonly Pair[] = [
  { en: 'It’s easier to get help', ko: '도움을 받기 쉬워요' },
  { en: 'It’s easier to get a yes', ko: '부탁이 잘 통하기 쉬워요' },
  { en: 'It’s a good day to ask', ko: '부탁하기 좋아요' },
]
export function helperRow(x: string, named: boolean, L: AppLocale): string[] {
  const X = ANIMAL[x][L]
  return HELP_WHY.map((w) =>
    L === 'ko'
      ? `${w.ko}. ${named ? '' : '이날의 '}${helperClause(x).ko.end}.`
      : `${w.en}: ${named ? `the ${X} is` : `it’s ${an(X)} day,`} one of your two helper animals.`
  )
}

/**
 * Two animals that get along, but the pair counts as an element the chart has no room for. Only where no
 * plainer reason is left.
 */
export function makesClause(f: TieFact, made: FiveElement): Clause {
  const M = ELEMENT_WORD[made]
  const s = SIGN[f.sign]
  const Y = ANIMAL[f.y].ko
  return clause(
    `the ${ANIMAL[f.x].en} and your ${s.day} ${ANIMAL[f.y].en} (${s.part.en}) are partners, but together they stand for ${M.en}, and you have enough of that`,
    `${josa(ANIMAL[f.x].ko, '과', '와')} ${s.from.ko}의 ${Y}(${s.part.ko})${josa(Y, '은', '는').slice(Y.length)} 짝인데, 둘이 만나면 ${josa(M.ko, '을', '를')} 뜻해요. ${josa(M.ko, '은', '는')} 나에게 이미 `,
    ['넉넉해요', '넉넉하고', '넉넉하지만']
  )
}

// ── Elements ────────────────────────────────────────────────────────

/** What the element sentences read in the birth chart. */
export interface Balance {
  /** Element of the birthday, null when the birth hour could change it. */
  own: FiveElement | null
  helps: readonly FiveElement[]
  avoid: readonly FiveElement[]
  /** Parts of the chart: two for each pillar. */
  total: number
  /** The elements to avoid the chart really has: "you have enough Metal" is nonsense without Metal. */
  much: readonly FiveElement[]
  count: (e: FiveElement) => number
  /** false: the helping elements depend on the unknown birth hour. */
  stable: boolean
}

export const suits = (e: FiveElement, c: Balance): boolean => c.stable && c.helps.includes(e)

/** One of the elements the line under the birthday names. */
export function goodClauses(e: FiveElement, c: Balance): Clause[] {
  const { en: E, ko: K } = ELEMENT_WORD[e]
  const eun = josa(K, '은', '는')
  const FITS = ['맞아요', '맞고', '맞지만']
  return c.helps[0] === e
    ? [
        clause(`${E} suits you best of all`, `${eun} 나와 가장 잘 `, FITS),
        clause(`${E} is the element you need most`, `나에게 가장 필요한 건 `, isKo(K)),
        clause(`no element is better for you than ${E}`, `나에게 ${K}보다 좋은 `, [
          '건 없어요',
          '건 없고',
          '건 없지만',
        ]),
      ]
    : [
        clause(`${E} suits you well`, `${eun} 나와 잘 `, FITS),
        clause(
          `${E} is one of your two best elements`,
          `${eun} 나와 가장 잘 맞는 둘 중 `,
          isKo('하나')
        ),
        clause(`${E} is good for you`, `${eun} 나에게 `, ['좋아요', '좋고', '좋지만']),
      ]
}

const HARD = {
  /** The day's element holds the reader's own one down. */
  duty: {
    금: ['Metal cuts', '쇠는', '베어요', '베고', '베지만'],
    목: ['Wood breaks up', '나무는', '파고들어요', '파고들고', '파고들지만'],
    토: ['Earth dams up', '흙은', '막아요', '막고', '막지만'],
    수: ['Water puts out', '물은', '꺼요', '끄고', '끄지만'],
    화: ['Fire melts', '불은', '녹여요', '녹이고', '녹이지만'],
  },
  /** The reader's own element has to work on the day's one. By the own element. */
  things: {
    금: ['cutting Wood', '나무를 베는'],
    목: ['breaking up Earth', '흙을 파고드는'],
    토: ['damming up Water', '물을 막는'],
    수: ['putting out Fire', '불을 끄는'],
    화: ['melting Metal', '쇠를 녹이는'],
  },
  /** The day's element takes something from the reader's own one. By the own element. */
  talk: {
    목: ['Fire burns', '불은', '을', '태워요', '태우고', '태우지만'],
    화: ['Earth smothers', '흙은', '을', '덮어요', '덮고', '덮지만'],
    토: ['Metal is dug out of', '쇠는', '에서', '캐내요', '캐내고', '캐내지만'],
    금: ['Water rusts', '물은', '를', '녹슬게 해요', '녹슬게 하고', '녹슬게 하지만'],
    수: ['Wood drinks up', '나무는', '을', '빨아들여요', '빨아들이고', '빨아들이지만'],
  },
} as const satisfies Record<string, Readonly<Record<FiveElement, readonly string[]>>>

/** How many of the same element make "plenty": more than its fair share of eight. */
const PLENTY = 3
const COUNT_KO = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']

/** Why the day's element is hard on this birthday. Never for an element that suits the reader. */
export function hardClauses(e: FiveElement, topic: ThemeTopic | undefined, c: Balance): Clause[] {
  const { en: E, ko: K } = ELEMENT_WORD[e]
  const out: Clause[] = []
  const own = c.own
  if (own && topic === 'duty') {
    const [en, x, ...end] = HARD.duty[e]
    const O = ELEMENT_WORD[own]
    out.push(
      clause(`${en} ${O.en}, your element`, `${x} 내 오행인 ${josa(O.ko, '을', '를')} `, end)
    )
  }
  if (own && topic === 'things') {
    const [en, x] = HARD.things[own]
    const O = ELEMENT_WORD[own]
    out.push(
      clause(`${en} is hard work for ${O.en}, your element`, `${x} 일은 내 오행인 ${O.ko}에게도 `, [
        '힘들어요',
        '힘들고',
        '힘들지만',
      ])
    )
  }
  if (own && topic === 'talk') {
    const [en, x, p, ...end] = HARD.talk[own]
    const O = ELEMENT_WORD[own]
    const obj = p === '에서' ? `${O.ko}에서` : josa(O.ko, '을', '를')
    out.push(clause(`${en} ${O.en}, your element`, `${x} 내 오행인 ${obj} `, end))
  }
  if (own && out.length)
    out.push(
      clause(
        `${E} is usually hard on ${ELEMENT_WORD[own].en}, your element`,
        `${josa(K, '은', '는')} 내 오행인 ${ELEMENT_WORD[own].ko}에게 보통 `,
        ['힘든 쪽이에요', '힘든 쪽이고', '힘든 쪽이지만']
      )
    )
  if (c.stable && c.much.includes(e) && c.count(e) >= PLENTY)
    out.push(
      clause(
        `${c.count(e)} of the ${c.total} parts of your birth chart are ${E} already`,
        `내 사주 ${COUNT_KO[c.total]} 글자 가운데 ${COUNT_KO[c.count(e)]} 글자가 벌써 `,
        isKo(K)
      )
    )
  if (out.length) return out
  if (own === e && c.stable && c.avoid.includes(e))
    return [
      clause(
        `you’re ${E} yourself and don’t need more of it`,
        `나도 ${josa(K, '이라서', '라서')} ${josa(K, '은', '는')} 더 `,
        ['필요 없어요', '필요 없고', '필요 없지만']
      ),
    ]
  if (c.stable && c.avoid.includes(e))
    return [
      clause(
        `${E} is one of the elements you need least`,
        `${josa(K, '은', '는')} 나에게 가장 덜 필요한 `,
        isKo('쪽')
      ),
    ]
  if (c.stable)
    return [
      clause(`${E} isn’t one of your best elements`, `${josa(K, '은', '는')} 나와 잘 맞는 `, [
        '쪽이 아니에요',
        '쪽이 아니고',
        '쪽이 아니지만',
      ]),
    ]
  return []
}

/**
 * Every element comes in two kinds, and one of them makes a pair with the reader's own one (천간합): the
 * same element is hard work one day and good the next. `hard`: the element is not one that suits them.
 */
export function pairSentence(
  e: FiveElement,
  own: FiveElement,
  hard: boolean,
  L: AppLocale
): string {
  const E = ELEMENT_WORD[e][L]
  const O = ELEMENT_WORD[own][L]
  if (L === 'ko')
    return `${hard ? `${josa(E, '은', '는')} 보통 나에게 힘들어요. 그런데 ` : ''}${E}에는 두 가지가 있고, 이날의 ${josa(E, '은', '는')} 내 ${josa(O, '과', '와')} 짝이에요.`
  return hard
    ? `${E} is usually hard on you, but there are two kinds, and this one pairs up with your ${O}.`
    : `There are two kinds of ${E}, and this one pairs up with your ${O}.`
}

// ── What an element day means ───────────────────────────────────────

/**
 * 'Words come easier than usual: it’s a Water day, and you’re Metal.' `key`: THEME_WHY of the line above.
 * `named`: the "Why:" above the row has named the day already.
 */
export function themeRow(
  topic: ThemeTopic,
  side: Side,
  key: string,
  e: FiveElement,
  own: FiveElement,
  named: boolean,
  L: AppLocale
): string[] {
  const [en, ko] = themeWhy(topic, side, key)
  const E = ELEMENT_WORD[e][L]
  const O = ELEMENT_WORD[own][L]
  const same = e === own
  if (L === 'ko') {
    if (!named)
      return [
        same
          ? `${ko}. 내가 태어난 날도 이날도 ${O}의 날이라서요.`
          : `${ko}. 나는 ${O}의 날에 태어났고, 이날은 ${E}의 날이라서요.`,
      ]
    return [
      same
        ? `${ko}. ${O}의 날에 태어난 사람이 ${E}의 날을 만나면 그래요.`
        : `${ko}. ${O}의 날에 태어난 사람에게 ${E}의 날은 그래요.`,
      `${ko}. 나에게 ${E}의 날은 그런 날이에요.`,
    ]
  }
  if (!named)
    return [
      same
        ? `${en}: it’s ${an(E)} day, and you’re ${E} too.`
        : `${en}: it’s ${an(E)} day, and you’re ${O}.`,
    ]
  return [
    same
      ? `${en} when the day and you are both ${E}.`
      : `${en} when the day is ${E} and you’re ${O}.`,
    `${en} on ${an(E)} day.`,
  ]
}

// ── The "Why:" of a day ─────────────────────────────────────────────

/** One reason outweighs another: only when the counted sizes say so. `good`: the day has the sun. */
export function weighs(more: Clause, less: Clause, good: boolean, L: AppLocale): string {
  if (L === 'ko') return `${butWhole(less, more, L)} 이날은 뒤의 이유가 더 커요.`
  return good && less.thing
    ? `${cap(more.en)}. That counts for more than ${less.thing}.`
    : butWhole(less, more, L).replace(/\.$/, ', and that counts for more.')
}
/** A day without a mark: one thing for it, one against it. */
export const evensOut = (plus: Clause, minus: Clause, L: AppLocale): string =>
  L === 'ko' ? butWhole(plus, minus, L) : `It evens out: ${plus.en}, but ${after(plus, minus).en}.`
/** A day without a mark that has one reason only. */
export function notEnough(a: Clause, side: Side, L: AppLocale): string[] {
  const end =
    L === 'ko'
      ? side === 'do'
        ? ['그 밖에는 좋은 이유가 적어요.', '그것만으로는 해 표시가 붙지 않아요.']
        : ['그 밖에는 걸리는 게 적어요.', '그것만으로는 구름 표시가 붙지 않아요.']
      : side === 'do'
        ? ['not much else speaks for the day.', 'that alone doesn’t earn a sun.']
        : ['not much else speaks against the day.', 'that alone doesn’t bring a cloud.']
  return end.map((x) => (L === 'ko' ? `${a.ko.but}, ${x}` : `${cap(a.en)}, but ${x}`))
}

/** What puts the best day before the next one, from the counted sizes. */
export type BestBy =
  | { by: 'only' }
  | { by: 'far' }
  | { by: 'little' | 'less' | 'more' | 'next'; next: string }
export function bestSentence(w: BestBy, month: string, L: AppLocale): string {
  const ko = L === 'ko'
  if (w.by === 'only')
    return ko ? `${month}에 둘 다인 날은 이날뿐이에요.` : `No other day in ${month} has both.`
  if (w.by === 'far')
    return ko ? `${month}의 다른 날은 이만큼 좋지 않아요.` : `No other day in ${month} comes close.`
  if (w.by === 'little')
    return ko ? `${w.next}도 거의 그만큼 좋아요.` : `${w.next} is almost as good.`
  if (w.by === 'less')
    return ko
      ? `다음으로 좋은 ${w.next}에는 걸리는 게 더 많아요.`
      : `${w.next} comes second, but more speaks against it.`
  if (w.by === 'more')
    return ko
      ? `다음으로 좋은 날은 ${w.next}인데, 좋은 이유는 이날이 더 많아요.`
      : `${w.next} comes second, but more speaks for this one.`
  return ko ? `다음으로 좋은 날은 ${josa(w.next, '이에요', '예요')}.` : `${w.next} comes second.`
}

/** Several small reasons and no big one. `after`: an element that says the opposite of the mark. */
export function smallSentence(side: Side, after: Clause | null, L: AppLocale): string {
  if (L === 'ko') {
    const many =
      side === 'do' ? '작은 좋은 이유 여러 개가 모였어요.' : '걸리는 작은 이유 여러 개가 모였어요.'
    return after ? `${after.ko.but}, ${many}` : `큰 이유 하나가 아니라, ${many}`
  }
  if (after)
    return `${cap(after.en)}, but several small things speak ${side === 'do' ? 'for' : 'against'} the day.`
  return side === 'do'
    ? 'No single big reason: several small good ones add up.'
    : 'No single big reason: several small ones add up against it.'
}

/** Birth time unknown and the birth day itself could be another one: what is sure ends here. */
export const unsureWays = (L: AppLocale): readonly string[] =>
  L === 'ko'
    ? [
        '나에게 어떤 날인지는 태어난 시각에 달려 있어요.',
        '태어난 시각을 넣으면 이유까지 볼 수 있어요.',
        '이유는 태어난 시각을 알아야 정확해요.',
      ]
    : [
        'What it does for you depends on your birth time.',
        'Add your birth time to see why.',
        'We need your birth time to say why.',
      ]

/** Letters that fit under the line of the Today card without a third row on a phone. */
const TWO_LINES = 90
/** The ways that fit there, or the shortest one. */
export const fitting = (ways: readonly string[]): string[] => {
  const ok = ways.filter((s) => s.length <= TWO_LINES)
  return ok.length ? ok : [...ways].sort((a, b) => a.length - b.length).slice(0, 1)
}
