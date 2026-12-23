/** Which animal is somebody? Runs in the browser, so the birthday never leaves the phone. */
import { animalOfYear } from './animals'
import type { AnimalCheck, YearBorder } from './types'

export interface Birthday {
  year: number
  /** 'MM-DD'. Only January and February can change the answer. */
  monthDay?: string
}

/**
 * The animal by a plain list of years, by the lunar calendar in China and in Korea, and by saju.
 * `borders` comes from the server: yearBorders() in facts.ts. Null when the year isn't in that table.
 */
export function checkAnimal(
  { year, monthDay }: Birthday,
  borders: readonly YearBorder[]
): AnimalCheck | null {
  const border = borders.find((one) => one.year === year)
  if (!border) return null
  const plain = animalOfYear(year)
  const before = animalOfYear(year - 1)
  const since = (start: string) => (monthDay && monthDay < start ? before : plain)
  const hourDecides =
    monthDay !== undefined && [border.ipchun, border.ipchunWest].includes(monthDay)
  return {
    plain,
    china: since(border.china),
    korea: since(border.korea),
    saju: hourDecides ? plain : since(border.ipchun),
    needsDay: !monthDay,
    hourDecides,
  }
}
