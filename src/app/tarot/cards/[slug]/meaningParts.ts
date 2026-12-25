import type { SiteLocale } from '@/components/site/links'

export interface MeaningPart {
  /** "In love," — the words that say what the paragraph is about. They stand in bold. */
  about?: string
  text: string
}

/** How a sentence starts that speaks of one part of life. All 78 cards are written this way. */
const ABOUT: Record<SiteLocale, RegExp> = {
  en: /^(?:In (?:love|relationships|career(?: matters)?|legal matters|matters of (?:love|the heart))|For (?:career(?: questions)?|other areas of life)|Spiritually|Creatively|Financially),/,
  ko: /^(?:(?:사랑|관계|직업)(?: 문제| 질문)?에서는?|(?:법적|마음의) 문제에서는?|삶의 다른 영역에서는?|(?:영적|창조적|재정적)으로),?(?= )/,
}

/** A paragraph longer than this many letters becomes two. Korean says the same in half of them. */
const LONG: Record<SiteLocale, number> = { en: 420, ko: 220 }

/**
 * A meaning is one block of up to 1,200 letters. This cuts it, without changing a word, where it
 * turns to love, to work and back to the whole, and in the middle of what is still long.
 */
export function meaningParts(meaning: string, locale: SiteLocale): MeaningPart[] {
  const parts: { about?: string; sentences: string[] }[] = [{ sentences: [] }]
  for (const sentence of meaning.trim().split(/(?<=[.!?])\s+/)) {
    const about = sentence.match(ABOUT[locale])?.[0]
    if (about) parts.push({ about, sentences: [sentence.slice(about.length).trim()] })
    else parts[parts.length - 1].sentences.push(sentence)
  }
  // After the one sentence about the last part of life, the text speaks of the whole again.
  const last = parts[parts.length - 1]
  if (last.about && last.sentences.length > 1) parts.push({ sentences: last.sentences.splice(1) })

  return parts.flatMap(({ about, sentences }) => {
    const [text, ...rest] = inTwo(sentences, LONG[locale])
    return [{ ...(about && { about }), text }, ...rest.map((more) => ({ text: more }))]
  })
}

/** Cuts a long paragraph between the two sentences that stand nearest to its middle. */
function inTwo(sentences: string[], long: number): string[] {
  const whole = sentences.join(' ')
  if (whole.length <= long || sentences.length < 3) return [whole]
  const ends = sentences.map((_, i) => sentences.slice(0, i + 1).join(' ').length).slice(0, -1)
  const cut = ends.reduce((best, end) =>
    Math.abs(end - whole.length / 2) < Math.abs(best - whole.length / 2) ? end : best
  )
  return [whole.slice(0, cut), whole.slice(cut + 1)]
}
