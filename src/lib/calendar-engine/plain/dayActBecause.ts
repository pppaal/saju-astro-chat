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
 *  - an element says one thing about a day, on one scale: best for you, good for you, hard for you. Or it
 *    is of the kind that pairs up with their own. Never two of them on the same day;
 *  - a reason is named or left out: never "small things add up", never a verdict of a whole system;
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
import { BODY } from './dayEvidenceWords'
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
const listEn = (xs: readonly string[], join: 'and' | 'or') =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${join} ${xs[xs.length - 1]}`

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

/** 'A, and B, but C.' */
export const andBut = (a: Clause, second: Clause, third: Clause, L: AppLocale): string => {
  const b = after(a, second)
  const c = after(second, third)
  return L === 'ko'
    ? `${a.ko.and}, ${b.ko.but}, ${c.ko.end}.`
    : `${cap(a.en)}, and ${b.en}, but ${c.en}.`
}
/** 'A, but B, and C.' */
export const butAnd = (a: Clause, second: Clause, c: Clause, L: AppLocale): string => {
  const b = after(a, second)
  return L === 'ko'
    ? `${a.ko.but}, ${b.ko.and}, ${after(second, c).ko.end}.`
    : `${cap(a.en)}, but ${b.en}, and ${after(second, c).en}.`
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
  is: 'not a good match for',
  ko: ['잘 안 맞아요', '잘 안 맞고', '잘 안 맞지만'],
}
const TIE: Partial<Record<LuckRelationKind, TieWords>> = {
  지지육합: { is: 'a close match for', ko: isKo('딱 맞는 짝') },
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

/** The second sign that is named in the same breath: of another animal than the first, and only one. */
export const secondSign = (f: TieFact, more: readonly TieFact[]): TieFact | undefined =>
  f.x === f.y || more.some((m) => m.y === f.y && m.sign !== f.sign)
    ? undefined
    : more.find((m) => m.y !== f.y && m.y !== m.x)

/**
 * 'the Rat is the opposite of your birth-year Horse (family)'. `more`: the other counted signs on the same
 * side, so two Horses in one birth chart are said in one breath. Every sign carries its part of life, on a
 * day off too: 'your birth-month Dog' alone told nobody anything. `bare`: without it, where the sentence
 * before it is about that part already ('Family needs more patience: …').
 */
export function tieClause(f: TieFact, more: readonly TieFact[] = [], bare = false): Clause {
  const X = ANIMAL[f.x]
  const Y = ANIMAL[f.y]
  const about = { en: X.en, ko: X.ko }
  const t = TIE[f.tie] ?? AWKWARD
  const twin = more.filter((m) => m.y === f.y && m.sign !== f.sign)
  const signs = [f, ...twin].map((m) => SIGN[m.sign])
  const s = signs[0]
  const N = signs.length > 2 ? { en: 'three', ko: '세 마리' } : { en: 'two', ko: '두 마리' }
  const wa = (w: string) => josa(w, '과', '와').slice(w.length)
  const parts = signs.map((x) => x.part)
  const pe = bare
    ? ''
    : ` (${listEn(
        parts.map((x) => x.en),
        'and'
      )})`
  const pk = bare ? '' : `(${parts.map((x) => x.ko).join(', ')})`
  if (f.x === f.y) {
    // Only the Dragon, the Horse, the Rooster and the Pig clash with their own kind (자형): that is said.
    const mine = twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`
    return {
      ...clause(
        `the ${X.en} clashes with ${mine}${pe}, as ${twin.length ? '' : 'two '}${many(X.en)} do`,
        `${josa(X.ko, '은', '는')} ${X.ko}끼리 부딪쳐서 ` +
          (twin.length ? `내 ${Y.ko} ${N.ko}${pk}와 ` : `${s.from.ko}의 ${Y.ko}${pk}${wa(Y.ko)} `),
        ['사이가 나빠요', '사이가 나쁘고', '사이가 나쁘지만']
      ),
      about,
      animal: f.x,
    }
  }
  // A second sign of another animal: 'the opposite of your … Horse (family) and a bad match for your … Dog'.
  const side = secondSign(f, more)
  const t2 = side && (TIE[side.tie] ?? AWKWARD)
  const s2 = side && SIGN[side.sign]
  const mine = twin.length ? `your ${N.en} ${many(Y.en)}` : `your ${s.day} ${Y.en}`
  // The same tie twice is said once: 'not a good match for your … Monkey (work) and your … Tiger (family)'.
  const and =
    side && t2 && s2
      ? ` and ${t2.is === t.is ? '' : `${t2.is} `}your ${s2.day} ${ANIMAL[side.y].en} (${s2.part.en})`
      : ''
  const other = side && s2 ? `${s2.from.ko}의 ${ANIMAL[side.y].ko}(${s2.part.ko})` : ''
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
    ? tieClause(f, [], true).en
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
  const c = tieClause(f, [], true)
  return TIE_WHY[f.sign][side].map((w) =>
    L === 'ko'
      ? named
        ? `${w.ko}. ${c.ko.end}.`
        : `${w.ko}. ${c.ko.end.startsWith('이날의') ? '' : '이날의 '}${c.ko.end}.`
      : `${w.en}: ${named ? c.en : tieCause(f)}.`
  )
}

