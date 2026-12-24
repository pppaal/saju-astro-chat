/** Where the sentences of a line begin, and what stands around a word. Nothing looks further than LOOK. */

const SENTENCE_END =
  /(?<!\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Mr|Mrs|Ms|Dr|St|a\.m|p\.m))[.!?…]["”’'」』)]*\s+/g
/** No look into a sentence goes further than this. */
const LOOK = 300

export interface Sentences {
  texts: string[]
  /** The number of the sentence that holds this place. */
  at: (place: number) => number
  /** The sentence around a place, cut on both sides if it is a very long one. */
  around: (from: number, to: number) => [before: string, after: string]
  /** The same as one string, with the sentence before it. */
  withPrevious: (from: number, to: number) => string
}

export function sentencesOf(text: string): Sentences {
  const starts = [0]
  for (const end of text.matchAll(SENTENCE_END)) starts.push(end.index + end[0].length)
  const at = (place: number): number => {
    let [low, high] = [0, starts.length - 1]
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (starts[middle] <= place) low = middle
      else high = middle - 1
    }
    return low
  }
  const around: Sentences['around'] = (from, to) => {
    const n = at(from)
    return [
      text.slice(Math.max(starts[n], from - LOOK), from),
      text.slice(to, Math.min(starts[n + 1] ?? text.length, to + LOOK)),
    ]
  }
  return {
    texts: starts.map((start, n) => text.slice(start, starts[n + 1]).trim()),
    at,
    around,
    withPrevious: (from, to) =>
      text.slice(Math.max(starts[at(from) - 1] ?? 0, from - LOOK), to) + around(from, to)[1],
  }
}
