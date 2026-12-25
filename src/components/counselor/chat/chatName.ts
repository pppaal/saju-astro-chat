import { plainWords, wordsOf } from './answerBlocks'
import { isCardAnswer } from './cardsAsAnswer'

/** So many letters fit into the two lines a phone has for a name. */
const MOST = 60

/** The name of a chat as it is shown. One that began with cards is called after a line with marks in it. */
export function chatName(name: string): string {
  if (!isCardAnswer(name)) return name.trim()
  const [line] = name.trim().split('\n')
  return plainWords(wordsOf(line.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')))
}

/** A chat is called after its first message: the question in it, or as many whole words as fit. */
export function nameFrom(message: string): string {
  const words = chatName(message).replace(/\s+/g, ' ')
  if (words.length <= MOST) return words
  const start = words.slice(0, MOST - 1)
  const question = start.match(/^.{9,}?\?(?= )/)
  if (question) return question[0]
  const end = start.lastIndexOf(' ')
  return `${(end > MOST / 2 ? start.slice(0, end) : start).replace(/[\s,.;:–—-]+$/, '')}…`
}
