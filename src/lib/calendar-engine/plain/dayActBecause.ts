/**
 * The because sentences of the calendar: finished sentences for one computed fact, in English and Korean.
 *
 * Every function returns the ways to say the same fact. The picker (dayActs.ts) takes one that has not
 * been read yet this month, so the same sentence does not come back on the next day.
 *
 * Rules for a sentence:
 *  - it says the fact and where it comes from ("the Rabbit, your birth month and work sign"), so nobody has
 *    to look a word up first;
 *  - it is finished: a count alone is not a reason;
 *  - no "today", no picture language, no more than one relation.
 *
 * Pure: no clock, no locale switch. Nothing is decided here.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { ANIMAL, ELEMENT_WORD, josa } from './dayCrossWords'
import { MARKER, STAGE } from './dayEvidenceWords'
import type { SignRow } from './plainTypes'

export type Side = 'do' | 'leave'
export type Sign = 'year' | 'month' | 'day' | 'time'
export type ThemeTopic = 'talk' | 'things' | 'duty' | 'learn' | 'friends'
type Pair = { en: string; ko: string }

// ── Small words ─────────────────────────────────────────────────────

/** 'an Ox', 'a Rabbit'. */
export const an = (w: string) => `${/^[AEIOU]/.test(w) ? 'an' : 'a'} ${w}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** 'The Rat is …' → 'the Rat is …'. Names keep their capital. */
export const lower = (s: string) => s.replace(/^(?:The|Your|Two|In) /, (m) => m.toLowerCase())
/** 'Wood or Fire' · 'Wood, Fire or Water'. */
export const listEn = (xs: readonly string[], join: 'and' | 'or') =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${join} ${xs[xs.length - 1]}`
/** '나무나 불' · '흙과 쇠'. */
export const listKo = (xs: readonly string[], join: 'and' | 'or') =>
  xs.reduce(
    (s, w) => (s ? `${join === 'or' ? josa(s, '이나', '나') : josa(s, '과', '와')} ${w}` : w),
    ''
  )

// ── The four signs ──────────────────────────────────────────────────

