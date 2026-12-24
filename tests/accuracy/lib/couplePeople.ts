/**
 * Made-up pairs for the couple sheet, drawn from the made-up people of the one-person sheet: every
 * relation in turn, and by chance one or both birth times unknown, no city, no sex, a child.
 */
import type { Relation } from '@/lib/compatibility/relationTypes'
import { describeCase, seeded, sheetCases, type SheetCase } from './sheetPeople'

export interface CoupleCase {
  a: SheetCase
  b: SheetCase
  relation: string | null
  now: Date
  viewerTimeZone: string
}
// Every relation of the form: the type says when one is missing here.
const KEYS: Record<Relation, true> = {
  lover: true,
  crush: true,
  spouse: true,
  engaged: true,
  ex: true,
  friend: true,
  family: true,
  sibling: true,
  colleague: true,
  business: true,
  other: true,
}
export const RELATIONS: Array<string | null> = [...Object.keys(KEYS), null]

export function coupleCases(count: number, seed: number): CoupleCase[] {
  const people = sheetCases(count, seed)
  const rnd = seeded(seed + 1)
  return people.map((a, i) => {
    const other = people[(i + 1 + Math.floor(rnd() * (count - 1))) % count]
    // Both read their own birth, asked at one moment in one place.
    const { now, viewerTimeZone } = a
    const relation = RELATIONS[i % RELATIONS.length]
    return { a, b: { ...other, now, viewerTimeZone }, relation, now, viewerTimeZone }
  })
}
export const coupleInput = (c: CoupleCase) => ({
  a: c.a.person,
  b: c.b.person,
  relation: c.relation,
})
export const describeCouple = (c: CoupleCase) =>
  `${c.relation ?? 'relation not given'}: ${describeCase(c.a).replace(/, asked .*/, '')} + ${describeCase(c.b)}`
