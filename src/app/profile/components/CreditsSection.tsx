import { ButtonLink } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import styles from '../profile.module.css'
import type { Part } from '../useProfileData'
import { PROFILE_WORDS } from '../words'
import { Failed } from './Failed'
import { shortDay, type CreditsResponse, type PurchaseRow } from './profileShared'

interface CreditsSectionProps {
  locale: SiteLocale
  credits: Part<CreditsResponse>
  /** 다음 만료일 안내용 — 아직 로드 전이면 안내 없이 잔액만 표시. */
  purchases: Part<PurchaseRow[]>
  /** The button is the main one, unless the page has something more urgent to ask for. */
  main: boolean
  onTryAgain: () => void
}

/** 크레딧 — 남은 크레딧 잔액 + 가장 가까운 만료일. */
export function CreditsSection({
  locale,
  credits,
  purchases,
  main,
  onTryAgain,
}: CreditsSectionProps) {
  const w = PROFILE_WORDS[locale].credits
  // 가장 빨리 만료될 (아직 만료 안 됐고 남은 게 있는) 구매분.
  const upcoming = (purchases || [])
    .filter((p) => !p.expired && p.remaining > 0 && p.expiresAt)
    .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime())[0]

  return (
    // The number people open this page for is the headline itself.
    <Section
      title={credits ? w.left(credits.credits.remaining) : w.title}
      lead={
        credits === null
          ? undefined
          : upcoming
            ? `${w.rule} ${w.next(upcoming.remaining, shortDay(upcoming.expiresAt, locale))}`
            : w.rule
      }
    >
      {credits === null && <Failed locale={locale} text={w.failed} onTryAgain={onTryAgain} />}
      <div className={credits === null ? styles.under : undefined}>
        <ButtonLink kind={main ? 'main' : 'second'} href="/pricing">
          {w.get}
        </ButtonLink>
      </div>
    </Section>
  )
}
