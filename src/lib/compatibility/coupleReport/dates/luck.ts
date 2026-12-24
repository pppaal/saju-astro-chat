/** How the two letters of a month or a day sit with one person. */
import type { Area } from '@/lib/destiny/yearReport/areas'
import { detectLuckRelationsAll } from '@/lib/saju/currentUnse'
import { animalTie, type AnimalTie } from '../facts/letters'
import type { PersonFacts, Pillar } from '../facts/person'
import { sidesOf, toneOf, type Side, type Tone } from './pull'

export interface Luck {
  tone: Tone
  /** The animal of the time against the animal of the birth day. */
  tie: AnimalTie
  /** The side of the chart that stands for love and people. */
  people: Side | null
  /** Our rule, one number for sorting: helps 2, steady 1, mixed 0, presses -2, and the two above. */
  points: number
}

const TONE_POINTS: Record<Tone, number> = { supportive: 2, steady: 1, mixed: 0, pressing: -2 }

function relationsOf({ year, month, day, hour }: PersonFacts, time: Pillar) {
  const birth = { year, month, day, time: hour }
  return detectLuckRelationsAll(birth, time.stem, time.branch, { includeHour: hour !== null })
}

/** Sides of life the letters of a day touch, and whether kindly. */
export function areasOf(person: PersonFacts, time: Pillar): { warm: Area[]; rubs: Area[] } {
  const sides = Object.entries(sidesOf(relationsOf(person, time)))
  const marked = (side: Side) => sides.filter(([, s]) => s === side).map(([area]) => area as Area)
  return { warm: marked('warm'), rubs: marked('rubs') }
}

export function luckOf(person: PersonFacts, time: Pillar): Luck {
  const { day } = person
  const relations = relationsOf(person, time)
  const tone = toneOf(relations)
  const people = sidesOf(relations).people ?? null
  const tie = animalTie(time.branch, day.branch)
  const points =
    TONE_POINTS[tone] +
    (tie === 'partner' || tie === 'team' ? 2 : tie === 'across' ? -3 : 0) +
    (people === 'warm' ? 1 : people === 'rubs' ? -1 : 0)
  return { tone, tie, people, points }
}
