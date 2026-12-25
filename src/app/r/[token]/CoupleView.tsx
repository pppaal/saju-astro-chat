import { SharedFrame } from '@/components/personal/SharedFrame'
import type { SiteLocale } from '@/components/site/links'
import site from '@/components/site/site.module.css'
import { StepSheet } from '@/components/site/StepSheet'
import { withShareUtm } from '@/lib/share/shareUtm'
import type { CompatShareLinkPayload } from '@/lib/tarot/shareLink'
import styles from './shared.module.css'
import { COUPLE_WORDS, SHARED_WORDS } from './words'

/** A reading for friends and family, because one of the two is under 18: no score, no word of love. */
export type CoupleReading = CompatShareLinkPayload & { friends?: true }

interface CoupleViewProps {
  reading: CoupleReading
  token: string
  locale: SiteLocale
  /** How often the link was opened, once that is worth saying. */
  opened: string | null
}

/** Two people's match, and the way for the friend who got it to match themselves with the sender. */
export function CoupleView({ reading, token, locale, opened }: CoupleViewProps) {
  const { nameA, nameB, verdict, verdictTone, score, grade, headline, inviter, friends } = reading
  const words = COUPLE_WORDS[locale]
  const kind = friends ? words.friends : words.match
  // The person already filled in is the sender. Links without a name used to say "A", which is no name.
  const name = inviter?.name?.trim() ?? ''
  const sender = name === 'A' ? '' : name
  const button = {
    href: withShareUtm(
      inviter ? `/compatibility/free?invite=${token}` : '/compatibility/free',
      'compatibility'
    ),
    label: inviter ? kind.withSender(sender) : kind.button,
  }
  return (
    <SharedFrame
      locale={locale}
      title={verdict || words.pair(nameA, nameB)}
      lead={kind.lead(words.pair(nameA, nameB))}
      button={button}
      next={
        <StepSheet
          title={kind.title}
          text={kind.text}
          button={button}
          note={inviter ? words.filledIn(sender) : words.free}
          also={{ href: withShareUtm('/', 'compatibility'), label: SHARED_WORDS[locale].what }}
        />
      }
    >
      {typeof score === 'number' && !friends && (
        <div className={styles.score}>
          <span className={`${site.h1} ${styles.number}`}>{score}</span>
          <div>
            <p className={styles.grade}>{grade || words.tones[verdictTone]}</p>
            <p className={styles.note}>{words.of}</p>
          </div>
        </div>
      )}
      {headline && <p className={styles.lead}>{headline}</p>}
      {opened && <p className={styles.note}>{opened}</p>}
    </SharedFrame>
  )
}