/**
 * The reason of one date in a list, where nothing has named the day yet: 'It’s the day of the Rat, an old
 * partner of your birth-day Ox (love).' The part of life stands behind the sign (dayPurpose.ts). `twins`: the
 * other birth pillars with the same animal, on the same side: both parts of life are named.
 */
export function dateTie(f: TieFact, L: AppLocale, twins: readonly TieFact[] = []): string {
  const c = tieClause(f, twins)
  if (L === 'ko') return `이날의 ${c.ko.end}.`
  if (f.x === f.y) return whole(c, L)
  if (twins.length)
    return `It’s the day of the ${ANIMAL[f.x].en}, ${c.en.replace(`the ${ANIMAL[f.x].en} is `, '')}.`
  return `${cap(tieCause(f))} (${SIGN[f.sign].part.en}).`
}
/**
 * The same reason a second time in the list, without its full stop: the page adds what is different about this
 * date ('Also a Rat day, this time on a weekend'). `name`: 'Rat' or 'Water'.
 */
export const dateAgain = (name: string, L: AppLocale): string =>
  L === 'ko' ? `이날도 ${name}의 날이에요` : `Also ${an(name)} day`
/** 'The Moon is in the same good spot again' */
export const skyAgain = (body: string, L: AppLocale): string =>
  L === 'ko'
    ? `이날도 ${josa(BODY[body].ko, '이', '가')} 같은 좋은 자리에 있어요`
    : `${body === 'Sun' || body === 'Moon' ? 'The ' : ''}${BODY[body].en} is in the same good spot again`
