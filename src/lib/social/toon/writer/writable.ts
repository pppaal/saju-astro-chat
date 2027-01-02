// src/lib/social/toon/writer/writable.ts
//
// Things in a hand that have room for words (the stage draws them, see `page` in art/props.ts).
import type { ToonProp } from '../types'

export const WRITABLE: readonly ToonProp[] = [
  'list',
  'note',
  'box',
  'cake',
  'calendar',
  'thermostat',
]

/** The medal has a number on it, which stands backwards in a left hand. The starter comics keep it, new ones have none. */
export const BACKWARDS_PROP: ToonProp = 'medal'
