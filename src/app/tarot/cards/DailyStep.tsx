import type { SiteLocale } from '@/components/site/links'
import { StepSheet } from '@/components/site/StepSheet'
import styles from './DailyStep.module.css'
import { CARD_WORDS } from './words'

/** The one thing to do after reading about the cards: draw one, for free and without an account. */
export function DailyStep({ title, locale }: { title: string; locale: SiteLocale }) {
  const { text, button, reading } = CARD_WORDS[locale].daily
  return (
    <div className={styles.step}>
      <StepSheet
        title={title}
        text={text}
        button={{ href: '/tarot/daily', label: button }}
        also={{ href: '/tarot', label: reading }}
        wide
      />
    </div>
  )
}