/** What the second system has for the same date: 'In Western astrology: the Moon is in a good spot …'. */
export const dateWest = (west: Clause, L: AppLocale): string =>
  L === 'ko' ? `서양 점성술로 보면 ${west.ko.end}.` : `In Western astrology: ${west.en}.`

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
export function makesClause(f: TieFact, made: FiveElement): Clause {
  const M = ELEMENT_WORD[made]
  const s = SIGN[f.sign]
  const Y = ANIMAL[f.y].ko
  return clause(
    `the ${ANIMAL[f.x].en} and your ${s.day} ${ANIMAL[f.y].en} (${s.part.en}) add up to more ${M.en} than you need`,
    `${josa(ANIMAL[f.x].ko, '과', '와')} ${s.from.ko}의 ${Y}(${s.part.ko})${josa(Y, '이', '가').slice(Y.length)} 만나면 이미 넉넉한 ${josa(M.ko, '이', '가')} 더 `,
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

/** One scale for every element, the same words on the whole page: best, good or hard for you. */
export const elementClause = (e: FiveElement, how: 'best' | 'good' | 'hard'): Clause =>
  clause(
    `${ELEMENT_WORD[e].en} is ${how} for you`,
    `${josa(ELEMENT_WORD[e].ko, '은', '는')} 나에게 `,
    {
      best: ['가장 좋아요', '가장 좋고', '가장 좋지만'],
      good: ['좋아요', '좋고', '좋지만'],
      hard: ['힘들어요', '힘들고', '힘들지만'],
    }[how]
  )

/** Birth time unknown and the elements depend on it: only what holds for everybody born on such a day. */
export const usuallyHard = (e: FiveElement, own: FiveElement): Clause =>
  clause(
    `${ELEMENT_WORD[e].en} is usually hard for ${ELEMENT_WORD[own].en}, your element`,
    `${josa(ELEMENT_WORD[e].ko, '은', '는')} 내 오행인 ${ELEMENT_WORD[own].ko}에게 보통 `,
    ['힘들어요', '힘들고', '힘들지만']
  )

/**
 * Every element comes in two kinds, and one of them makes a pair with the reader's own one (천간합): the
 * same element is hard work one day and good the next. `hard`: the element is not one that suits them.
 */
export function pairClause(e: FiveElement, own: FiveElement, hard: boolean): Clause {
  const E = ELEMENT_WORD[e]
  const O = ELEMENT_WORD[own]
  return clause(
    hard
      ? `${E.en} is usually hard for you, but this kind of ${E.en} pairs up with your ${O.en}`
      : `this kind of ${E.en} pairs up with your ${O.en}`,
    `${hard ? `${josa(E.ko, '은', '는')} 나에게 보통 힘든데, ` : ''}이날의 ${josa(E.ko, '은', '는')} 내 ${josa(O.ko, '과', '와')} `,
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
/** A day without a mark: one thing for it, one against it, and the two are about as big. */
export const evensOut = (plus: Clause, minus: Clause, L: AppLocale): string =>
  L === 'ko'
    ? `${butWhole(plus, minus, L)} 둘이 비슷해서 표시는 없어요.`
    : `It evens out: ${plus.en}, but ${after(plus, minus).en}.`

// ── What else can be named ──────────────────────────────────────────

/** Where a planet stands that day against one of the reader's own birth planets, and what that one is about. */
const PLANET_PART: Readonly<Record<string, Pair & { minor?: Pair }>> = {
  Sun: { en: 'who you are', ko: '나라는 사람' },
  Moon: { en: 'feelings', ko: '마음' },
  Mercury: { en: 'talking', ko: '말' },
  Venus: { en: 'love', ko: '사랑', minor: { en: 'people you like', ko: '좋아하는 사람' } },
  Mars: { en: 'drive', ko: '추진력' },
  Jupiter: { en: 'growth', ko: '성장' },
  Saturn: { en: 'duty', ko: '책임' },
}
/** 'the Moon is in a good spot for your birth Venus (love)'. null: a point nobody knows by name. */
export function planetClause(
  body: string,
  target: string,
  good: boolean,
  minor: boolean
): Clause | null {
  const B = BODY[body]
  const T = BODY[target]
  const of = PLANET_PART[target]
  if (!B || !T || !of) return null
  const part = (minor && of.minor) || of
  const the = body === 'Sun' || body === 'Moon' ? 'the ' : ''
  return clause(
    `${the}${B.en} is in a ${good ? 'good' : 'bad'} spot for your birth ${T.en} (${part.en})`,
    `${josa(B.ko, '이', '가')} 태어난 때의 ${T.ko}(${part.ko})${josa(T.ko, '과', '와').slice(T.ko.length)} ${good ? '좋은' : '나쁜'} 자리에 `,
    ['있어요', '있고', '있지만']
  )
}

/**
 * The old named days and phases (MARKER, STAGE) in everyday words: only the ones that say something a
 * reader can use. Key: the row of the evidence they come from.
 */
const NAMED: Readonly<Record<string, { good: boolean; en: string; ko: string }>> = {
  'marker:문창': { good: true, en: 'to read and write', ko: '읽고 쓰기 좋은 날' },
  'marker:문곡': { good: true, en: 'to learn something new', ko: '새로운 걸 배우기 좋은 날' },
  'marker:학당귀인': { good: true, en: 'to study', ko: '공부하기 좋은 날' },
  'marker:건록': { good: true, en: 'to do things yourself', ko: '내 손으로 하기 좋은 날' },
  'marker:장성': { good: true, en: 'to take the lead', ko: '앞장서기 좋은 날' },
  'marker:천덕귀인': { good: true, en: 'to fix small problems', ko: '작은 문제를 풀기 좋은 날' },
  'marker:월덕귀인': { good: true, en: 'to fix small problems', ko: '작은 문제를 풀기 좋은 날' },
  'marker:금여성': { good: true, en: 'to meet people', ko: '사람을 만나기 좋은 날' },
  'marker:천의성': { good: true, en: 'to look after others', ko: '남을 챙기기 좋은 날' },
  'marker:천문성': { good: true, en: 'to listen to your gut', ko: '직감을 믿어 보기 좋은 날' },
  'marker:겁살': {
    good: false,
    en: 'when plans meet pushback',
    ko: '계획이 반대에 부딪히기 쉬운 날',
  },
  'marker:재살': { good: false, en: 'when things get stuck', ko: '일이 막히기 쉬운 날' },
  'marker:천라지망': { good: false, en: 'when plans get tangled', ko: '계획이 꼬이기 쉬운 날' },
  'marker:양인': { good: false, en: 'when tempers run hot', ko: '욱하기 쉬운 날' },
}
export function namedDay(key: string, good: boolean): Clause | null {
  const w = NAMED[key]
  if (!w || w.good !== good) return null
  return clause(`it’s a ${good ? 'good ' : ''}day ${w.en}`, '', isKo(w.ko))
}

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

/** A day on which neither the element nor the animal says anything. `small`: nothing else is big either. */
export const quietWays = (small: boolean, L: AppLocale): readonly string[] =>
  L === 'ko'
    ? [...(small ? ['크게 좋은 것도, 크게 걸리는 것도 없어요.'] : []), '나에게는 보통인 날이에요.']
    : [
        ...(small ? ['Nothing big speaks for or against it.'] : []),
        'For you it’s a day like most others.',
      ]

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

/** Birth time unknown and the biggest reason of the day depends on it: what is sure ends here. */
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

/** On a marked day: what the sentence names would not carry the mark alone, and more stands on its side. */
export const moreOf = (good: boolean, L: AppLocale): string =>
  L === 'ko'
    ? `${good ? '좋은' : '걸리는'} 이유가 몇 개 더 있어요.`
    : `A few other things speak ${good ? 'for' : 'against'} it too.`

/** What counted for this mark has no plain name (a pair of the day's upper letter, an old spirit). */
export const seeList = (L: AppLocale): string =>
  L === 'ko'
    ? '이유는 모두 ‘이날 더 보기’에 있어요.'
    : 'Open “More about this day” for every reason.'

/** Letters that fit under the line of the Today card without a third row on a phone. */
const TWO_LINES = 90
/** Hangul is twice as wide. */
export const fitsCard = (s: string, L: AppLocale): boolean =>
  s.length <= (L === 'ko' ? TWO_LINES / 2 : TWO_LINES)
/** The ways that fit there, or the shortest one. */
export const fitting = (ways: readonly string[]): string[] => {
  const ok = ways.filter((s) => s.length <= TWO_LINES)
  return ok.length ? ok : [...ways].sort((a, b) => a.length - b.length).slice(0, 1)
}
