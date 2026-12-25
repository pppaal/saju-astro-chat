import type { SiteLocale } from '@/components/site/links'
import { getCardImagePath, getCardPosterPath } from '@/lib/tarot/tarot.types'
import type { TarotShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import { paragraphs } from './paragraphs'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

/** Links hold the moving pictures, 0.3 to 2.2 MB each. The still ones show the same card with 20 KB. */
const STILLS = new Map(
  Array.from({ length: 78 }, (_, id) => [getCardImagePath(id), getCardPosterPath(id)])
)

/** A tarot reading somebody asked for, or their card of the day. */
export function TarotView({
  reading,
  locale,
}: {
  reading: TarotShareLinkPayload
  locale: SiteLocale
}) {
  const { question, spreadTitle, keyMessage, body } = reading
  const words = SHARED_WORDS[locale].tarot
  const cards = reading.cards.slice(0, 10)
  return (
    <SharedPage locale={locale} kind="tarot" title={keyMessage || words.title} own="/tarot/daily">
      <p className={styles.asked}>
        <span className={styles.note}>{spreadTitle}</span>
        {question}
      </p>
      <ul className={styles.cards} data-few={cards.length < 3 || undefined}>
        {cards.map(({ name, image, isReversed }, i) => (
          <li key={i}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small file in the right size */}
            <img
              src={STILLS.get(image) ?? image}
              alt=""
              width={280}
              height={420}
              decoding="async"
              data-turned={isReversed || undefined}
            />
            {name}
            {isReversed && <span className={styles.note}>{words.reversed}</span>}
          </li>
        ))}
      </ul>
      {body && paragraphs(body).map((text, i) => <p key={i}>{text}</p>)}
    </SharedPage>
  )
}
