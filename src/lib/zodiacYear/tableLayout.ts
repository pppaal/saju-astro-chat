/**
 * Where the twelve sit: four above the table, four below, two at each side, everybody turned to the middle. Old Korean and
 * Chinese charts lay the twelve out the same way, the Horse (south) at the top. The page and the picture share it.
 */
import type { YearAnimal } from './types'

export const TABLE_COLUMNS = 4
export const TABLE_ROWS = 4

/** The preview picture in a chat. */
export const PICTURE_SIZE = { width: 1200, height: 630 } as const

/** [column, row], counted from 0 at the top left. */
export const TABLE_PLACES: Record<YearAnimal, readonly [number, number]> = {
  snake: [0, 0],
  horse: [1, 0],
  goat: [2, 0],
  monkey: [3, 0],
  rooster: [3, 1],
  dog: [3, 2],
  pig: [3, 3],
  rat: [2, 3],
  ox: [1, 3],
  tiger: [0, 3],
  rabbit: [0, 2],
  dragon: [0, 1],
}

/** Every drawing looks to the left. On the left side of the table it is turned round, to look at the others. */
export function looksRight(animal: YearAnimal): boolean {
  return TABLE_PLACES[animal][0] < TABLE_COLUMNS / 2
}
