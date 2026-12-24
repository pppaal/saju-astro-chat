/**
 * The same sentence twice, also with a word changed. Linear: two sentences are compared only if they share
 * a few words in a row, and each one with a handful of others at most.
 */
import { sentencesOf } from './sentences'
import type { AiLang } from './types'

/** Shorter ones repeat by nature: "Go slowly." */
const SHORTEST: Readonly<Record<AiLang, number>> = { en: 36, ko: 19 }
/** From here on two sentences say the same. */
const ALIKE = 0.8
/** Letters in a row that two alike sentences share somewhere. */
const KEY: Readonly<Record<AiLang, number>> = { en: 12, ko: 6 }
const MOST_COMPARED = 6

interface Sentence<L> {
  line: L
  text: string
  letters: string
}

/** How many pairs of three letters two sentences share, from 0 to 1. */
function likeness(a: string, b: string): number {
  const count = new Map<string, number>()
  for (let i = 0; i + 3 <= a.length; i++) {
    const key = a.slice(i, i + 3)
    count.set(key, (count.get(key) ?? 0) + 1)
  }
  let shared = 0
  for (let i = 0; i + 3 <= b.length; i++) {
    const key = b.slice(i, i + 3)
    const left = count.get(key) ?? 0
    if (!left) continue
    shared++
    count.set(key, left - 1)
  }
  return (2 * shared) / Math.max(1, a.length + b.length - 4)
}

export function repeatsOf<L extends { text: string }>(
  lines: readonly L[],
  lang: AiLang
): Array<{ first: Sentence<L>; second: Sentence<L> }> {
  const out: Array<{ first: Sentence<L>; second: Sentence<L> }> = []
  const known = new Map<string, Sentence<L>[]>()
  const size = KEY[lang]
  for (const line of lines) {
    for (const text of sentencesOf(line.text).texts) {
      const letters = text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
      if (text.length < SHORTEST[lang]) continue
      const own: Sentence<L> = { line, text, letters }
      const near = new Set<Sentence<L>>()
      for (let i = 0; i + size <= letters.length; i += 1) {
        const key = letters.slice(i, i + size)
        const same = known.get(key)
        if (!same) known.set(key, [own])
        else {
          for (const other of same) if (near.size < MOST_COMPARED && other !== own) near.add(other)
          if (same.length < 3 && !same.includes(own)) same.push(own)
        }
      }
      const twin = [...near].find(
        (other) =>
          Math.min(other.letters.length, letters.length) >=
            ALIKE * Math.max(other.letters.length, letters.length) * 0.8 &&
          likeness(other.letters, letters) >= ALIKE
      )
      if (twin) out.push({ first: twin, second: own })
    }
  }
  return out
}
