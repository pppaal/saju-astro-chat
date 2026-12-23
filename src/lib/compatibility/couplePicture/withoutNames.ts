/**
 * The sentence and its reason for a picture that shows no names: "The Flower has a type, and it's
 * the Mountain." and "One person's Sun lines up with the other's Venus."
 * The machine writes a person's label into a sentence word for word, so it can be taken out again.
 */
import type { CouplePersonView } from '../coupleReport/types'

type People = readonly [CouplePersonView, CouplePersonView]
type Language = 'en' | 'ko'

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** True where a sentence or a quote begins, so "the" becomes "The". */
const begins = (before: string) => /(^|[“"‘]|[.?!][”"’)]?\s)$/.test(before)

/** What a sentence calls a person who typed no name can stand there with a big or a small "the". */
const asWritten = (label: string) => escaped(label).replace(/^the /, '[Tt]he ')

/**
 * Puts other words where the labels stand. One pass, so somebody called River and the picture of a
 * river never get mixed up. In Korean the particle follows without a space ("마야 님은"), so only the
 * start has to be the start of a word.
 */
function swap(
  text: string,
  labels: readonly (string | null)[],
  wordFor: (who: number) => string,
  locale: Language
): string {
  const found = labels.filter((label) => label !== null)
  if (found.length === 0) return text
  const longFirst = [...found].sort((a, b) => b.length - a.length).map(asWritten)
  const end = locale === 'ko' ? '' : '(?![\\p{L}\\p{M}])'
  return text.replace(
    new RegExp(`(?<![\\p{L}\\p{M}])(?:${longFirst.join('|')})${end}`, 'gu'),
    (label, at: number) => {
      const word = wordFor(labels.findIndex((one) => one?.toLowerCase() === label.toLowerCase()))
      return begins(text.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word
    }
  )
}

/**
 * True when a name could be any other word: very short, written small, used by both, or found more
 * than three times, which no sentence of ours does.
 */
function unsure(text: string, people: People, locale: Language): boolean {
  const typed = people.flatMap(({ name, label }) => (name ? [label[locale]] : []))
  return (
    (typed.length === 2 && typed[0] === typed[1]) ||
    typed.some(
      (label) => label.length < 2 || !/^[\p{Lu}\p{Lo}]/u.test(label) || text.split(label).length > 4
    )
  )
}

/** The sentence with the two pictures instead of the names. Null: better show only the pair name. */
export function withoutNames(text: string, people: People, locale: Language): string | null {
  const labels = people.map(({ name, label }) => (name ? label[locale] : null))
  const [a, b] = people.map(({ pictureName }) => pictureName[locale].replace(/^the /i, ''))
  const twins = a === b
  if (unsure(text, people, locale)) return null
  if (twins && labels.filter(Boolean).length === 1) return null

  const words =
    locale === 'ko'
      ? [`${twins ? '한 ' : ''}${a} 님`, `${twins ? '다른 ' : ''}${b} 님`]
      : [`${twins ? 'one' : 'the'} ${a}`, `the ${twins ? 'other ' : ''}${b}`]
  return swap(text, labels, (who) => words[who], locale)
}

/** The reason with "one person" and "the other", in the order they turn up. Null: leave it out. */
export function reasonWithoutNames(text: string, people: People, locale: Language): string | null {
  const labels = people.map(({ label }) => label[locale])
  if (labels[0] === labels[1] || unsure(text, people, locale)) return null
  const words = locale === 'ko' ? ['한 사람', '다른 사람'] : ['one person', 'the other']
  const order: number[] = []
  return swap(
    text,
    labels,
    (who) => {
      if (!order.includes(who)) order.push(who)
      return words[order.indexOf(who)]
    },
    locale
  )
}
