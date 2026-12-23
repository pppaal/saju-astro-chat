import type { SiteLocale } from '@/components/site/links'
import { NextStep } from '@/components/site/NextStep'
import type { NextStepTopic } from '@/components/site/nextSteps'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

export interface Shared {
  type: string
  title: string
  description?: string
  /** 신년 리포트 공유만 — 판매가 열려 있나(꺼져 있으면 /2027 로 보내지 않는다). */
  ctaOpen?: boolean
}

/** What a visitor who liked it can do next. */
function nextTopic({ type, ctaOpen }: Shared): NextStepTopic {
  if (type === 'year-report' && ctaOpen === true) return 'year'
  if (type === 'tarot') return 'cards'
  if (type === 'compatibility') return 'match'
  return 'calendar'
}

/** A reading somebody shared with a link. No account needed, and nothing about the person's birth. */
export function Reading({ locale, shared }: { locale: SiteLocale; shared: Shared }) {
  const w = SHARED_WORDS[locale]
  const { type, title, description } = shared
  return (
    <SitePage
      locale={locale}
      title={w.kinds[type] ?? w.other}
      lead={type === 'year-report' ? w.fromReport : w.from}
      width="text"
      action={null}
    >
      <Section title={title}>
        {description && <p className={styles.words}>{description}</p>}
      </Section>
      <NextStep
        topic={nextTopic(shared)}
        locale={locale}
        also={{ href: '/free', label: w.free }}
        wide
      />
    </SitePage>
  )
}
