import type { Bi } from './types'

/** The same data with one language in it: every pair of texts becomes the one text. */
export type InLanguage<T> = T extends Bi
  ? string
  : T extends readonly (infer Item)[]
    ? InLanguage<Item>[]
    : T extends object
      ? { [Key in keyof T]: InLanguage<T[Key]> }
      : T

const isPair = (value: object): value is Bi =>
  Object.keys(value).length === 2 &&
  typeof (value as Bi).en === 'string' &&
  typeof (value as Bi).ko === 'string'

/** "August 3" and "8월 3일" stay in one piece at the end of a line. */
const DATE =
  /(\b(?:Jan(?:uary)?|Feb(?:ruary)?|March|April|May|June|July|Aug(?:ust)?|Sept(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)|\d월) (?=\d)/g
/** So does "7월 7일~26일". */
const SPAN = /(\d일)~(?=\d)/g

/** And a Korean ending stays with the quotation in front of it: "“괜찮아”를". */
const ENDING = /([”’])(?=[가-힣])/g

/** No line ends inside a date, or between a quotation and its ending. */
export const wholeDates = (text: string): string =>
  text.replace(DATE, '$1\u00a0').replace(SPAN, '$1\u2060~\u2060').replace(ENDING, '$1\u2060')

/** For the way to the browser: half the size, and a page never has to choose a language again. */
export function inLanguage<T>(value: T, locale: 'en' | 'ko'): InLanguage<T> {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk)
    if (!x || typeof x !== 'object') return x
    if (isPair(x)) return wholeDates(x[locale])
    return Object.fromEntries(Object.entries(x).map(([key, inner]) => [key, walk(inner)]))
  }
  return walk(value) as InLanguage<T>
}
