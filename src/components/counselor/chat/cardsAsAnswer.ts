import type { SiteLocale } from '@/components/site/links'

/** What the tarot window gives back. */
export interface CardsRead {
  question: string
  spreadTitle: string
  /** Our spreads have no named places today, so `position` is often missing. */
  cards: readonly { name: string; isReversed: boolean; position?: string }[]
  overallMessage: string
  guidance?: string
  affirmation?: string
}

const WORDS = {
  en: {
    title: 'Tarot Reading',
    question: 'Question',
    cards: 'Cards',
    reversed: 'reversed',
    reading: 'Reading',
    guidance: 'Guidance',
    affirmation: 'Affirmation',
  },
  ko: {
    title: '타로 리딩 결과',
    question: '질문',
    cards: '뽑은 카드',
    reversed: '역방향',
    reading: '해석',
    guidance: '조언',
    affirmation: '확언',
  },
}

/** In front of an answer that was read from cards. Chats saved long ago have it too. */
const MARK = '🃏'

export const isCardAnswer = (text?: string) => Boolean(text?.trimStart().startsWith(MARK))

/** What the cards said, as an answer in the chat, so the next question can build on it. */
export function cardsAsAnswer(read: CardsRead, locale: SiteLocale, who?: string): string {
  const w = WORDS[locale]
  const cards = read.cards.map(
    ({ position, name, isReversed }) =>
      `• ${position ? `${position}: ` : ''}${name}${isReversed ? ` (${w.reversed})` : ''}`
  )
  return [
    `${MARK} **${who ? `${w.title} — ${who}` : w.title}** (${read.spreadTitle})`,
    `**${w.question}:** ${read.question}`,
    [`**${w.cards}:**`, ...cards].join('\n'),
    `**${w.reading}:**\n${read.overallMessage}`,
    read.guidance && `**${w.guidance}:** ${read.guidance}`,
    read.affirmation && `**${w.affirmation}:** _${read.affirmation}_`,
  ]
    .filter(Boolean)
    .join('\n\n')
}
