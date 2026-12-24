/**
 * How a sentence table is written and how names get into it.
 *
 * A table row is one sentence in both languages with holes: {A} and {B} are the two people of the
 * row, {N} is the person the row is about and {O} the other one. The tables hold nothing else, so
 * the Korean text always stands next to the English one it belongs to.
 *
 * Korean names end in 님 (마야 님, 산 님), so the particles after a name are always 은, 이, 을, 과.
 * Other words take the right one from the hole itself: {P|과} becomes 꽃과 or 해와.
 */
import type { Bi } from '../types'

export type Row = readonly [en: string, ko: string]
export type Holes = Readonly<Record<string, Bi>>

/** "the Mountain says" but "The Mountain says" at the start of a sentence or a quote. */
const startsSentence = (before: string) => /(^|[.?!][”’)]?\s+|[.?!:,]\s*“)$|^“$/.test(before)

/** After a consonant, after a vowel. */
const PARTICLES: Readonly<Record<string, string>> = {
  과: '와',
  과도: '와도',
  은: '는',
  이: '가',
  을: '를',
  이에요: '예요',
  이고: '고',
  이래: '래',
}

function withParticle(word: string, particle: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  const endsInVowel = code >= 0 && code < 11172 && code % 28 === 0
  return word + (endsInVowel ? PARTICLES[particle] : particle)
}

/** One period is enough after a name like "J." and after a quote that ends its own sentence. */
const oneStop = (text: string) => text.replace(/\.{2,}/g, '.').replace(/([.?!]”)[.,]/g, '$1')

function fillOne(text: string, holes: Holes, language: 'en' | 'ko', inside: boolean): string {
  let out = ''
  let rest = text
  for (;;) {
    const hole = /\{(\w+)(?:\|([가-힣]+))?\}/.exec(rest)
    if (!hole) return oneStop(out + rest)
    out += rest.slice(0, hole.index)
    const value = holes[hole[1]]?.[language]
    if (value === undefined) throw new Error(`couple text: no value for {${hole[1]}} in "${text}"`)
    const first = startsSentence(out) && !(inside && out === '')
    const word = first ? value.charAt(0).toUpperCase() + value.slice(1) : value
    out += hole[2] ? withParticle(word, hole[2]) : word
    rest = rest.slice(hole.index + hole[0].length)
  }
}

export const fill = ([en, ko]: Row, holes: Holes = {}): Bi => ({
  en: fillOne(en, holes, 'en', false),
  ko: fillOne(ko, holes, 'ko', false),
})

/** A part that goes into a longer sentence: "... when the Mountain picks". */
export const fillPart = ([en, ko]: Row, holes: Holes = {}): Bi => ({
  en: fillOne(en, holes, 'en', true),
  ko: fillOne(ko, holes, 'ko', true),
})

/** Several finished sentences one after the other. */
export const joined = (...parts: Bi[]): Bi => ({
  en: parts.map((part) => part.en).join(' '),
  ko: parts.map((part) => part.ko).join(' '),
})

/** A table word as a hole value, and back again. */
export const bi = ([en, ko]: Row): Bi => ({ en, ko })
export const rowOf = ({ en, ko }: Bi): Row => [en, ko]

/** "a Rabbit", "an Ox". */
export const withArticle = ({ en, ko }: Bi): Bi => ({
  en: `${/^[aeio]/i.test(en) ? 'an' : 'a'} ${en}`,
  ko,
})

/** The same row for everybody who has it, or another one of the list by the birthdays. */
export const pickRow = <T>(rows: readonly T[], turn: number): [row: T, index: number] => {
  const index = turn % rows.length
  return [rows[index], index]
}
