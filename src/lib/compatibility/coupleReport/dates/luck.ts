/** How the two letters of a month or a day sit with one person, by the engine's own tables. */
import {
  areaTouches,
  judgeLuckRelations,
  type AreaMark,
  type LuckTone,
} from '@/lib/destiny/monthJudgment'
import type { Area } from '@/lib/destiny/yearReport/areas'
import { detectLuckRelationsAll } from '@/lib/saju/currentUnse'
import { animalTie, type AnimalTie } from '../facts/letters'
import type { PersonFacts, Pillar } from '../facts/person'

export interface Luck {
  /** supportive, steady, mixed or pressing, as everywhere on the site. */
  tone: LuckTone
  /** The animal of the time against the animal of the birth day. */
  tie: AnimalTie
  /** The side of the chart that stands for love and people. */
  people: 'warm' | 'rubs' | null
  /** Our rule, one number for sorting: helps 2, steady 1, mixed 0, presses -2, and the two above. */
  points: number
}

const TONE_POINTS: Record<LuckTone, number> = { supportive: 2, steady: 1, mixed: 0, pressing: -2 }

function relationsOf({ year, month, day, hour }: PersonFacts, time: Pillar) {
  const birth = { year, month, day, time: hour }
  return detectLuckRelationsAll(birth, time.stem, time.branch, { includeHour: hour !== null })
}

/** Sides of life the letters of a day touch, and whether kindly. */
export function areasOf(person: PersonFacts, time: Pillar): { warm: Area[]; rubs: Area[] } {
  const touches = Object.entries(areaTouches(relationsOf(person, time)))
  const marked = (mark: AreaMark) =>
    touches.filter(([, touch]) => touch.mark === mark).map(([area]) => area as Area)
  return { warm: marked('warmth'), rubs: marked('friction') }
}

export function luckOf(person: PersonFacts, time: Pillar): Luck {
  const { day } = person
  const relations = relationsOf(person, time)
  const { tone } = judgeLuckRelations(relations, 'en')
  const mark = areaTouches(relations).people?.mark
  const people = mark === 'warmth' ? 'warm' : mark === 'friction' ? 'rubs' : null
  const tie = animalTie(time.branch, day.branch)
  const points =
    TONE_POINTS[tone] +
    (tie === 'partner' || tie === 'team' ? 2 : tie === 'across' ? -3 : 0) +
    (people === 'warm' ? 1 : people === 'rubs' ? -1 : 0)
  return { tone, tie, people, points }
}
