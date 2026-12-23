/** The two letters of a calendar day. */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { ANIMAL_OF_BRANCH, elementOfStem, type Animal, type SajuElement } from '../facts/letters'
import type { IsoDate } from '../types'

export interface DayLetters {
  date: IsoDate
  stem: string
  branch: string
  element: SajuElement
  animal: Animal
}

export function lettersOf(date: IsoDate): DayLetters {
  const { stem, branch } = dayPillarOf(date)
  return { date, stem, branch, element: elementOfStem(stem), animal: ANIMAL_OF_BRANCH[branch] }
}
