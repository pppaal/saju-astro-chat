// The one sentence of a reading that stands on a shared picture or link.

import { pickKeyMessage } from '@/components/tarot/shareCardData'

const LONGEST = 110

/** The words a reading may call this person by: 'Maya Lopez' is 'Maya', '김민지' is '민지'. */
const calledBy = (name: string): string[] =>
  name
    .split(/\s+/)
    .map((part) => (/^[가-힣]{3}$/.test(part) ? part.slice(1) : part))
    .filter((part) => part.length > 1)

/** The first sentence that doesn't say the visitor's name, or '' when each of them does. */
export function sentenceToShare(reading: string, visitor?: string | null): string {
  const names = calledBy(visitor ?? '').map((name) => name.toLowerCase())
  const sentences = reading.split(/(?<=[.!?。！？])\s+/)
  while (sentences.length > 0) {
    // It also drops a greeting ("Hi Maya, ...") and the marks for bold and slanted letters.
    const sentence = pickKeyMessage(sentences.join(' '), LONGEST)
    if (sentence && !names.some((name) => sentence.toLowerCase().includes(name))) return sentence
    sentences.shift()
  }
  return ''
}
