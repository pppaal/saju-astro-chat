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
/** `school`, `mate`: what the birth month and the birth day stand for under 19. */
export type SignName = Sign | 'school' | 'mate'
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
  /** The animal of the day, when the clause is about one. */
  animal?: string
  ko: { end: string; and: string; but: string }
}
const clause = (en: string, before: string, [end, and, but]: readonly string[]): Clause => ({
  en,
  ko: { end: before + end, and: before + and, but: before + but },
})
/** '짝이에요' · '짝이고' · '짝이지만'. */
const isKo = (noun: string): readonly [string, string, string] => [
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

/** 'A, but B, and C.' */
export const butAnd = (a: Clause, second: Clause, c: Clause, L: AppLocale): string => {
  const b = after(a, second)
  return L === 'ko'
    ? `${a.ko.but}, ${b.ko.and}, ${c.ko.end}.`
    : `${cap(a.en)}, but ${b.en}, and ${c.en}.`
}

// ── The four signs ──────────────────────────────────────────────────

/**
 * `day` and `part`: 'your birth-month Rabbit (work)'. `row`, `from`: the rows of 'Your four signs'. A sign
 * never stands in a sentence without its part of life.
 */
const SIGN: Readonly<Record<SignName, { day: string; part: Pair; row: Pair; from: Pair }>> = {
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
    part: { en: 'love', ko: '사랑' },
    row: { en: 'Love', ko: '사랑' },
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
  mate: {
    day: 'birth-day',
    part: { en: 'close friends', ko: '친한 친구' },
    row: { en: 'Close friends', ko: '친한 친구' },
    from: { en: 'birth day', ko: '태어난 날' },
  },
}

/** Which row of the table: under 19 the birth month stands for school, the birth day for close friends. */
export const signKey = (sign: Sign, minor: boolean): SignName =>
  minor && sign === 'month' ? 'school' : minor && sign === 'day' ? 'mate' : sign

export const signRow = (key: SignName, branch: string, L: AppLocale): SignRow => ({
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

/** The words of a tie: two ties with the same words are the same reason for the reader. */
export const strength = (tie: LuckRelationKind): string => (TIE[tie] ?? AWKWARD).is

export interface TieFact {
  /** Animal of the day and of the birth pillar. */
  x: string
  y: string
  sign: SignName
  tie: LuckRelationKind
}

const many = (animal: string) => (animal === 'Ox' ? 'Oxen' : `${animal}s`)
/** On a weekend nobody wants to hear '(work)': the sign stands alone there. */
export type Quiet = (sign: SignName) => boolean

/** The second sign that is named in the same breath: of another animal than the first, and only one. */
export const secondSign = (f: TieFact, more: readonly TieFact[]): TieFact | undefined =>
  f.x === f.y || more.some((m) => m.y === f.y && m.sign !== f.sign)
    ? undefined
    : more.find((m) => m.y !== f.y && m.y !== m.x)

/**
 * 'the Rat is the opposite of your birth-year Horse (family)'. `more`: the other counted signs on the same
 * side, so two Horses in one birth chart are said in one breath. `quiet`: signs named without their part.
 */
export function tieClause(
  f: TieFact,
  more: readonly TieFact[] = [],
  quiet: Quiet = () => false
): Clause {
  const X = ANIMAL[f.x]
  const Y = ANIMAL[f.y]
  const about = { en: X.en, ko: X.ko }
  const t = TIE[f.tie] ?? AWKWARD
  const twin = more.filter((m) => m.y === f.y && m.sign !== f.sign)
  const signs = [f, ...twin].map((m) => SIGN[m.sign])
  const s = signs[0]
  const N = signs.length > 2 ? { en: 'three', ko: '세 마리' } : { en: 'two', ko: '두 마리' }
  const wa = (w: string) => josa(w, '과', '와').slice(w.length)
  const parts = [f, ...twin].flatMap((m) => (quiet(m.sign) ? [] : [SIGN[m.sign].part]))
  const pe = parts.length
    ? ` (${listEn(
        parts.map((x) => x.en),
        'and'
      )})`
    : ''
  const pk = parts.length ? `(${parts.map((x) => x.ko).join(', ')})` : ''
  if (f.x === f.y) {
    const mine = twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`
    return {
      ...clause(
        `the ${X.en} and ${mine}${pe} get in each other’s way`,
        `이날의 ${X.ko}와 `.replace(/와 $/, `${wa(X.ko)} `) +
          (twin.length ? `내 ${Y.ko} ${N.ko}${pk}` : `${s.from.ko}의 ${Y.ko}${pk}`) +
          (twin.length ? '는 ' : `${josa(Y.ko, '은', '는').slice(Y.ko.length)} `) +
          '같은 동물이라 서로 ',
        ['부딪쳐요', '부딪치고', '부딪치지만']
      ),
      thing: `the ${X.en}, which gets in the way of ${mine}${pe}`,
      animal: f.x,
    }
  }
  // A second sign of another animal: 'the opposite of your … Horse (family) and a bad match for your … Dog'.
  const side = secondSign(f, more)
  const t2 = side && (TIE[side.tie] ?? AWKWARD)
  const s2 = side && SIGN[side.sign]
  const mine = twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`
  // The same tie twice is said once: 'an awkward match for your … Monkey (work) and your … Tiger (family)'.
  const and =
    side && t2 && s2
      ? ` and ${t2.is === t.is ? '' : `${t2.is} `}your ${s2.day} ${ANIMAL[side.y].en}${quiet(side.sign) ? '' : ` (${s2.part.en})`}`
      : ''
  const other =
    side && s2
      ? `${s2.from.ko}의 ${ANIMAL[side.y].ko}${quiet(side.sign) ? '' : `(${s2.part.ko})`}`
      : ''
  const own = twin.length ? `내 ${Y.ko} ${N.ko}${pk}` : `${s.from.ko}의 ${Y.ko}${pk}`
  const same = !!t2 && t2.is === t.is
  const lead =
    side && same
      ? `${josa(X.ko, '은', '는')} ${own}, ${other}${wa(ANIMAL[side.y].ko)} `
      : `${josa(X.ko, '은', '는')} ${own}${wa(twin.length ? N.ko : Y.ko)} `
  const koAnd = side && !same ? `${t.ko[1]}, ${other}${wa(ANIMAL[side.y].ko)}도 ` : ''
  return {
    ...clause(`the ${X.en} is ${t.is} ${mine}${pe}${and}`, lead + koAnd, (t2 ?? t).ko),
    thing: `the ${X.en}, ${t.is} ${mine}${pe}${and}`,
    about,
    animal: f.x,
  }
}

/** 'it’s the day of the Rat, the opposite of your birth-year Horse': where nothing has named the day yet. */
const tieCause = (f: TieFact): string => {
  const { day } = SIGN[f.sign]
  const X = ANIMAL[f.x].en
  return f.x === f.y
    ? tieClause(f, [], () => true).en
    : `it’s the day of the ${X}, ${(TIE[f.tie] ?? AWKWARD).is} your ${day} ${ANIMAL[f.y].en}`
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
      { en: 'Love goes easier than usual', ko: '사랑하는 사람과 평소보다 잘 통해요' },
      { en: 'It’s a good day for the two of you', ko: '둘이서 보내기 좋아요' },
      { en: 'It’s easier to show how you feel', ko: '마음을 보여 주기 쉬워요' },
    ],
    leave: [
      { en: 'Love needs more patience', ko: '사랑하는 사람과 부딪치기 쉬워요' },
      { en: 'It’s easy to argue with the one you love', ko: '사랑하는 사람과 말다툼하기 쉬워요' },
      { en: 'It’s easy to hurt the one you love', ko: '사랑하는 사람을 서운하게 하기 쉬워요' },
    ],
  },
  mate: {
    do: [
      { en: 'You and your close friends get along well', ko: '친한 친구와 평소보다 잘 통해요' },
      { en: 'It’s a good day for a close friend', ko: '친한 친구와 보내기 좋아요' },
      { en: 'It’s easier to talk with a close friend', ko: '친한 친구와 얘기하기 쉬워요' },
    ],
    leave: [
      { en: 'Close friends need more patience', ko: '친한 친구와 부딪치기 쉬워요' },
      { en: 'It’s easy to argue with a close friend', ko: '친한 친구와 말다툼하기 쉬워요' },
      { en: 'It’s easy to hurt a close friend', ko: '친한 친구를 서운하게 하기 쉬워요' },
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
  const c = tieClause(f, [], () => true)
  return TIE_WHY[f.sign][side].map((w) =>
    L === 'ko'
      ? named
        ? `${w.ko}. ${c.ko.end}.`
        : `${w.ko}. ${c.ko.end.startsWith('이날의') ? '' : '이날의 '}${c.ko.end}.`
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
  animal: x,
})

const HELP_WHY: readonly Pair[] = [
  { en: 'It’s easier to get help', ko: '도움을 받기 쉬워요' },
  { en: 'People are more likely to help', ko: '남이 도와주기 쉬워요' },
  { en: 'It’s a good day to ask', ko: '부탁하기 좋아요' },
]
export function helperRow(x: string, named: boolean, L: AppLocale): string[] {
  const X = ANIMAL[x][L]
  return HELP_WHY.map((w) =>
    L === 'ko'
      ? `${w.ko}. ${named ? '' : '이날의 '}${helperClause(x).ko.end}.`
      : `${w.en}: ${named ? `the ${X} is` : `it’s the day of the ${X},`} one of your two helper animals.`
  )
}

/**
 * Two animals that get along, but the pair counts as an element the chart has no room for. Only where no
 * plainer reason is left.
 */
export function makesClause(f: TieFact, made: FiveElement, quiet: Quiet = () => false): Clause {
  const M = ELEMENT_WORD[made]
  const s = SIGN[f.sign]
  const Y = ANIMAL[f.y].ko
  return clause(
    `the ${ANIMAL[f.x].en} and your ${s.day} ${ANIMAL[f.y].en}${quiet(f.sign) ? '' : ` (${s.part.en})`} add up to more ${M.en} than you need`,
    `${josa(ANIMAL[f.x].ko, '과', '와')} ${s.from.ko}의 ${Y}${quiet(f.sign) ? '' : `(${s.part.ko})`}${josa(Y, '이', '가').slice(Y.length)} 만나면 이미 넉넉한 ${josa(M.ko, '이', '가')} 더 `,
    ['늘어요', '늘고', '늘지만']
  )
}

// ── Elements ────────────────────────────────────────────────────────

/** What the element sentences read in the birth chart. */
export interface Balance {
  /** Element of the birthday, null when the birth hour could change it. */
  own: FiveElement | null
  helps: readonly FiveElement[]
  avoid: readonly FiveElement[]
  /** The elements to avoid the chart really has: "you have enough Metal" is nonsense without Metal. */
  much: readonly FiveElement[]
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
        clause(`${E} is your second-best element`, `${eun} 나와 두 번째로 잘 `, FITS),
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

/**
 * Why the day's element is hard on this birthday. Never for an element that suits the reader. `hardest`: of
 * all five it weighs most against this birthday.
 */
export function hardClauses(
  e: FiveElement,
  topic: ThemeTopic | undefined,
  c: Balance,
  hardest = false
): Clause[] {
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
  const most = clause(
    `${E} is the hardest element for you`,
    `${josa(K, '은', '는')} 나에게 제일 `,
    ['힘든 오행이에요', '힘든 오행이고', '힘든 오행이지만']
  )
  if (own && out.length)
    out.push(
      hardest
        ? most
        : clause(
            `${E} is usually hard on ${ELEMENT_WORD[own].en}, your element`,
            `${josa(K, '은', '는')} 내 오행인 ${ELEMENT_WORD[own].ko}에게 보통 `,
            ['힘든 쪽이에요', '힘든 쪽이고', '힘든 쪽이지만']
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
      ...(hardest ? [most] : []),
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
export function pairClause(e: FiveElement, own: FiveElement, hard: boolean): Clause {
  const E = ELEMENT_WORD[e]
  const O = ELEMENT_WORD[own]
  return clause(
    hard
      ? `${E.en} is usually hard on you, but this kind of ${E.en} pairs up with your ${O.en}`
      : `this kind of ${E.en} pairs up with your ${O.en}`,
    `${hard ? `${josa(E.ko, '은', '는')} 보통 힘든 쪽인데, ` : ''}이날의 ${josa(E.ko, '은', '는')} 내 ${josa(O.ko, '과', '와')} `,
    isKo('짝')
  )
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
  // The same animal on both sides is named once: 'The Goat is …, but it’s …, and that counts for more.'
  return good && less.thing && (!less.animal || less.animal !== more.animal)
    ? `${cap(more.en)}. That counts for more than ${less.thing}.`
    : butWhole(less, more, L).replace(/\.$/, ', and that counts for more.')
}
/**
 * A day without a mark: one thing for it, one against it. `clear`: another day of the month has the same two
 * and a mark, so Korean says too that nothing is left over.
 */
export const evensOut = (plus: Clause, minus: Clause, L: AppLocale, clear = false): string =>
  L === 'ko'
    ? `${butWhole(plus, minus, L)}${clear ? ' 둘이 비슷해서 표시는 없어요.' : ''}`
    : `It evens out: ${plus.en}, but ${after(plus, minus).en}.`

/**
 * What counts beside the element and the animals of the day, when those two do not explain the mark: the
 * whole of the Western side, or the small Korean reasons taken together. `good`: it counts for the day.
 */
export const restClauses = (by: keyof typeof REST, good: boolean): Clause[] =>
  REST[by][good ? 'good' : 'hard'].map(([en, ko, ...end]) => clause(en, ko, end))
const REST = {
  west: {
    good: [
      ['by Western astrology it’s a good day', '서양 점성술로는 ', ...isKo('좋은 날')],
      ['it’s a good day in Western astrology', '서양 점성술에서는 ', ...isKo('좋은 날')],
      [
        'Western astrology counts it as a good day',
        '서양 점성술에서는 이날을 ',
        '좋게 봐요',
        '좋게 보고',
        '좋게 보지만',
      ],
    ],
    hard: [
      ['by Western astrology it’s a hard day', '서양 점성술로는 ', ...isKo('힘든 날')],
      ['it’s a hard day in Western astrology', '서양 점성술에서는 ', ...isKo('힘든 날')],
      [
        'Western astrology counts it as a hard day',
        '서양 점성술에서는 이날을 ',
        '힘들게 봐요',
        '힘들게 보고',
        '힘들게 보지만',
      ],
    ],
  },
  small: {
    good: [
      [
        'several smaller things count for the day',
        '작아도 좋은 이유가 여럿 ',
        '있어요',
        '있고',
        '있지만',
      ],
      ['the smaller reasons mostly count for the day', '작은 이유들은 대체로 ', ...isKo('좋은 쪽')],
      [
        'small things add up in its favor',
        '작아도 좋은 점이 여럿 ',
        '모였어요',
        '모였고',
        '모였지만',
      ],
    ],
    hard: [
      [
        'several smaller things count against it',
        '작아도 걸리는 이유가 여럿 ',
        '있어요',
        '있고',
        '있지만',
      ],
      [
        'the smaller reasons mostly count against it',
        '작은 이유들은 대체로 ',
        ...isKo('안 좋은 쪽'),
      ],
      [
        'small things add up against it',
        '자잘하게 걸리는 게 여럿 ',
        '모였어요',
        '모였고',
        '모였지만',
      ],
    ],
  },
  one: {
    good: [
      [
        'one smaller reason counts for the day',
        '작아도 좋은 이유가 하나 ',
        '있어요',
        '있고',
        '있지만',
      ],
    ],
    hard: [
      [
        'one smaller reason counts against it',
        '작아도 걸리는 이유가 하나 ',
        '있어요',
        '있고',
        '있지만',
      ],
    ],
  },
  both: {
    good: [
      [
        'Western astrology and several smaller things count for the day',
        '서양 점성술로는 좋고, 작아도 좋은 이유가 여럿 ',
        '있어요',
        '있고',
        '있지만',
      ],
    ],
    hard: [
      [
        'Western astrology and several smaller things count against it',
        '서양 점성술로는 힘들고, 작아도 걸리는 이유가 여럿 ',
        '있어요',
        '있고',
        '있지만',
      ],
    ],
  },
} as const satisfies Record<string, Record<'good' | 'hard', ReadonlyArray<readonly string[]>>>

/**
 * A day without a mark that has one reason only: it is not enough for a sun, or for a cloud. `little`: the
 * small reasons do not help it either.
 */
export const aloneWays = (good: boolean, little: boolean, L: AppLocale): string[] =>
  L === 'ko'
    ? [
        `그것만으로는 ${good ? '해' : '구름'} 표시가 붙지 않아요`,
        ...(little ? [`그 밖에 ${good ? '좋은' : '걸리는'} 이유는 거의 없어요`] : []),
      ]
    : [
        `that alone isn’t enough for a ${good ? 'sun' : 'cloud'}`,
        ...(little ? [`little else speaks ${good ? 'for' : 'against'} it`] : []),
      ]
/** Two reasons on one side, and still no mark. */
export const notEnough = (good: boolean, L: AppLocale): string =>
  L === 'ko'
    ? `그래도 ${good ? '해' : '구름'} 표시가 붙을 만큼은 아니에요.`
    : `Still not enough for a ${good ? 'sun' : 'cloud'}.`
export const butAlone = (a: Clause, alone: string, L: AppLocale): string =>
  L === 'ko' ? `${a.ko.but}, ${alone}.` : `${cap(a.en)}, but ${alone}.`

/** A day on which neither the element nor the animal says anything. */
export const quietWays = (L: AppLocale): readonly string[] =>
  L === 'ko'
    ? ['크게 좋은 것도, 크게 걸리는 것도 없어요.', '나에게는 보통인 날이에요.']
    : ['Nothing big speaks for or against it.', 'For you it’s a day like most others.']

/**
 * The end of the reason of the best day: is another day as good, or which one to take when it can't be this
 * one. `close`: the next day is three points behind at most.
 */
export const bestSentence = (next: string, close: boolean, L: AppLocale): string =>
  L === 'ko'
    ? close
      ? `${next}도 거의 그만큼 좋아요.`
      : `그날이 어려우면 ${josa(next, '이', '가')} 다음으로 좋아요.`
    : close
      ? `${next} is almost as good.`
      : `Can’t make it that day? Take ${next}.`

/** A mark without one big reason. */
export const smallSentence = (good: boolean, L: AppLocale): string =>
  L === 'ko'
    ? good
      ? '큰 이유 하나가 아니라, 작아도 좋은 이유가 여럿 모였어요.'
      : '큰 이유 하나가 아니라, 작아도 걸리는 이유가 여럿 모였어요.'
    : good
      ? 'No single big reason: several small good ones add up.'
      : 'No single big reason: several small ones add up against it.'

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
