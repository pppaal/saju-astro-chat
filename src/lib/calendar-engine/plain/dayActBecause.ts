/**
 * The because sentences of the calendar: finished sentences for one computed fact, in English and Korean.
 *
 * Every function returns the ways to say the same fact. The picker (dayActs.ts) takes one that has not
 * been read yet this month, so the same sentence does not come back on the next day.
 *
 * Rules for a sentence:
 *  - it says the fact and where it comes from ("your birth-month Rabbit (work)"), so nobody has to look a
 *    word up first;
 *  - it is finished: a count alone is not a reason, and "it suits you" is not one either;
 *  - one rule has one meaning: a day of your own element is about friends and rivals, two of the same animal
 *    do not get along, "you don't need more" is said only of an element the birth chart has;
 *  - no "today", no picture language, no more than one relation.
 *
 * Pure: no clock, no locale switch. Nothing is decided here.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { ANIMAL, ELEMENT_WORD, josa } from './dayCrossWords'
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
export const lower = (s: string) =>
  s.replace(/^(?:The|Your|Two|This|You|An?) /, (m) => m.toLowerCase())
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
}

const placeWords = (f: Pick<TieFact, 'sign'>, L: AppLocale) => {
  const s = SIGN[f.sign]
  return { day: s.day, from: s.from.ko, part: s.part[L] }
}
const signWords = (f: TieFact, L: AppLocale) => ({ ...placeWords(f, L), name: ANIMAL[f.y][L] })

/** Sentences that stand alone: the day has been named above them. */
export function tieSentences(f: TieFact, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const { day, from, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (L === 'ko') {
    const means = `${josa(part, '을', '를')} 뜻`
    if (f.x === f.y)
      return [
        `${from}의 동물도 ${josa(Y, '이에요', '예요')}(${part}). ${Y} 둘은 서로 안 맞아요.`,
        `${means}하는 ${from}의 동물도 ${Y}인데, ${Y} 둘은 서로 안 맞아요.`,
        `${from}의 ${josa(Y, '이', '가')} ${means}하는데, ${Y} 둘은 서로 안 맞아요.`,
      ]
    return [
      `${josa(X, '은', '는')} ${from}의 ${josa(Y, '과', '와')} ${t.koAnd}, 그 자리가 ${means}해요.`,
      `${from}의 ${josa(Y, '이', '가')} ${means}하는데, ${josa(X, '과', '와')}는 ${t.ko}.`,
      `${josa(X, '과', '와')} ${josa(Y, '은', '는')} ${t.ko}. ${from}의 ${josa(Y, '이', '가')} ${means}해요.`,
    ]
  }
  if (f.x === f.y)
    return [
      `Your ${day} ${Y} stands for ${part}, and two ${Y}s don’t get along.`,
      `Two ${Y}s don’t get along, and one of them is your ${day} animal (${part}).`,
      `Your ${day} animal (${part}) is a ${Y} too, and two ${Y}s don’t get along.`,
    ]
  return [
    `The ${X} is ${t.is} your ${day} ${Y}, which stands for ${part}.`,
    `Your ${day} ${Y} stands for ${part}, and ${an(X)} day ${t.day} it.`,
    `${X} and ${Y} ${t.two}, and your ${day} ${Y} stands for ${part}.`,
  ]
}

/** The same behind 'Metal suits you, but ' or 'Earth suits you best of all, and '. */
export function tieAfter(f: TieFact, L: AppLocale): string {
  const { day, from, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (L === 'en')
    return f.x === f.y
      ? `two ${Y}s don’t get along: your ${day} animal is one too (${part}).`
      : `the ${ANIMAL[f.x].en} is ${t.is} your ${day} ${Y} (${part}).`
  if (f.x === f.y) return `${josa(Y, '은', '는')} ${from}(${part})의 동물과 같아서 서로 안 맞아요.`
  const is = josa(Y, '은', '는').slice(Y.length)
  return `${josa(ANIMAL[f.x].ko, '과', '와')} ${from}의 ${Y}(${part})${is} ${t.ko}.`
}

/** The other side of an animal the window has already named: a helper that argues with a sign of yours. */
export function sameTie(f: TieFact, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const { day, from, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (f.x === f.y) return tieSentences(f, L)
  const is = josa(Y, '은', '는').slice(Y.length)
  return L === 'ko'
    ? [
        `${from}의 ${Y}(${part})${josa(Y, '과는', '와는').slice(Y.length)} ${t.ko}.`,
        `그런데 ${josa(X, '과', '와')} ${from}의 ${Y}(${part})${is} ${t.ko}.`,
      ]
    : [
        `The same ${X} is ${t.is} your ${day} ${Y} (${part}).`,
        `The same ${X} and your ${day} ${Y} (${part}) ${t.two}.`,
      ]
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
  const { day, part, name: Y } = signWords(f, L)
  const t = TIE[f.tie] ?? AWKWARD
  if (L === 'ko') return tieSentences(f, L).map((s) => `${X}의 날이에요. ${s}`)
  if (f.x === f.y)
    return [
      `It’s ${an(X)} day. Two ${Y}s don’t get along, and your ${day} animal is one too (${part}).`,
    ]
  return fitting([
    `It’s ${an(X)} day, ${t.is} your ${day} ${Y} (${part}).`,
    `${cap(an(X))} day ${t.day} your ${day} ${Y} (${part}).`,
  ])
}

/** A pair that adds up to an element the chart has no room for ("Pig and Rabbit together make Wood"). */
export function makesSentences(f: TieFact, made: FiveElement, L: AppLocale): string[] {
  const X = ANIMAL[f.x][L]
  const M = ELEMENT_WORD[made][L]
  const { day, from, part, name: Y } = signWords(f, L)
  return L === 'ko'
    ? [
        `${josa(X, '과', '와')} ${from}의 ${Y}(${part})${josa(Y, '이', '가').slice(Y.length)} 만나면 ${josa(M, '이', '가')} 되는데, ${josa(M, '은', '는')} 내 사주에 더 필요하지 않아요.`,
      ]
    : [
        `${an(X).replace(/^a/, 'A')} and your ${day} ${Y} (${part}) add up to ${M}, and your birth chart doesn’t need more ${M}.`,
      ]
}

/**
 * The day's own sign and a sign of the birth chart are one of the five pairs (천간합). It names no part of
 * life: the animal of the same pillar may be a bad match on that day, and a row below may say so.
 */
export function stemPairSentence(
  e: FiveElement,
  sign: Pick<TieFact, 'sign'>,
  y: FiveElement,
  L: AppLocale
): string {
  const E = ELEMENT_WORD[e][L]
  const Y = ELEMENT_WORD[y][L]
  const { day, from } = placeWords(sign, L)
  if (sign.sign === 'day')
    return L === 'ko'
      ? `이날의 ${josa(E, '과', '와')} 나의 ${josa(Y, '은', '는')} 사주에서 서로 어울린다고 하는 짝이에요.`
      : `This day’s ${E} and your own ${Y} are a pair that goes well together in Korean astrology.`
  return L === 'ko'
    ? `이날의 ${josa(E, '과', '와')} ${from}의 ${josa(Y, '은', '는')} 사주에서 서로 어울린다고 하는 짝이에요.`
    : `This day’s ${E} and the ${Y} of your ${day.replace('-', ' ')} are a pair that goes well together in Korean astrology.`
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
      `나를 돕는 동물이 둘 있는데, ${josa(X, '이', '가')} 그 하나예요.`,
    ]
  return [
    `The ${X} is one of your two helper animals.`,
    ...(all.length === 2 ? [`Your two helper animals are the ${all[0]} and the ${all[1]}.`] : []),
    `Your birth day comes with two helper animals, and the ${X} is one.`,
  ]
}

/** The same on a day whose animal has just been called a bad match. */
export function stillHelps(x: string, L: AppLocale): string[] {
  const X = ANIMAL[x][L]
  return L === 'ko'
    ? [
        `그래도 ${josa(X, '은', '는')} 나를 돕는 동물 둘 가운데 하나예요.`,
        `안 맞는 데가 있어도, ${josa(X, '은', '는')} 나를 돕는 동물이에요.`,
      ]
    : [
        `The ${X} still helps: it’s one of your two helper animals.`,
        `Even so, the ${X} is one of your two helper animals.`,
      ]
}

// ── Elements: what the day is for ───────────────────────────────────

/**
 * What a day's element stands for, for a birthday of another element: the kind side and the flip side, each
 * in two wordings, so the same words do not come back all month.
 */
const THEME: Readonly<Record<ThemeTopic, Readonly<Record<Side, readonly [Pair, Pair]>>>> = {
  talk: {
    do: [
      { en: 'saying what you think', ko: '생각을 말하는' },
      { en: 'speaking up', ko: '하고 싶은 말을 하는' },
    ],
    leave: [
      { en: 'too much talk', ko: '말이 많아지기 쉬운' },
      { en: 'saying more than you meant to', ko: '안 할 말까지 하기 쉬운' },
    ],
  },
  things: {
    do: [
      { en: 'getting things done', ko: '일을 해치우는' },
      { en: 'checking things off your list', ko: '할 일을 하나씩 지우는' },
    ],
    leave: [
      { en: 'errands that pile up', ko: '볼일이 쌓이기 쉬운' },
      { en: 'too much on your list', ko: '할 일을 너무 많이 잡기 쉬운' },
    ],
  },
  duty: {
    do: [
      { en: 'keeping promises', ko: '약속을 지키는' },
      { en: 'doing what you said you’d do', ko: '하기로 한 일을 하는' },
    ],
    leave: [
      { en: 'duties that pile up', ko: '맡은 일이 몰리기 쉬운' },
      { en: 'taking on too much for others', ko: '남의 일까지 떠맡기 쉬운' },
    ],
  },
  learn: {
    do: [
      { en: 'learning and being looked after', ko: '배우고 보살핌받는' },
      { en: 'learning from someone who knows', ko: '아는 사람에게 배우는' },
    ],
    leave: [
      { en: 'overthinking', ko: '생각이 많아지기 쉬운' },
      { en: 'going over the same thing again', ko: '같은 생각을 되풀이하기 쉬운' },
    ],
  },
  friends: {
    do: [
      { en: 'friends', ko: '친구와 보내는' },
      { en: 'friends', ko: '친구와 보내는' },
    ],
    leave: [
      { en: 'rivals', ko: '경쟁심이 올라오기 쉬운' },
      { en: 'rivals', ko: '경쟁심이 올라오기 쉬운' },
    ],
  },
}

/** What the day's element and the element of the birthday do to each other, said as things people know. */
type Known = Readonly<Record<FiveElement, Pair>>
/** The element feeds the next one: Wood feeds Fire. */
const FEEDS: Known = {
  목: { en: 'Wood feeds Fire', ko: '나무는 불을 살리고' },
  화: { en: 'Fire leaves Earth behind', ko: '불이 타고 나면 흙이 남고' },
  토: { en: 'Metal comes out of Earth', ko: '쇠는 흙에서 나오고' },
  금: { en: 'Water forms on cold Metal', ko: '찬 쇠에는 물이 맺히고' },
  수: { en: 'Water makes Wood grow', ko: '물은 나무를 키우고' },
}
/** The element holds another one in place: rules, promises, a list that gets done. */
const HOLDS: Known = {
  목: { en: 'Wood holds Earth in place', ko: '나무뿌리는 흙을 붙잡고' },
  화: { en: 'Fire gives Metal its shape', ko: '불은 쇠의 모양을 잡고' },
  토: { en: 'Earth keeps Water in its banks', ko: '흙은 물길을 잡고' },
  금: { en: 'Metal trims Wood', ko: '쇠는 나무를 다듬고' },
  수: { en: 'Water keeps Fire in check', ko: '물은 불을 다스리고' },
}
/** Which of the two gives, takes or sets the rules: the step from the known fact to what the day is for. */
const ROLE: Readonly<Record<Exclude<ThemeTopic, 'friends'>, Readonly<Record<Side, Pair>>>> = {
  talk: {
    do: { en: 'You’re the one who gives, so it’s a day for', ko: '내가 내주는 쪽이라' },
    leave: { en: 'You’re the one who gives, and that can mean', ko: '내가 자꾸 내주는 쪽이라' },
  },
  learn: {
    do: { en: 'You’re the one who gets, so it’s a day for', ko: '내가 받는 쪽이라' },
    leave: { en: 'You take in a lot, and that can mean', ko: '내가 한꺼번에 많이 받는 쪽이라' },
  },
  duty: {
    do: { en: 'The day sets the rules, so it’s good for', ko: '규칙을 따르는 쪽이라' },
    leave: { en: 'The day sets the rules, and that can mean', ko: '규칙을 따르는 쪽이라' },
  },
  things: {
    do: { en: 'You’re the one in charge, so it’s a day for', ko: '내가 다스리는 쪽이라' },
    leave: { en: 'You’re in charge of it all, and that can mean', ko: '내가 다 챙겨야 해서' },
  },
}
/** 'Water makes Wood grow, and Wood is your own element. You're the one who gets, so it's a day for …' */
function knownSentence(
  topic: ThemeTopic,
  side: Side,
  e: FiveElement,
  own: FiveElement,
  what: string,
  L: AppLocale
): string {
  if (topic === 'friends') return ''
  const O = ELEMENT_WORD[own][L]
  const fact = { learn: FEEDS[e], talk: FEEDS[own], duty: HOLDS[e], things: HOLDS[own] }[topic][L]
  const role = ROLE[topic][side][L]
  return L === 'ko'
    ? `${fact}, 나는 ${O}의 날에 태어났어요. ${role} ${what} 날이에요.`
    : `${fact}, and ${O} is your own element. ${role} ${what}.`
}

/**
 * The day's element beside the reader's own one, in the table of the fold. The words point the way the
 * counted reason does: `side` is that reason's (null: too small to count), `much` says that the birth chart
 * has plenty of the element already.
 */
export function ownTie(
  topic: ThemeTopic,
  e: FiveElement,
  { side, much }: { side: Side | null; much: boolean },
  L: AppLocale
): string {
  const E = ELEMENT_WORD[e][L]
  const ko = L === 'ko'
  if (much) return ko ? `${josa(E, '이', '가')} 이미 많아요` : `has plenty of ${E} already`
  if (topic === 'friends') return ko ? '같은 오행이에요' : 'the same element'
  if (topic === 'learn') {
    if (side === 'leave') return ko ? `${josa(E, '이', '가')} 도움이 안 돼요` : `not helped by ${E}`
    return ko ? `${josa(E, '이', '가')} 키워 줘요` : `fed by ${E}`
  }
  if (topic === 'talk') return ko ? `${josa(E, '을', '를')} 키워요` : `feeds ${E}`
  if (topic === 'duty') {
    if (side === 'do') return ko ? `${josa(E, '이', '가')} 다듬어 줘요` : `kept in shape by ${E}`
    return ko ? `${josa(E, '이', '가')} 눌러요` : `held back by ${E}`
  }
  if (side === 'do') return ko ? `${josa(E, '을', '를')} 다스려요` : `in charge of ${E}`
  return ko ? `${josa(E, '을', '를')} 누르느라 힘들어요` : `has to hold back ${E}`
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
  const [w, v] = THEME[topic][side].map((x) => x[L])
  const known = knownSentence(topic, side, e, own, v, L)
  if (L === 'ko') {
    if (slow && side === 'do')
      return [
        `쉬어 가는 날이라도 ${E}의 날은 나에게 ${w} 날이에요.`,
        `더딘 날이어도, ${O}의 날에 태어난 나에게 ${E}의 날은 ${v} 날이에요.`,
        `좋은 점도 있어요. ${O}의 날에 태어난 나에게 ${E}의 날은 ${w} 날이에요.`,
      ]
    if (e === own)
      return side === 'do'
        ? [
            `나도 ${O}의 날에 태어나서, ${E}의 날은 ${w} 날이에요.`,
            `내가 태어난 날과 같은 ${E}의 날은 나와 닮은 사람, 곧 친구의 날이에요.`,
            `${O}의 날에 태어난 사람이 ${E}의 날을 만나면 ${w} 날이에요.`,
          ]
        : [
            `나도 ${O}의 날에 태어났어요. 나와 닮은 사람은 친구이면서 경쟁자이기도 해요.`,
            `내가 태어난 날과 같은 ${E}의 날은 나와 닮은 사람의 날이라, 친구도 경쟁자도 될 수 있어요.`,
            `${O}의 날에 태어난 사람이 ${E}의 날을 만나면 ${w} 날이에요.`,
          ]
    return [
      `${O}의 날에 태어난 사람에게 ${E}의 날은 ${w} 날이에요.`,
      known,
      `내가 태어난 날은 ${josa(O, '이라서', '라서')}, ${E}의 날은 ${w} 날이에요.`,
      `나에게 ${E}의 날은 ${v} 날이에요. ${O}의 날에 태어났거든요.`,
    ]
  }
  if (slow && side === 'do' && e !== own)
    return [
      `You were born on ${an(O)} day, so ${E} is good for ${v} even on a slow day.`,
      `The day is slow, but for someone born on ${an(O)} day ${E} is still good for ${w}.`,
      `One good side: with ${O} as your own element, ${E} is for ${v}.`,
    ]
  if (e === own)
    return side === 'do'
      ? [
          `You were born on ${an(O)} day too, and your own element stands for friends.`,
          `${O} is your own element. ${an(O).replace(/^a/, 'A')} day is about people like you: friends.`,
          `Your birthday and this day are both ${O}, and that is good for friends.`,
        ]
      : [
          `You were born on ${an(O)} day too. People like you can be friends, and rivals too.`,
          `${O} is your own element. ${an(O).replace(/^a/, 'A')} day is about people like you: friends, and rivals too.`,
          `Your birthday and this day are both ${O}. That brings friends, and rivals too.`,
        ]
  return side === 'do'
    ? [
        `For someone born on ${an(O)} day, ${an(E)} day is for ${w}.`,
        known,
        `You were born on ${an(O)} day, so ${E} stands for ${w}.`,
        `With ${O} as your own element, ${E} is for ${v}.`,
      ]
    : [
        `For someone born on ${an(O)} day, ${an(E)} day can mean ${w}.`,
        known,
        `You were born on ${an(O)} day, so ${E} can mean ${w}.`,
        `With ${O} as your own element, ${E} can bring ${v}.`,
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
  const [w, v] = THEME[topic][side].map((x) => x[L])
  if (L === 'ko') {
    const day = `${E}의 날이에요.`
    if (e === own)
      return side === 'do'
        ? [
            `${day} 나도 ${O}의 날에 태어나서, ${w} 날이에요.`,
            `${day} 내가 태어난 날과 같아서, 나와 닮은 친구의 날이에요.`,
          ]
        : [`${day} 내가 태어난 날과 같아서, 친구도 경쟁자도 되기 쉬운 날이에요.`]
    return [
      `${day} ${O}의 날에 태어난 사람에게는 ${w} 날이에요.`,
      `${day} ${O}의 날에 태어난 나에게는 ${v} 날이에요.`,
    ]
  }
  const day = `It’s ${an(E)} day`
  if (e === own)
    return side === 'do'
      ? [
          `${day}. You were born on one too, and your own element stands for friends.`,
          `${day}, like the day you were born, and that makes it a day for friends.`,
        ]
      : [`${day}, like the day you were born. That brings friends, and rivals too.`]
  const is = side === 'do' ? 'that’s a day for' : 'that can mean'
  return [
    `${day}. For ${an(O)} birthday, ${is} ${w}.`,
    `${day}, and for ${an(O)} birthday ${is} ${v}.`,
  ]
}

// ── Elements: why the day is good or slow ───────────────────────────

/** What the element sentences count in the birth chart. */
export interface Balance {
  /** Element of the birthday, null when the birth hour could change it. */
  own: FiveElement | null
  helps: readonly FiveElement[]
  avoid: readonly FiveElement[]
  /**
   * Parts of the chart (two for each pillar), how many of them are elements to avoid, and which of those
   * elements the chart really has: "you don't need more Metal" is nonsense for a chart without Metal.
   */
  total: number
  heavy: number
  much: readonly FiveElement[]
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

/** How many of the same element make "plenty": more than its fair share of eight. */
const PLENTY = 3

/** Why the day's element makes the day good. Empty when it is not one that helps: then it is no reason. */
export function elementLifts(e: FiveElement, c: Balance, L: AppLocale): string[] {
  if (!c.stable || !c.helps.includes(e)) return []
  const E = ELEMENT_WORD[e][L]
  const ko = L === 'ko'
  const out: string[] = []
  const much = c.much.map((x) => ELEMENT_WORD[x][L])
  const n = c.count(e)
  const most = c.helps[0] === e
  if (isHeavy(c))
    out.push(
      ko
        ? `내 사주 ${c.total}글자 가운데 ${c.heavy}개가 ${josa(listKo(much, 'or'), '이라서', '라서')}, ${josa(E, '이', '가')} 균형을 잡아 줘요.`
        : `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(much, 'or')}, and ${E} balances them.`
    )
  if (n < 2)
    out.push(
      ko
        ? `내 사주 ${c.total}글자에 ${josa(E, '이', '가')} ${n ? '하나뿐이라서' : '하나도 없어서'}, ${E}의 날이 도움이 돼요.`
        : `${n ? 'Only 1' : 'None'} of the ${c.total} parts of your birth chart is ${E}, so ${an(E)} day helps.`
    )
  out.push(
    ko
      ? most
        ? `${josa(E, '은', '는')} 내 사주에 가장 도움이 돼요.`
        : `내 사주에는 ${josa(E, '이', '가')} 두 번째로 잘 맞아요.`
      : `${E} is the ${most ? '' : 'second-'}best element for your birth chart.`
  )
  if (isHeavy(c))
    out.push(
      ko
        ? `내 사주는 ${share(c).ko} ${josa(listKo(much, 'or'), '이에요', '예요')}. ${josa(E, '이', '가')} 그걸 고르게 해 줘요.`
        : `${share(c).en} of your birth chart is ${listEn(much, 'or')}, and ${E} evens that out.`
    )
  if (n < 2)
    out.push(
      ko
        ? `이날은 내 사주에 ${n ? '모자란' : '없는'} ${josa(E, '을', '를')} 채워 줘요.`
        : `The day brings the ${E} your birth chart ${n ? 'has little of' : 'doesn’t have'}.`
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
  else
    out.push(
      ko
        ? `나에게 가장 잘 맞는 날이 ${E}의 날이에요.`
        : `${E} days suit you best, and this is one of them.`
    )
  return out
}

/** Things people know: why an element is hard work, or takes something, when the birthday is this one. */
const WORKS: Known = {
  목: { en: 'breaking up Earth', ko: '흙을 파고드는' },
  화: { en: 'melting Metal', ko: '쇠를 녹이는' },
  토: { en: 'damming up Water', ko: '물을 막는' },
  금: { en: 'cutting Wood', ko: '나무를 베는' },
  수: { en: 'putting out Fire', ko: '불을 끄는' },
}
const TAKES: Known = {
  목: { en: 'Fire burns Wood', ko: '불은 나무를 태우는데' },
  화: { en: 'Earth smothers Fire', ko: '흙은 불을 덮는데' },
  토: { en: 'Metal is dug out of Earth', ko: '쇠는 흙에서 캐내는데' },
  금: { en: 'Water makes Metal rust', ko: '물은 쇠를 녹슬게 하는데' },
  수: { en: 'Wood drinks up Water', ko: '나무는 물을 빨아들이는데' },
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
  // "One more is too much" only of an element the chart has.
  if (c.stable && c.much.includes(e) && isHeavy(c)) {
    const much = c.much.map((x) => ELEMENT_WORD[x][L])
    return ko
      ? [
          `내 사주 ${c.total}글자 가운데 벌써 ${c.heavy}개가 ${josa(listKo(much, 'or'), '이라서', '라서')}, ${E}의 날이 하나 더 오면 넘쳐요.`,
          `내 사주는 ${share(c).ko} ${josa(listKo(much, 'or'), '이라서', '라서')}, ${josa(E, '이', '가')} 더 필요하지 않아요.`,
          `${josa(E, '을', '를')} 더하면 넘쳐요. 내 사주 ${c.total}글자 가운데 ${c.heavy}개가 벌써 ${josa(listKo(much, 'or'), '이에요', '예요')}.`,
        ]
      : [
          `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(much, 'or')} already, so one more ${E} day is too much.`,
          `${share(c).en} of your birth chart is ${listEn(much, 'or')}, so you don’t need more ${E}.`,
          `More ${E} is too much: ${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(much, 'or')} already.`,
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
  if (c.own && topic === 'things')
    return ko
      ? [
          `나는 ${own}의 날에 태어났는데, ${WORKS[c.own].ko} 일은 ${own}에게도 힘들어요.`,
          `${WORKS[c.own].ko} 일은 ${own}에게도 힘든데, 내가 태어난 날이 ${josa(own as string, '이에요', '예요')}.`,
        ]
      : [
          `You were born on ${an(own as string)} day, and ${WORKS[c.own].en} is hard work for ${own}.`,
          `${cap(WORKS[c.own].en)} is hard work for ${own}, and ${own} is your own element.`,
        ]
  if (c.own && topic === 'talk')
    return ko
      ? [
          `${TAKES[c.own].ko}, 나는 ${own}의 날에 태어났어요. 힘을 많이 쓰는 날이에요.`,
          `나는 ${own}의 날에 태어나서, ${E}의 날에는 힘을 많이 쓰게 돼요.`,
        ]
      : [
          `${TAKES[c.own].en}, and you were born on ${an(own as string)} day. It’s a tiring day for you.`,
          `${own} is your own element, and ${TAKES[c.own].en}. That makes it a tiring day.`,
        ]
  if (!c.stable) return []
  const n = c.own ? c.count(c.own) : 0
  if (c.own && n >= PLENTY && (topic === 'learn' || topic === 'friends'))
    return topic === 'friends'
      ? ko
        ? [`내 사주 ${c.total}글자 가운데 ${n}개가 벌써 ${josa(own as string, '이에요', '예요')}.`]
        : [`${n} of the ${c.total} parts of your birth chart are ${own} already.`]
      : ko
        ? [
            `${FEEDS[e].ko}, ${josa(own as string, '은', '는')} 내 사주에 벌써 ${n}개나 있어요. 더 필요하지 않아요.`,
          ]
        : [
            `${FEEDS[e].en}, and ${n} of the ${c.total} parts of your birth chart are ${own} already.`,
          ]
  if (c.much.includes(e))
    return ko
      ? [
          `내 사주에는 ${josa(E, '이', '가')} 벌써 있어서, 더 필요하지 않아요.`,
          `${josa(E, '은', '는')} 내 사주에 이미 있어요. 더 와도 도움이 안 돼요.`,
        ]
      : [
          `Your birth chart has ${E} already and doesn’t need more.`,
          `There’s ${E} in your birth chart already, and more of it doesn’t help.`,
        ]
  // Nothing else to say: the rule the page has just told, turned around.
  const best = ko
    ? listKo(
        c.helps.map((x) => ELEMENT_WORD[x].ko),
        'and'
      )
    : listEn(
        c.helps.map((x) => ELEMENT_WORD[x].en),
        'and'
      )
  return ko
    ? [`나에게는 ${best}의 날이 가장 잘 맞는데, 이날은 ${E}의 날이에요.`]
    : [`${best} days suit you best, and this is ${an(E)} day.`]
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
  topic: ThemeTopic | undefined,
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
  if (c.much.includes(e))
    return L === 'ko'
      ? [`${josa(E, '은', '는')} 나에게 더 필요하지 않고, ${second}`]
      : [`You don’t need more ${E}, and ${second}`]
  if (topic !== 'duty' || !c.own) return []
  return L === 'ko'
    ? [`${CONTROL[e].koAnd} 나는 ${ELEMENT_WORD[c.own].ko}의 날에 태어났고, ${second}`]
    : [`${CONTROL[e].en}, your own element, and ${second}`]
}

/** The one best day of a month: the element and the second reason in one sentence. */
export function bestSentence(
  e: FiveElement,
  c: Balance,
  second: string,
  onlyIn: string | null,
  L: AppLocale
): string {
  const [said] = elementAnd(e, 'do', undefined, c, second, L)
  if (!onlyIn) return said
  return L === 'ko'
    ? `${said} ${onlyIn}의 좋은 날 가운데 둘 다인 날은 이날뿐이에요.`
    : `${said} No other good day in ${onlyIn} has both.`
}

/** What sets the best day apart when no two reasons do: the next one is close, or the reasons are counted. */
export type BestBy =
  | { by: 'little'; next: string }
  | { by: 'most'; count: number }
  | { by: 'least' }
export function winsSentence(w: BestBy, month: string, L: AppLocale): string {
  if (w.by === 'little')
    return L === 'ko'
      ? `아주 조금 앞선 날이라, ${w.next}도 거의 그만큼 좋아요.`
      : `It wins by a little: ${w.next} is almost as good.`
  if (w.by === 'most')
    return L === 'ko'
      ? `좋은 이유가 ${w.count}가지로, ${month}에서 가장 많아요.`
      : `${w.count} things speak for it, more than on any other day in ${month}.`
  return L === 'ko'
    ? `${month}의 좋은 날 가운데 걸리는 게 가장 적어요.`
    : `Of all the good days in ${month}, it has the least against it.`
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
