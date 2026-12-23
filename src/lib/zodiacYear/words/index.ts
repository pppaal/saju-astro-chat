/** The hand-written half of the pages, by year. A year is shown only once all of its words are here (yearFor.ts). */
import type { AnimalYearWords, Day, HubWords, YearAnimal } from '../types'
import { dog } from './2027/dog'
import { dragon } from './2027/dragon'
import { goat } from './2027/goat'
import { horse } from './2027/horse'
import { hub } from './2027/hub'
import { monkey } from './2027/monkey'
import { ox } from './2027/ox'
import { pig } from './2027/pig'
import { rabbit } from './2027/rabbit'
import { rat } from './2027/rat'
import { rooster } from './2027/rooster'
import { snake } from './2027/snake'
import { tiger } from './2027/tiger'

interface YearWords {
  /**
   * True days, set by hand, because search engines read them. `published`: the day these pages went online.
   * `checked`: the last day somebody changed them or checked every date again, never earlier than `published`.
   */
  published: Day
  checked: Day
  hub: HubWords
  animals: Record<YearAnimal, AnimalYearWords>
}

export const WORDS = {
  2027: {
    published: '2026-12-23',
    checked: '2026-12-23',
    hub,
    animals: {
      rat,
      ox,
      tiger,
      rabbit,
      dragon,
      snake,
      horse,
      goat,
      monkey,
      rooster,
      dog,
      pig,
    },
  },
} satisfies Record<number, YearWords>

export type WordYear = keyof typeof WORDS
