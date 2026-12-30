// src/lib/social/toon/stage/names.ts
//
// The strip of tape with a name on it. Nobody who sees one of our comics for the first time knows that the red
// one is Mars or that the lady with the sword is a tarot card, so everybody is introduced once: on the cover, or
// in the first panel they walk into. It sits on the lower edge of the frame and costs hardly any picture.
import { INK, PAPER, fill, line } from '../art/kit'
import {
  TOON_ANIMALS,
  type Box,
  type ToonAnimal,
  type ToonCardfolk,
  type ToonPerson,
  type ToonWho,
} from '../types'
import type { Figure } from './actors'
import { bottom, clamp, right } from './geometry'
import { block, letters, textWidth } from './text'

/** Birth years of every animal, `rats` being years of the Rat. */
export const born = (rats: readonly number[], gap = '  '): Record<ToonAnimal, string> =>
  Object.fromEntries(
    TOON_ANIMALS.map((who, i) => [who, rats.map((year) => year + i).join(gap)])
  ) as Record<ToonAnimal, string>
/** Two years in the small pictures, so that a stranger finds the own one; four beside the star. */
export const YEARS = born([1984, 1996])
export const BORN = born([1960, 1972, 1984, 1996])

const CARDS: Record<ToonCardfolk, readonly [string, string]> = {
  fool: ['The Fool', '0'],
  priestess: ['High Priestess', 'II'],
  empress: ['The Empress', 'III'],
  hermit: ['The Hermit', 'IX'],
  hanged: ['The Hanged Man', 'XII'],
  death: ['Death', 'XIII'],
  devil: ['The Devil', 'XV'],
  tower: ['The Tower', 'XVI'],
  queen: ['Queen of Swords', ''],
}
/** Two ordinary people: nobody has to know them to get the joke. */
const NOBODY: ReadonlySet<ToonWho> = new Set<ToonPerson>(['jess', 'max'])
const isAnimal = (who: ToonWho): who is ToonAnimal =>
  (TOON_ANIMALS as readonly string[]).includes(who)

/** What stands on the tape: the name, and the number of the card or the birth years. */
export function nameOf(who: ToonWho): readonly [string, string] | null {
  if (NOBODY.has(who)) return null
  if (isAnimal(who)) return [who, YEARS[who]]
  return (CARDS as Partial<Record<ToonWho, readonly [string, string]>>)[who] ?? [who, '']
}

export interface NamePlate {
  box: Box
  ink: string
  letters: string
}

const PAD_X = 16
const HIGH = 50
/** How far the tape hangs over the lower edge of the frame. */
const OVER = 12

/** The tape under one person. `most` = how wide it may be. */
export function namePlate(f: Figure, full: Box, most: number, crowd: boolean): NamePlate | null {
  const words = nameOf(f.actor.who)
  if (!words) return null
  const name = words[0].toUpperCase()
  // three animals side by side have no room for years
  const small = crowd && isAnimal(f.actor.who) ? '' : words[1]
  let size = 38
  const wide = (s: number): number =>
    textWidth('shout', name, s) + (small ? 14 + textWidth('talk', small, s * 0.76) : 0) + 2 * PAD_X
  while (size > 24 && wide(size) > most) size -= 1
  const w = wide(size)
  const box: Box = {
    x: clamp(f.x - w / 2, full.x + 12, right(full) - 12 - w),
    y: bottom(full) + OVER - HIGH,
    w,
    h: HIGH,
  }
  const a = block('shout', [name], size)
  const b = block('talk', [small], Math.round(size * 0.76))
  const y = box.y + (HIGH - a.h) / 2
  const d = `M${box.x} ${box.y + 3}L${right(box)} ${box.y - 3}L${right(box) - 5} ${bottom(box) + 1}L${box.x + 5} ${bottom(box) - 1}Z`
  return {
    box,
    ink: fill(d, PAPER) + line(`${d}`, INK, 6),
    letters:
      letters(a, box.x + PAD_X, y, { align: 'left' }) +
      (small
        ? letters(b, right(box) - PAD_X, y + a.h - size * 0.76 * 0.67, { align: 'right' })
        : ''),
  }
}