/** `of`: 'the Rabbit, your birth month and work sign'. `row`, `from`: the rows of 'Your four signs'. */
const SIGN: Readonly<Record<Sign | 'school', { of: Pair; row: Pair; from: Pair }>> = {
  year: {
    of: { en: 'your birth year and family sign', ko: '가족' },
    row: { en: 'Family', ko: '가족' },
    from: { en: 'birth year', ko: '태어난 해' },
  },
  month: {
    of: { en: 'your birth month and work sign', ko: '일' },
    row: { en: 'Work', ko: '일' },
    from: { en: 'birth month', ko: '태어난 달' },
  },
  day: {
    of: { en: 'your birth day and sign for close people', ko: '가까운 사람' },
    row: { en: 'Close people', ko: '가까운 사람' },
    from: { en: 'birth day', ko: '태어난 날' },
  },
  time: {
    of: { en: 'your birth hour and project sign', ko: '내 프로젝트' },
    row: { en: 'Projects', ko: '내 프로젝트' },
    from: { en: 'birth hour', ko: '태어난 시' },
  },
  school: {
    of: { en: 'your birth month and school sign', ko: '학교' },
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

interface TieWords {
  /** 'The Monkey is … the Rabbit' */
  is: string
  /** 'Monkey and Rabbit …' */
  two: string
  /** 'A Monkey day … the Rabbit' */
  day: string
  /** '원숭이와 토끼는 …' (end of the sentence · before a comma) */
  ko: string
  koAnd: string
}
const TEAM: TieWords = {
  is: 'a good match for',
  two: 'are a good match',
  day: 'goes well with',
  ko: '한편이에요',
  koAnd: '한편인데',
}
const AWKWARD: TieWords = {
  is: 'an awkward match for',
  two: 'are an awkward match',
  day: 'doesn’t mix well with',
  ko: '잘 안 맞아요',
  koAnd: '잘 안 맞는데',
}
const TIE: Partial<Record<LuckRelationKind, TieWords>> = {
  지지육합: {
    is: 'the classic match for',
    two: 'are a classic pair',
    day: 'goes hand in hand with',
    ko: '오래된 짝이에요',
    koAnd: '오래된 짝인데',
  },
  반합: TEAM,
  지지삼합: TEAM,
  지지충: {
    is: 'the opposite of',
    two: 'are opposites',
    day: 'goes against',
    ko: '정반대예요',
    koAnd: '정반대인데',
  },
  원진: {
    is: 'a bad match for',
    two: 'don’t get along',
    day: 'doesn’t get along with',
    ko: '사이가 나빠요',
    koAnd: '사이가 나쁜데',
  },
}

export interface TieFact {
  /** Animal of the day and of the birth pillar. */
  x: string
  y: string
  sign: Sign | 'school'
  tie: LuckRelationKind
  /**
   * true: the animal of the birth year is the one people know as their zodiac animal. The saju year turns in
   * early February, the zodiac year at the Lunar New Year, so a birthday between the two has two animals.
   */
  zodiacYear: boolean
}

const signWords = (f: TieFact, L: AppLocale) => {
  const s = SIGN[f.sign]
  const own = f.sign !== 'year' || f.zodiacYear
  return {
    of: own ? s.of.en : 'your birth year in saju and your family sign',
    from: own ? s.from.ko : '사주로 본 태어난 해',
    part: s.of.ko,
    name: ANIMAL[f.y][L],
  }
}

/** Sentences that stand alone: the day has been named above them. */
export function tieSentences(f: TieFact, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const { of, from, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (L === 'ko') {
    const means = `${josa(part, '을', '를')} 뜻`
    if (f.x === f.y)
      return [
        `${from}도 ${Y}인데, 같은 동물 둘은 서로 걸려요. 그 자리가 ${means}해요.`,
        `${means}하는 ${from}도 ${josa(Y, '이라서', '라서')}, 같은 동물 둘이 서로 걸려요.`,
        `${from}에 이미 ${josa(Y, '이', '가')} 있고, 그 자리가 ${means}해요. 같은 동물 둘은 서로 걸려요.`,
      ]
    return [
      `${josa(X, '은', '는')} ${from}의 ${josa(Y, '과', '와')} ${t.koAnd}, 그 자리가 ${means}해요.`,
      `${from}의 ${josa(Y, '이', '가')} ${means}하는데, ${josa(X, '과', '와')}는 ${t.ko}.`,
      `${josa(X, '과', '와')} ${josa(Y, '은', '는')} ${t.ko}. ${from}의 ${josa(Y, '이', '가')} ${means}해요.`,
    ]
  }
  if (f.x === f.y)
    return [
      `The ${Y} is ${of} too, and two of a kind crowd each other.`,
      `Two of a kind crowd each other, and the ${Y} is ${of} too.`,
      `The ${Y} is already ${of}, and two alike crowd each other.`,
    ]
  return [
    `The ${X} is ${t.is} the ${Y}, ${of}.`,
    `${cap(of)} is the ${Y}, ${t.is} the ${X}.`,
    `${X} and ${Y} ${t.two}, and the ${Y} is ${of}.`,
  ]
}

/** The same behind 'Metal suits you, but ' or 'Earth suits you best of all, and '. */
export function tieAfter(f: TieFact, L: AppLocale): string {
  if (L === 'en' || f.x === f.y) return lower(tieSentences(f, L)[0])
  const { from, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  const is = josa(Y, '은', '는').slice(Y.length)
  return `${josa(ANIMAL[f.x].ko, '과', '와')} ${from}의 ${Y}(${part})${is} ${t.ko}.`
}

/** Letters that fit under the line of the Today card without a third row on a phone. */
const TWO_LINES = 90
/** The ways that fit there, or the shortest one. */
export const fitting = (ways: readonly string[]): string[] => {
  const ok = ways.filter((s) => s.length <= TWO_LINES)
  return ok.length ? ok : [...ways].sort((a, b) => a.length - b.length).slice(0, 1)
}

/** The same fact where nothing has named the day yet (Today card). */
export function tieWithDay(f: TieFact, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const { of, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (L === 'ko') return tieSentences(f, L).map((s) => `${X}의 날이에요. ${s}`)
  if (f.x === f.y) {
    const like = f.sign === 'day' ? 'your birth day (close people)' : of
    return [`It’s ${an(X)} day, like ${like}, and two alike crowd each other.`]
  }
  return fitting([
    `It’s ${an(X)} day, ${t.is} the ${Y}, ${of}.`,
    `${cap(an(X))} day ${t.day} the ${Y}, ${of}.`,
  ])
}

/** A pair that adds up to an element the chart has no room for ("Pig and Rabbit together make Wood"). */
export function makesSentences(f: TieFact, made: FiveElement, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const M = ELEMENT_WORD[made][L]
  const { of, from, name: Y } = signWords(f, L)
  return L === 'ko'
    ? [
        `${josa(X, '과', '와')} ${from}의 ${josa(Y, '이', '가')} 만나면 ${josa(M, '이', '가')} 되는데, ${josa(M, '은', '는')} 내 사주에 더 필요하지 않아요.`,
      ]
    : [`${X} and ${Y} (${of}) add up to ${M}, which your birth chart doesn’t need.`]
}

export function helperSentences(x: string, helpers: readonly string[], L: AppLocale): string[] {
  const X = ANIMAL[x][L]
  const all = helpers.map((b) => ANIMAL[b][L])
  if (L === 'ko')
    return [
      `${josa(X, '은', '는')} 나를 돕는 동물 둘 가운데 하나예요.`,
      ...(all.length === 2
        ? [`나를 돕는 동물은 ${josa(listKo(all, 'and'), '이에요', '예요')}.`]
        : []),
      `내가 태어난 날에 딸린 도움 동물이 둘인데, ${josa(X, '이', '가')} 그 하나예요.`,
    ]
  return [
    `The ${X} is one of your two helper animals.`,
    ...(all.length === 2 ? [`Your two helper animals are the ${all[0]} and the ${all[1]}.`] : []),
    `Your birth day comes with two helper animals, and the ${X} is one.`,
  ]
}

// ── Elements: what the day is for ───────────────────────────────────

/** What a day's element stands for, for a birthday of another element: the kind side and the flip side. */
const THEME: Readonly<Record<ThemeTopic, Readonly<Record<Side, Pair>>>> = {
  talk: {
    do: { en: 'saying what you think', ko: '생각을 말하는' },
    leave: { en: 'too much talk', ko: '말이 많아지기 쉬운' },
  },
  things: {
    do: { en: 'getting things done', ko: '일을 해치우는' },
    leave: { en: 'errands that pile up', ko: '볼일이 쌓이기 쉬운' },
  },
  duty: {
    do: { en: 'keeping promises', ko: '약속을 지키는' },
    leave: { en: 'duties that pile up', ko: '맡은 일이 몰리기 쉬운' },
  },
  learn: {
    do: { en: 'learning and being looked after', ko: '배우고 보살핌받는' },
    leave: { en: 'overthinking', ko: '생각이 많아지기 쉬운' },
  },
  friends: {
    do: { en: 'friends', ko: '친구와 보내는' },
    leave: { en: 'rivals', ko: '경쟁심이 올라오기 쉬운' },
  },
}

/**
 * What the day's element stands for with this birthday. `slow`: the day has the cloud, and the row is the
 * one thing that still goes well.
 */
export function themeSentences(
  topic: ThemeTopic,
  side: Side,
  e: FiveElement,
  own: FiveElement,
  slow: boolean,
  L: AppLocale
): string[] {
  const E = ELEMENT_WORD[e][L]
  const O = ELEMENT_WORD[own][L]
  const w = THEME[topic][side][L]
  if (L === 'ko') {
    if (slow && side === 'do')
      return [
        `쉬어 가는 날이라도 ${E}의 날은 나에게 ${w} 날이에요.`,
        `더딘 날이어도, ${O}의 날에 태어난 나에게 ${E}의 날은 ${w} 날이에요.`,
        `좋은 점도 있어요. ${O}의 날에 태어난 나에게 ${E}의 날은 ${w} 날이에요.`,
      ]
    if (e === own)
      return [
        `나도 ${O}의 날에 태어나서, ${E}의 날은 ${w} 날이에요.`,
        `${O}의 날에 태어난 사람이 ${E}의 날을 만나면 ${w} 날이에요.`,
        `내가 태어난 날도 ${josa(O, '이에요', '예요')}. 같은 둘이 만나면 ${w} 날이에요.`,
      ]
    return [
      `${O}의 날에 태어난 사람에게 ${E}의 날은 ${w} 날이에요.`,
      `내가 태어난 날은 ${josa(O, '이라서', '라서')}, ${E}의 날은 ${w} 날이에요.`,
      `나에게 ${E}의 날은 ${w} 날이에요. ${O}의 날에 태어났거든요.`,
      `내 사주의 중심은 ${josa(O, '이라서', '라서')}, ${E}의 날은 ${w} 날이에요.`,
    ]
  }
  if (slow && side === 'do' && e !== own)
    return [
      `Even on a slow day, ${E} is your element for ${w}.`,
      `The day is slow, but for someone born on ${an(O)} day ${E} is still good for ${w}.`,
      `One good side: with ${O} as your own element, ${E} is for ${w}.`,
    ]
  if (e === own)
    return side === 'do'
      ? [
          `You were born on ${an(O)} day too, and two alike make a day for friends.`,
          `${O} is your own element, and two alike make a day for friends.`,
          `Your birthday and this day are both ${O}, and that is good for friends.`,
        ]
      : [
          `You were born on ${an(O)} day too, and two alike can mean ${w}.`,
          `${O} is your own element, and two alike can mean ${w}.`,
          `Your birthday and this day are both ${O}, and that can mean ${w}.`,
        ]
  return side === 'do'
    ? [
        `For someone born on ${an(O)} day, ${an(E)} day is for ${w}.`,
        `You were born on ${an(O)} day, so ${E} stands for ${w}.`,
        `With ${O} as your own element, ${E} is for ${w}.`,
        `${E} days are for ${w} when your own element is ${O}.`,
      ]
    : [
        `For someone born on ${an(O)} day, ${an(E)} day can mean ${w}.`,
        `You were born on ${an(O)} day, so ${E} can mean ${w}.`,
        `With ${O} as your own element, ${E} can bring ${w}.`,
        `${E} days can bring ${w} when your own element is ${O}.`,
      ]
}

/** The same where nothing has named the day yet. */
export function themeWithDay(
  topic: ThemeTopic,
  side: Side,
  e: FiveElement,
  own: FiveElement,
  L: AppLocale
): string[] {
  const E = ELEMENT_WORD[e][L]
  const O = ELEMENT_WORD[own][L]
  const w = THEME[topic][side][L]
  if (L === 'ko') {
    const day = `${E}의 날이에요.`
    return e === own
      ? [
          `${day} 나도 ${O}의 날에 태어나서, ${w} 날이에요.`,
          `${day} 내가 태어난 날과 같아서, ${w} 날이에요.`,
        ]
      : [
          `${day} ${O}의 날에 태어난 사람에게는 ${w} 날이에요.`,
          `${day} ${O}의 날에 태어난 나에게는 ${w} 날이에요.`,
        ]
  }
  const day = `It’s ${an(E)} day`
  const alike = side === 'do' ? 'two alike make a day for friends' : `two alike can mean ${w}`
  if (e === own)
    return [
      `${day}. You were born on one too, and ${alike}.`,
      `${day}, like the day you were born, and ${alike}.`,
    ]
  const is = side === 'do' ? 'that’s a day for' : 'that can mean'
  return [
    `${day}. For ${an(O)} birthday, ${is} ${w}.`,
    `${day}, and for ${an(O)} birthday ${is} ${w}.`,
  ]
}

// ── Elements: why the day is good or slow ───────────────────────────

/** What the element sentences count in the birth chart. */
export interface Balance {
  /** Element of the birthday, null when the birth hour could change it. */
  own: FiveElement | null
  helps: readonly FiveElement[]
  avoid: readonly FiveElement[]
  /** Parts of the chart (two for each pillar), and how many of them are elements to avoid. */
  total: number
  heavy: number
  count: (e: FiveElement) => number
  /** false: the helping elements depend on the unknown birth hour. */
  stable: boolean
}

/** The controlling cycle, said as things people know: whole, and with 'it' for the second one. */
const CONTROL: Readonly<
  Record<FiveElement, { en: string; it: string; koAnd: string; ko: string }>
> = {
  금: {
    en: 'Metal cuts Wood',
    it: 'Metal cuts it',
    koAnd: '쇠는 나무를 베는데',
    ko: '쇠는 나무를 베어요',
  },
  목: {
    en: 'Wood breaks up Earth',
    it: 'Wood breaks it up',
    koAnd: '나무는 흙을 파고드는데',
    ko: '나무는 흙을 파고들어요',
  },
  토: {
    en: 'Earth dams up Water',
    it: 'Earth dams it up',
    koAnd: '흙은 물을 막는데',
    ko: '흙은 물을 막아요',
  },
  수: {
    en: 'Water puts out Fire',
    it: 'Water puts it out',
    koAnd: '물은 불을 끄는데',
    ko: '물은 불을 꺼요',
  },
  화: {
    en: 'Fire melts Metal',
    it: 'Fire melts it',
    koAnd: '불은 쇠를 녹이는데',
    ko: '불은 쇠를 녹여요',
  },
}

const isHeavy = (c: Balance) => c.avoid.length > 0 && c.heavy * 2 >= c.total
const share = (c: Balance) =>
  c.heavy * 2 > c.total ? { en: 'More than half', ko: '절반이 넘게' } : { en: 'Half', ko: '절반이' }

/** Why the day's element makes the day good. Empty when nothing sure can be said. */
export function elementLifts(e: FiveElement, c: Balance, L: AppLocale): string[] {
  if (!c.stable) return []
  const E = ELEMENT_WORD[e][L]
  const ko = L === 'ko'
  if (!c.helps.includes(e))
    return ko
      ? [
          `${josa(E, '은', '는')} 내 사주와 잘 맞아요.`,
          `내 사주는 ${josa(E, '과', '와')} 잘 어울려요.`,
        ]
      : [`${E} works well in your birth chart.`, `Your birth chart gets on well with ${E}.`]
  const out: string[] = []
  const avoid = c.avoid.map((x) => ELEMENT_WORD[x][L])
  const n = c.count(e)
  const most = c.helps[0] === e
  if (isHeavy(c))
    out.push(
      ko
        ? `내 사주 ${c.total}글자 가운데 ${c.heavy}개가 ${josa(listKo(avoid, 'or'), '이라서', '라서')}, ${josa(E, '이', '가')} 균형을 잡아 줘요.`
        : `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(avoid, 'or')}, and ${E} balances them.`
    )
  if (n < 2)
    out.push(
      ko
        ? `내 사주 ${c.total}글자에 ${josa(E, '이', '가')} ${n ? '하나뿐이라서' : '하나도 없어서'}, ${E}의 날이 도움이 돼요.`
        : `${n ? 'Only 1' : 'None'} of the ${c.total} parts of your birth chart is ${E}, so ${an(E)} day helps.`
    )
  out.push(
    ko
      ? `${josa(E, '은', '는')} 내 사주에 ${most ? '가장 ' : ''}도움이 돼요.`
      : `${E} is the element that helps your birth chart ${most ? 'most' : 'too'}.`
  )
  if (isHeavy(c))
    out.push(
      ko
        ? `내 사주는 ${share(c).ko} ${josa(listKo(avoid, 'or'), '이에요', '예요')}. ${josa(E, '이', '가')} 그걸 고르게 해 줘요.`
        : `${share(c).en} of your birth chart is ${listEn(avoid, 'or')}, and ${E} evens that out.`
    )
  const other = c.helps.find((x) => x !== e)
  if (other)
    out.push(
      ko
        ? `다섯 가지 가운데 ${josa(E, '이', '가')} 나에게 ${most ? '가장' : '두 번째로'} 도움이 돼요.`
        : `Of the five elements, ${E} helps you ${most ? 'most' : 'second most'}.`,
      ko
        ? `나에게 제일 잘 맞는 둘이 ${josa(listKo([ELEMENT_WORD[c.helps[0]].ko, ELEMENT_WORD[c.helps[1]].ko], 'and'), '이고', '고')}, 이날은 ${josa(E, '이에요', '예요')}.`
        : `${E} is one of the two elements that suit you best, next to ${ELEMENT_WORD[other].en}.`
    )
  return out
}

/** Why the day's element makes the day slow. Empty when nothing sure can be said. */
export function elementPulls(
  e: FiveElement,
  topic: ThemeTopic | undefined,
  c: Balance,
  L: AppLocale
): string[] {
  const E = ELEMENT_WORD[e][L]
  const own = c.own ? ELEMENT_WORD[c.own][L] : null
  const ko = L === 'ko'
  if (c.stable && c.avoid.includes(e) && isHeavy(c)) {
    const avoid = c.avoid.map((x) => ELEMENT_WORD[x][L])
    return ko
      ? [
          `내 사주 ${c.total}글자 가운데 벌써 ${c.heavy}개가 ${josa(listKo(avoid, 'or'), '이라서', '라서')}, ${E}의 날이 하나 더 오면 넘쳐요.`,
          `내 사주는 ${share(c).ko} ${josa(listKo(avoid, 'or'), '이라서', '라서')}, ${josa(E, '이', '가')} 더 필요하지 않아요.`,
          `${josa(E, '을', '를')} 더하면 넘쳐요. 내 사주 ${c.total}글자 가운데 ${c.heavy}개가 벌써 ${josa(listKo(avoid, 'or'), '이에요', '예요')}.`,
        ]
      : [
          `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(avoid, 'or')} already, so one more ${E} day is too much.`,
          `${share(c).en} of your birth chart is ${listEn(avoid, 'or')}, so you don’t need more ${E}.`,
          `More ${E} is too much: ${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(avoid, 'or')} already.`,
        ]
  }
  if (own && topic === 'duty')
    return ko
      ? [
          `${CONTROL[e].koAnd}, 나는 ${own}의 날에 태어났어요.`,
          `나는 ${own}의 날에 태어났고, ${CONTROL[e].ko}.`,
        ]
      : [
          `${CONTROL[e].en}, and you were born on ${an(own)} day.`,
          `${own} is your own element, and ${CONTROL[e].it}.`,
          `You were born on ${an(own)} day, and ${CONTROL[e].en}.`,
        ]
  if (own && topic === 'things')
    return ko
      ? [
          `${own}의 날에 태어난 사람에게 ${josa(E, '은', '는')} 힘이 많이 들어요.`,
          `나는 ${own}의 날에 태어나서, ${josa(E, '을', '를')} 다루는 데 힘이 들어요.`,
        ]
      : [
          `${E} takes effort for someone born on ${an(own)} day.`,
          `You were born on ${an(own)} day, and ${E} is hard work for ${own}.`,
        ]
  if (own && topic === 'talk')
    return ko
      ? [
          `${josa(E, '은', '는')} ${own}의 날에 태어난 사람의 힘을 많이 써요.`,
          `나는 ${own}의 날에 태어나서, ${E}의 날에는 힘을 많이 쓰게 돼요.`,
        ]
      : [
          `${E} takes a lot out of someone born on ${an(own)} day.`,
          `You were born on ${an(own)} day, and ${E} uses ${own} up.`,
        ]
  if (!c.stable) return []
  return ko
    ? c.avoid.includes(e)
      ? [
          `내 사주에는 ${josa(E, '이', '가')} 더 필요하지 않아요.`,
          `${josa(E, '은', '는')} 내 사주에 도움이 안 돼요.`,
        ]
      : [
          `${josa(E, '은', '는')} 내 사주와 잘 맞지 않아요.`,
          `내 사주는 ${josa(E, '과', '와')} 잘 어울리지 않아요.`,
        ]
    : c.avoid.includes(e)
      ? [`Your birth chart doesn’t need more ${E}.`, `More ${E} doesn’t help your birth chart.`]
      : [
          `${E} doesn’t sit easily in your birth chart.`,
          `${E} isn’t a good fit for your birth chart.`,
        ]
}

// ── 'Earth suits you, but …' ────────────────────────────────────────

/** Before a reason that goes against the element of the day. */
export function elementBut(e: FiveElement, helps: boolean, L: AppLocale): string[] {
  const E = ELEMENT_WORD[e][L]
  if (L === 'ko')
    return helps
      ? [
          `${josa(E, '은', '는')} 나와 잘 맞지만, `,
          `${E}의 날은 나에게 좋은 쪽이지만, `,
          `아무리 ${E}의 날이라도, `,
        ]
      : [`${josa(E, '은', '는')} 나와 가장 잘 맞는 쪽이 아니지만, `]
  return helps
    ? [`${E} suits you, but `, `${E} is a good element for you, but `, `Even on ${an(E)} day, `]
    : [`${E} isn’t one of your best elements, but `]
}

/**
 * The element and a second reason in one sentence, for the second and later days with the same element: it
 * tells this day apart from the last one. Empty when the element has no short form.
 */
export function elementAnd(
  e: FiveElement,
  side: Side,
  c: Balance,
  second: string,
  L: AppLocale
): string[] {
  if (!c.stable) return []
  const E = ELEMENT_WORD[e][L]
  if (side === 'do') {
    if (!c.helps.includes(e)) return []
    return L === 'ko'
      ? [
          `${josa(E, '은', '는')} 나와 ${c.helps[0] === e ? '가장 ' : ''}잘 맞고, ${second}`,
          `${E}의 날은 나에게 좋은 쪽이고, ${second}`,
        ]
      : [
          `${E} suits you${c.helps[0] === e ? ' best of all' : ''}, and ${second}`,
          `${E} is a good element for you, and ${second}`,
        ]
  }
  if (!c.avoid.includes(e)) return []
  return L === 'ko'
    ? [`${josa(E, '은', '는')} 나에게 더 필요하지 않고, ${second}`]
    : [`You don’t need more ${E}, and ${second}`]
}

/** The one best day of a month: the element and the second reason in one sentence. */
export function bestSentence(
  e: FiveElement,
  c: Balance,
  second: string,
  onlyIn: string | null,
  L: AppLocale
): string {
  const [said] = elementAnd(e, 'do', c, second, L)
  if (!onlyIn) return said
  return L === 'ko'
    ? `${said} ${onlyIn}의 좋은 날 가운데 둘 다인 날은 이날뿐이에요.`
    : `${said} No other good day in ${onlyIn} has both.`
}

/** Several small reasons and no big one. `after`: behind "Metal suits you, but ". */
export const smallSentence = (side: Side, after: boolean, L: AppLocale): string => {
  if (after)
    return L === 'ko'
      ? side === 'do'
        ? '작은 좋은 이유 여러 개가 모였어요.'
        : '걸리는 작은 이유 여러 개가 모였어요.'
      : side === 'do'
        ? 'several small good reasons add up.'
        : 'several small things speak against it.'
  return L === 'ko'
    ? side === 'do'
      ? '큰 이유 하나가 아니라, 작은 좋은 이유 여러 개가 모였어요.'
      : '큰 이유 하나가 아니라, 걸리는 작은 이유 여러 개가 모였어요.'
    : side === 'do'
      ? 'No single big reason: several small good ones add up.'
      : 'No single big reason: several small ones add up against it.'
}

// ── Named days and stages ───────────────────────────────────────────

/** Named days of saju whose plain name says which way they point (used only on that side). */
const GOOD_NAMES = new Set(
  '암록 월덕귀인 천덕귀인 문창 문곡 학당귀인 태극귀인 천주귀인 금여성 천의성 천문성 건록 장성 반안'.split(
    ' '
  )
)
const HARD_NAMES = new Set('겁살 재살 천살 월살 망신 육해 현침 백호 양인'.split(' '))
const GOOD_STAGES = new Set('장생 관대 건록 양'.split(' '))
const HARD_STAGES = new Set('목욕 쇠 병 사 묘 절'.split(' '))

/** 'Korean astrology calls it a “Pushback day” for you: plans can meet pushback.' */
export function nameSentence(key: string, text: string, side: Side, L: AppLocale): string | null {
  if (key.startsWith('marker:')) {
    const k = key.slice(7)
    if (!(side === 'do' ? GOOD_NAMES : HARD_NAMES).has(k)) return null
    const { label, tend } = MARKER[k]
    return L === 'ko'
      ? `사주에서는 나에게 ‘${label.ko}’이기도 해요. ${tend.ko}.`
      : `Korean astrology calls it ${an(label.en).replace(label.en, `“${label.en}”`)} for you: ${tend.en}.`
  }
  if (key !== 'stage') return null
  const st = Object.entries(STAGE).find(
    ([, w]) => text.includes(`“${w.name.en}”`) || text.includes(`‘${w.name.ko}’`)
  )
  if (!st || !(side === 'do' ? GOOD_STAGES : HARD_STAGES).has(st[0])) return null
  return L === 'ko'
    ? `내 사주에서는 ${josa(st[1].gloss.ko, '이에요', '예요')}.`
    : `In your birth chart that day is ${st[1].gloss.en}.`
}
