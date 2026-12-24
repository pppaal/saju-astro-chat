/** What the sentences call the two people, and in which order they stand. */
import type { Bi, CoupleKind, CouplePersonInput, Who } from './types'
import { PICTURE_NAME, PICTURE_OF_STEM, ANIMAL_OF_BRANCH, PICTURES } from './facts/letters'
import type { PersonFacts, Pillar } from './facts/person'

export interface Seated {
  input: CouplePersonInput
  facts: PersonFacts
  /** The typed name without spaces around it, or null. */
  name: string | null
}

const nameOf = (input: CouplePersonInput) => input.name?.trim().replace(/\s+/g, ' ') || null

/**
 * The older one first, so it doesn't matter who was typed first. On the same date the earlier time,
 * then the picture, then the name. With a crush the visitor stays first, because the text speaks to
 * the visitor.
 */
export function seatPeople(
  kind: CoupleKind,
  people: [CouplePersonInput, CouplePersonInput],
  facts: [PersonFacts, PersonFacts]
): { seats: [Seated, Seated]; you: Who } {
  const visitor: Seated = { input: people[0], facts: facts[0], name: nameOf(people[0]) }
  const other: Seated = { input: people[1], facts: facts[1], name: nameOf(people[1]) }
  if (kind === 'crush') return { seats: [visitor, other], you: 0 }
  const rank = ({ facts: f, name }: Seated) =>
    [
      f.birthDate,
      f.birthTime ?? '99:99',
      String(PICTURES.indexOf(f.picture)),
      f.longitude.toFixed(2).padStart(8, '0'),
      name ?? '',
    ].join('|')
  return rank(visitor) <= rank(other)
    ? { seats: [visitor, other], you: 0 }
    : { seats: [other, visitor], you: 1 }
}

const korean = (name: string) => (name.endsWith('님') ? name : `${name} 님`)

/** Tells two people apart who would be called the same. */
const APART = {
  byAge: [
    { en: 'the older', ko: '먼저 태어난' },
    { en: 'the younger', ko: '나중에 태어난' },
  ],
  sameDate: [
    { en: 'the first', ko: '첫 번째' },
    { en: 'the second', ko: '두 번째' },
  ],
} as const
/** Two people without a name and with one picture: "the older one" and "the younger one". */
const SOMEBODY: Bi = { en: 'one', ko: '분' }

type Named = Pick<Seated, 'facts' | 'name'>

/** The typed name, else the picture of the birth day: "the Mountain", 산 님. */
export function labelsOf([a, b]: readonly [Named, Named]): [Bi, Bi] {
  const picture = (seat: Named) => PICTURE_NAME[seat.facts.picture]
  const plain = (seat: Named): Bi =>
    seat.name
      ? { en: seat.name, ko: korean(seat.name) }
      : { en: picture(seat).en, ko: korean(picture(seat).ko) }
  const [x, y] = [plain(a), plain(b)]
  if (x.en.toLowerCase() !== y.en.toLowerCase()) return [x, y]

  if (a.name && picture(a) !== picture(b)) {
    return [a, b].map((seat) => ({
      en: `${seat.name} ${picture(seat).en}`,
      ko: korean(`${picture(seat).ko} ${seat.name}`),
    })) as [Bi, Bi]
  }
  const words = a.facts.birthDate === b.facts.birthDate ? APART.sameDate : APART.byAge
  const [first, second] = a.facts.birthDate <= b.facts.birthDate ? words : [words[1], words[0]]
  const what = a.name ? x : SOMEBODY
  return [
    { en: `${first.en} ${what.en}`, ko: `${first.ko} ${what.ko}` },
    { en: `${second.en} ${what.en}`, ko: `${second.ko} ${what.ko}` },
  ]
}

const STEMS = Object.keys(PICTURE_OF_STEM)
const BRANCHES = Object.keys(ANIMAL_OF_BRANCH)

/** Place of a day in the cycle of sixty, 0 to 59. */
export const cycleIndex = ({ stem, branch }: Pillar) =>
  (((6 * STEMS.indexOf(stem) - 5 * BRANCHES.indexOf(branch)) % 60) + 60) % 60

/**
 * Which wording of a row a pair gets. From the two birth days only, so it is the same every time and
 * for either order.
 */
export const turnOf = (a: PersonFacts, b: PersonFacts) => cycleIndex(a.day) + cycleIndex(b.day)

/**
 * Which of `versions` wordings a line about one person gets. From that person's own birth day alone:
 * so Dana reads the same line about Dana in each of her reports, and most of her friends get another
 * one. An animal is every twelfth day, so a table by day animal counts in steps of twelve. For any
 * other part of a day there is turnAmong.
 */
export const turnOfPerson = ({ day }: PersonFacts, versions: number, step: 1 | 12 = 1) =>
  Math.floor(cycleIndex(day) / step) % versions

const SIXTY = Array.from(
  { length: 60 },
  (_, n): Pillar => ({ stem: STEMS[n % 10], branch: BRANCHES[n % 12] })
)

/**
 * Number of a day among those of the sixty that are of the same kind. A table by that kind gets its
 * wordings equally often this way: counted straight from the cycle, half of them never came up.
 */
export function turnAmong(day: Pillar, kindOf: (one: Pillar) => string): number {
  const kind = kindOf(day)
  return SIXTY.slice(0, cycleIndex(day)).filter((one) => kindOf(one) === kind).length
}
