/**
 * How a sentence table is written and how names get into it.
 *
 * A table row is one sentence in both languages with holes: {A} and {B} are the two people of the
 * row, {N} is the person the row is about and {O} the other one. The tables hold nothing else, so
 * the Korean text always stands next to the English one it belongs to.
 *
 * Korean names end in 님 (마야 님, 산 님), so the particles after a hole are always 은, 이, 을, 과.
 */
import type { Bi } from '../types'

export type Row = readonly [en: string, ko: string]
export type Holes = Readonly<Record<string, Bi>>

/** "the Mountain says" but "The Mountain says" at the start of a sentence or a quote. */
const startsSentence = (before: string) => /(^|[.?!][”’)]?\s+|[.?!:,]\s*“)$|^“$/.test(before)

function fillOne(text: string, holes: Holes, language: 'en' | 'ko'): string {
  let out = ''
  let rest = text
  for (;;) {
    const hole = /\{(\w+)\}/.exec(rest)
    if (!hole) return out + rest
    out += rest.slice(0, hole.index)
    const value = holes[hole[1]]?.[language]
    if (value === undefined) throw new Error(`couple text: no value for {${hole[1]}} in "${text}"`)
    out += startsSentence(out) ? value.charAt(0).toUpperCase() + value.slice(1) : value
    rest = rest.slice(hole.index + hole[0].length)
  }
}

export const fill = ([en, ko]: Row, holes: Holes = {}): Bi => ({
  en: fillOne(en, holes, 'en'),
  ko: fillOne(ko, holes, 'ko'),
})

/** The same row for everybody who has it, or another one of the list by the birthdays. */
export const pickRow = (rows: readonly Row[], turn: number): [row: Row, index: number] => {
  const index = turn % rows.length
  return [rows[index], index]
}
