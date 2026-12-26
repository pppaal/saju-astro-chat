import type { ZiweiLabel, ZiweiName } from '../types'

/** Frozen name record. Charts share these objects by reference. */
export function named(
  id: string,
  hanja: string,
  ko: string,
  pinyin: string,
  en: string
): ZiweiName {
  return Object.freeze({ id, ko, en, hanja, pinyin })
}

export function label<const I extends string>(
  id: I,
  hanja: string,
  ko: string,
  en: string
): ZiweiLabel<I> {
  return Object.freeze({ id, ko, en, hanja })
}
