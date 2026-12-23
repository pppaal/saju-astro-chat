/** The two people as every part of the report sees them. Read once, then only looked at. */
import { anyUnder18, isUnder18 } from '../../minors'
import { readPerson, type PersonFacts } from '../facts/person'
import { labelsOf, seatPeople, turnOf } from '../labels'
import { decidesOf, MOVES_FIRST, type Decides, type Mover } from '../text/decides'
import type { Row, Holes } from '../text/fill'
import type {
  Bi,
  CoupleForm,
  CoupleKind,
  CoupleReportInput,
  CoupleReportOptions,
  Who,
} from '../types'

/** Whom the sentences speak to. `young`: somebody is under 18, whatever was tapped. */
export type Voice = 'dating' | 'married' | 'crush' | 'friends' | 'young'

export interface Couple {
  kind: CoupleKind
  form: CoupleForm
  voice: Voice
  under18: boolean
  /** Which of the two is under 18. */
  minors: readonly [boolean, boolean]
  people: readonly [PersonFacts, PersonFacts]
  names: readonly [string | null, string | null]
  labels: readonly [Bi, Bi]
  you: Who
  turn: number
  /** The row of the who-decides table, and which of the two is {A} and {B} in it. */
  decides: { key: string; row: Decides; A: Who; B: Who; mover: Mover }
}

export const otherOf = (who: Who): Who => (who === 0 ? 1 : 0)

/** An adult who taps "dating", "married" or "a crush" about somebody under 18 gets no report. */
export function isRefused(input: CoupleReportInput, options: CoupleReportOptions): boolean {
  if (input.kind === 'friends') return false
  const young = input.people.map(({ birthDate }) => isUnder18(birthDate, options))
  return young[0] !== young[1]
}

export function readCouple(input: CoupleReportInput, options: CoupleReportOptions): Couple {
  const under18 = anyUnder18(
    input.people.map(({ birthDate }) => birthDate),
    options
  )
  const kind = under18 ? 'friends' : input.kind
  const facts = input.people.map((person) => readPerson(person, options)) as [
    PersonFacts,
    PersonFacts,
  ]
  const { seats, you } = seatPeople(kind, input.people, facts)
  const people = [seats[0].facts, seats[1].facts] as const
  const isMinor = ({ birthDate }: PersonFacts) => isUnder18(birthDate, options)
  const decides = decidesOf(people[0].picture, people[1].picture)
  return {
    kind,
    form: kind === 'friends' ? 'friends' : kind === 'crush' ? 'crush' : 'couple',
    voice: under18 ? 'young' : kind,
    under18,
    minors: [isMinor(people[0]), isMinor(people[1])],
    people,
    names: [seats[0].name, seats[1].name],
    labels: labelsOf(seats),
    you,
    turn: turnOf(people[0], people[1]),
    decides: {
      key: decides.key,
      row: decides.text,
      A: decides.swapped ? 1 : 0,
      B: decides.swapped ? 0 : 1,
      mover: MOVES_FIRST[decides.key],
    },
  }
}

/** The same two people for everybody else's eyes: the second one is only "the Mountain". */
export function withoutSecondName(couple: Couple): Couple {
  const [first, second] = couple.people
  const [name] = couple.names
  const labels = labelsOf([
    { facts: first, name },
    { facts: second, name: null },
  ])
  return { ...couple, names: [name, null], labels }
}

/** Names for the holes of a row: hold(couple, { A: 1, B: 0 }). */
export const hold = (couple: Couple, who: Record<string, Who>): Holes =>
  Object.fromEntries(Object.entries(who).map(([hole, person]) => [hole, couple.labels[person]]))

/** One scene in up to four wordings. */
export interface Versions<T = Row> {
  any: T
  married?: T
  friends?: T
  young?: T
}

export function versionFor<T>(voice: Voice, { any, married, friends, young }: Versions<T>): T {
  if (voice === 'young') return young ?? friends ?? any
  if (voice === 'friends') return friends ?? any
  return (voice === 'married' ? married : undefined) ?? any
}
