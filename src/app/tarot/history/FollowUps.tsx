import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { repairMojibakeText } from '@/lib/text/mojibake'
import { naturalizeAstroSymbols } from '@/lib/text/naturalizeAstroSymbols'
import { stripReportMarkdown } from '@/lib/text/stripReportMarkdown'
import type { SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { ReadingText } from './ReadingText'
import { cardIdOf, cardName, type SavedCard } from './readingWords'
import { HISTORY_WORDS } from './words'

type Turn = NonNullable<SavedTarotReading['followupTurns']>[number]

/** 'One more card' is saved as a message that shows it: '**The Star (reversed)** ... ![The Star](/images/...)' */
function cardIn({ role, content }: Turn): SavedCard | null {
  const name = role === 'user' && content.match(/!\[([^\]]+)\]\([^)]+\)/)?.[1]
  return name ? { name, isReversed: /\((?:reversed|역방향)\)/.test(content) } : null
}

/** What was asked and answered after the reading, and the one more card that may have been drawn. */
export function FollowUps({ reading, locale }: { reading: SavedTarotReading; locale: SiteLocale }) {
  const words = HISTORY_WORDS[locale].open
  const turns = reading.followupTurns ?? []
  const extra = turns.some(cardIn) ? null : reading.clarifierCard
  if (turns.length === 0 && !extra) return null
  return (
    <section className={styles.later}>
      <Prose>
        <h3>{turns.length > 0 ? words.later : words.extra}</h3>
      </Prose>
      {extra && <ExtraCard card={extra} locale={locale} />}
      {turns.map((turn, i) => {
        const card = cardIn(turn)
        if (card) return <ExtraCard key={i} card={card} locale={locale} />
        const text = repairMojibakeText(turn.content)
        const mine = turn.role === 'user'
        return (
          <div key={i} className={mine ? styles.asked : undefined}>
            <p className={styles.facts}>{mine ? words.you : words.ai}</p>
            <Prose>
              <ReadingText text={mine ? text : naturalizeAstroSymbols(stripReportMarkdown(text))} />
            </Prose>
          </div>
        )
      })}
    </section>
  )
}

function ExtraCard({ card, locale }: { card: SavedCard; locale: SiteLocale }) {
  return (
    <figure className={styles.extra}>
      <CardFace cardId={cardIdOf(card)} alt="" reversed={card.isReversed} />
      <figcaption>{HISTORY_WORDS[locale].open.drewExtra(cardName(card, locale))}</figcaption>
    </figure>
  )
}
