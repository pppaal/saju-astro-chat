import { useId } from 'react'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { ButtonLink } from './Button'
import type { SiteLocale } from './links'
import { NEXT_STEPS, type NextStepTopic } from './nextSteps'
import { TextLink } from './TextLink'
import styles from './reading.module.css'
import site from './site.module.css'

export interface NextStepProps {
  topic: NextStepTopic
  locale: SiteLocale
  /** Words of this page instead of the usual sentence, when it can say more exactly why. */
  text?: string
  /** A quieter way on, under the button. */
  also?: { href: string; label: string }
  /** For the end of a list: words at the left, the button at the right. */
  wide?: boolean
}

/** The one thing to do after reading. Its words are in nextSteps.ts, the same on every page. */
export function NextStep({ topic, locale, text, also, wide = false }: NextStepProps) {
  const headingId = useId()
  // The page about the year ahead can be switched off. Then nothing may lead there.
  const step = NEXT_STEPS[topic === 'year' && !isYearReportEnabled() ? 'calendar' : topic]
  const w = step[locale]
  return (
    <section
      aria-labelledby={headingId}
      className={wide ? `${styles.nextStep} ${styles.nextStepWide}` : styles.nextStep}
    >
      <div>
        <h2 id={headingId} className={site.h3}>
          {w.title}
        </h2>
        <p>{text ?? w.text}</p>
      </div>
      <div>
        <ButtonLink href={step.href} wide>
          {w.button}
        </ButtonLink>
        <p className={styles.facts}>{w.note}</p>
        {also && (
          <p>
            <TextLink href={also.href}>{also.label}</TextLink>
          </p>
        )}
      </div>
    </section>
  )
}
