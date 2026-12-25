import { useId } from 'react'
import { ButtonLink } from './Button'
import { TextLink } from './TextLink'
import styles from './reading.module.css'
import site from './site.module.css'

export interface StepSheetProps {
  title: string
  text: string
  button: { href: string; label: string }
  /** Under the button: what it costs and whether an account is needed. */
  note?: string
  /** A quieter way on, under the button. */
  also?: { href: string; label: string }
  /** For the end of a page: words at the left, the button at the right. */
  wide?: boolean
}

/** The sheet at the end of a page with the one thing to do next. NextStep brings the usual words. */
export function StepSheet({ title, text, button, note, also, wide = false }: StepSheetProps) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className={`${site.card} ${wide ? `${styles.nextStep} ${styles.nextStepWide}` : styles.nextStep}`}
    >
      <div>
        <h2 id={headingId} className={site.h3}>
          {title}
        </h2>
        <p>{text}</p>
      </div>
      <div>
        <ButtonLink href={button.href} wide>
          {button.label}
        </ButtonLink>
        {note && <p className={styles.facts}>{note}</p>}
        {also && (
          <p>
            <TextLink href={also.href}>{also.label}</TextLink>
          </p>
        )}
      </div>
    </section>
  )
}
