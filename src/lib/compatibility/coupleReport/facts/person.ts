/**
 * Everything the couple report knows about one person, from the two engines and nothing else.
 *
 * No clock is read here. Gender is never asked, so nothing that needs it is used. (The saju engine
 * wants one for the ten-year cycles, which this report does not read.)
 */
import { collectSajuFacts } from '@/lib/destiny/sajuFacts'
import { BRANCH_EL, BRANCH_MAIN_STEM, STEM_EL } from '../../sajuSynastryData'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import type { YongsinResult } from '@/lib/saju/yongsin'
import type { CouplePersonInput, DayPicture } from '../types'
import { ANIMAL_OF_BRANCH, PICTURE_OF_STEM, rubs, type Animal, type SajuElement } from './letters'
import { readSky, type Sky } from './sky'

export interface Pillar {
  stem: string
  branch: string
}

export interface PersonFacts {
  birthDate: string
  birthTime: string | null
  /** Zone of the birth place, or the visitor's when no city was given. */
  zone: string
  latitude: number
  longitude: number
  timeKnown: boolean
  placeKnown: boolean
  year: Pillar
  month: Pillar
  day: Pillar
  /** Null without a birth time. */
  hour: Pillar | null
  /** The letters we read, day letter included: eight, or six without a birth time. */
  pillars: Pillar[]
  /** Letters hidden inside each animal, in the same order as `pillars`. */
  hidden: string[][]
  picture: DayPicture
  animal: Animal
  yearAnimal: Animal
  /** How many of the letters belong to each element. Complete only with a birth time. */
  elements: Record<SajuElement, number>
  /** The element that helps this chart most. Null without a birth time. */
  helpful: SajuElement | null
  /** What our calendar counts for and against this person. Both empty without a birth time. */
  helps: readonly SajuElement[]
  presses: readonly SajuElement[]
  sky: Sky
}

const zero = (): Record<SajuElement, number> => ({ 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 })

export function readPerson(
  input: CouplePersonInput,
  options: { now: Date; timeZone: string }
): PersonFacts {
  const birthTime = input.birthTime || null
  const zone = input.place?.timeZone ?? options.timeZone
  const latitude = input.place?.latitude ?? defaultLatitudeFor(zone)
  const longitude = input.place?.longitude ?? defaultLongitudeFor(zone)
  const timeKnown = birthTime !== null
  const placeKnown = Boolean(input.place)

  const saju = collectSajuFacts({
    birthDate: input.birthDate,
    birthTime: birthTime ?? '',
    birthTimeUnknown: !timeKnown,
    gender: 'female',
    timezone: zone,
    longitude,
    now: options.now,
  })
  const read = [saju.pillars.year, saju.pillars.month, saju.pillars.day, saju.pillars.time].filter(
    (pillar) => pillar !== null
  )
  const pillars = read.map(({ stem, branch }) => ({ stem, branch }))
  const [year, month, day] = pillars
  const elements = zero()
  for (const { stem, branch } of pillars) {
    elements[STEM_EL[stem] as SajuElement] += 1
    elements[BRANCH_EL[branch] as SajuElement] += 1
  }

  const [y, m, d] = input.birthDate.split('-').map(Number)
  const { h: hour, m: minute } = parseHourMinute(birthTime ?? '12:00')
  const sky = readSky(
    { year: y, month: m, date: d, hour, minute, latitude, longitude, timeZone: zone },
    { time: timeKnown, place: placeKnown }
  )

  const { primaryYongsin, secondaryYongsin, kibsin, gusin } =
    (timeKnown && saju.yongsin) || ({} as Partial<YongsinResult>)
  const elementsOf = (...found: Array<string | undefined>) => found.filter(Boolean) as SajuElement[]

  return {
    birthDate: input.birthDate,
    birthTime,
    zone,
    latitude,
    longitude,
    timeKnown,
    placeKnown,
    year,
    month,
    day,
    hour: pillars[3] ?? null,
    pillars,
    hidden: read.map((pillar) => pillar.jijanggan),
    picture: PICTURE_OF_STEM[day.stem],
    animal: ANIMAL_OF_BRANCH[day.branch],
    yearAnimal: ANIMAL_OF_BRANCH[year.branch],
    elements,
    helpful: elementsOf(primaryYongsin)[0] ?? null,
    helps: elementsOf(primaryYongsin, secondaryYongsin),
    presses: elementsOf(kibsin, gusin),
    sky,
  }
}

/** The strongest letter hidden in the animal of the birth day. */
export const seatLetter = ({ day }: Pick<PersonFacts, 'day'>) => BRANCH_MAIN_STEM[day.branch]

/** The animal of the year changes in early February, so without a time those days are unsure. */
export const yearIsSure = ({ birthDate, timeKnown }: PersonFacts) =>
  timeKnown || !/-02-0[345]$/.test(birthDate)

/** An animal against the animal of the birth day and the one of the birth year. */
export const rubsBirthday = ({ day, year }: PersonFacts, branch: string) =>
  rubs(branch, day.branch) || rubs(branch, year.branch)
