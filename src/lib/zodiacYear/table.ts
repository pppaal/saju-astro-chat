/**
 * The table of twelve: who sits there, how it stands in the address, and the words that go with it.
 *
 * The address is the whole memory (/korean-zodiac/table/ox-rabbit-rabbit): animals only, in wheel order, twelve people at
 * most. No names, no years, no birthdays, no database. Small enough for the browser.
 */
import { ANIMAL_NAMES, PLURALS, byWheel, isYearAnimal, withArticle } from './animals'
import { TABLE_PATH } from './paths'
import { TABLE_MAX_SEATS, YEAR_ANIMALS, type Localized, type YearAnimal } from './types'

export type Seats = readonly YearAnimal[]

// ── The address ──

/** Null for everything we don't write ourselves: other words, another order, more than twelve people. */
export function readSeats(slug: string): YearAnimal[] | null {
  const words = slug.split('-')
  if (words.length > TABLE_MAX_SEATS || !words.every(isYearAnimal)) return null
  const seats = [...words].sort(byWheel)
  return seats.join('-') === slug ? seats : null
}

export function tablePath(seats: Seats): string {
  return seats.length > 0 ? `${TABLE_PATH}/${[...seats].sort(byWheel).join('-')}` : TABLE_PATH
}

/** The other way round. Null when the address is no table of ours. */
export function seatsOfPath(pathname: string): YearAnimal[] | null {
  if (pathname === TABLE_PATH) return []
  if (!pathname.startsWith(`${TABLE_PATH}/`)) return null
  return readSeats(pathname.slice(TABLE_PATH.length + 1))
}

/** The picture of a table, for the preview in a chat. Raise the number when the drawing changes: it is kept for a year. */
export function picturePath(seats: Seats): string {
  return `${tablePath(seats)}/picture?v=1`
}

// ── Who is there ──

export function isFull(seats: Seats): boolean {
  return seats.length >= TABLE_MAX_SEATS
}

export function takeSeat(seats: Seats, animal: YearAnimal): YearAnimal[] {
  return isFull(seats) ? [...seats] : [...seats, animal].sort(byWheel)
}

/** One person gets up again. */
export function leaveSeat(seats: Seats, animal: YearAnimal): YearAnimal[] {
  const place = seats.indexOf(animal)
  return seats.filter((_, i) => i !== place)
}

export function peopleOf(seats: Seats, animal: YearAnimal): number {
  return seats.filter((one) => one === animal).length
}

/** The different animals at the table, in wheel order. */
export function kindsOf(seats: Seats): YearAnimal[] {
  return YEAR_ANIMALS.filter((animal) => seats.includes(animal))
}

// ── Words ──

const NUMBERS = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
]
const NUMBERS_KO = [
  '',
  '하나',
  '둘',
  '셋',
  '넷',
  '다섯',
  '여섯',
  '일곱',
  '여덟',
  '아홉',
  '열',
  '열하나',
  '열둘',
]

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** "an Ox, two Rabbits and a Snake", "소띠, 토끼띠 둘, 뱀띠". */
export function guestList(seats: Seats): Localized {
  const guests = kindsOf(seats).map((animal) => ({ animal, people: peopleOf(seats, animal) }))
  const en = guests.map(({ animal, people }) =>
    people > 1 ? `${NUMBERS[people]} ${PLURALS[animal]}` : withArticle(animal)
  )
  return {
    en: en.length > 1 ? `${en.slice(0, -1).join(', ')} and ${en[en.length - 1]}` : (en[0] ?? ''),
    ko: guests
      .map(({ animal, people }) =>
        people > 1 ? `${ANIMAL_NAMES[animal].ko} ${NUMBERS_KO[people]}` : ANIMAL_NAMES[animal].ko
      )
      .join(', '),
  }
}

/** The first half of the message. */
export function tableNews(seats: Seats): Localized {
  const kinds = kindsOf(seats)
  const [first] = kinds
  if (kinds.length === YEAR_ANIMALS.length)
    return {
      en: 'All 12 zodiac animals are at this table.',
      ko: '열두 띠가 모두 이 자리에 모였어요.',
    }
  if (kinds.length === 1 && seats.length === 1)
    return { en: `I’m the ${ANIMAL_NAMES[first].en}.`, ko: `저는 ${ANIMAL_NAMES[first].ko}예요.` }
  if (kinds.length === 1)
    return {
      en: `${capital(NUMBERS[seats.length])} of us are ${PLURALS[first]}.`,
      ko: `우리 중 ${NUMBERS_KO[seats.length]}은 ${ANIMAL_NAMES[first].ko}예요.`,
    }
  return {
    en: `We have ${kinds.length} of the 12 zodiac animals.`,
    ko: `열두 띠 중에 ${kinds.length}가지가 모였어요.`,
  }
}

export const TABLE_QUESTION: Localized = { en: 'Which one are you?', ko: '무슨 띠예요?' }

/**
 * On the table top, on the page and in the picture. Few words in two short lines, because the twelve animals stand around
 * it and a chat shows the picture small.
 */
export function topWords(seats: Seats): {
  big: Record<keyof Localized, readonly [string, string]>
  small: Localized
} {
  const kinds = kindsOf(seats).length
  if (kinds === YEAR_ANIMALS.length)
    return {
      big: { en: ['All twelve', 'are here.'], ko: ['열두 띠가', '다 모였어요.'] },
      small: { en: 'The whole zodiac.', ko: '한 바퀴를 채웠어요.' },
    }
  const big = { en: ['Which one', 'are you?'], ko: ['무슨', '띠예요?'] } as const
  if (kinds === 0) return { big, small: { en: 'One of these is yours.', ko: '이 중 하나예요.' } }
  if (kinds === 1) return { big, small: tableNews(seats) }
  return { big, small: { en: `We have ${kinds} of the 12.`, ko: `열둘 중에 ${kinds}가지예요.` } }
}

/** The message somebody sends to people who have no seat yet. With all twelve there is nothing left to ask. */
export function inviteText(seats: Seats): Localized {
  const news = tableNews(seats)
  if (kindsOf(seats).length === YEAR_ANIMALS.length) return news
  return { en: `${news.en} ${TABLE_QUESTION.en}`, ko: `${news.ko} ${TABLE_QUESTION.ko}` }
}

/** The message back to whoever asked. */
export function answerText(seats: Seats, me: YearAnimal): Localized {
  const kinds = kindsOf(seats).length
  if (kinds === YEAR_ANIMALS.length)
    return {
      en: `I’m the ${ANIMAL_NAMES[me].en}. Now all 12 zodiac animals are at our table.`,
      ko: `저는 ${ANIMAL_NAMES[me].ko}예요. 이제 열두 띠가 모두 모였어요.`,
    }
  if (kinds === 1)
    return {
      en: `I’m the ${ANIMAL_NAMES[me].en} too.`,
      ko: `저도 ${ANIMAL_NAMES[me].ko}예요.`,
    }
  return {
    en: `I’m the ${ANIMAL_NAMES[me].en}. That makes ${kinds} of the 12 zodiac animals.`,
    ko: `저는 ${ANIMAL_NAMES[me].ko}예요. 이제 열두 띠 중에 ${kinds}가지예요.`,
  }
}
