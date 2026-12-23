import { SITE_LINKS, type SiteLink, type SiteLocale } from './links'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

/**
 * What anybody can read. The menu makes its links only after a tap, so this row is how search engines find these
 * pages from every other page.
 */
const READING_LINKS: readonly SiteLink[] = [
  SITE_LINKS.free,
  SITE_LINKS.calendar,
  SITE_LINKS.fortune,
  SITE_LINKS.zodiacPairs,
  SITE_LINKS.cards,
  SITE_LINKS.blog,
]

const FOOTER_LINKS: readonly SiteLink[] = [
  SITE_LINKS.about,
  SITE_LINKS.faq,
  SITE_LINKS.contact,
  SITE_LINKS.terms,
  SITE_LINKS.privacy,
  SITE_LINKS.refund,
]

/** Says what a reading is and is not. Same meaning as the old footer. */
const DISCLAIMER: Record<SiteLocale, string> = {
  en: 'Our readings come from the traditions of saju and astrology. They are something to think with, not a prediction of your fate. For big decisions, use your own judgment and ask a qualified professional.',
  ko: '본 서비스의 모든 해석은 사주명리와 점성술 전통에 바탕을 둔 참고 자료이며, 미래를 단정하지 않습니다. 중요한 결정은 본인의 판단과 전문가 상담을 함께 활용하세요.',
}

export interface SiteFooterProps {
  locale: SiteLocale
  /** For the year in the copyright line. */
  now?: Date
}

export function SiteFooter({ locale, now = new Date() }: SiteFooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        {[READING_LINKS, FOOTER_LINKS].map((links) => (
          <ul key={links[0].href} className={styles.smallLinks}>
            {links.map((link) => (
              <li key={link.href}>
                <SmartLink href={link.href}>{link[locale]}</SmartLink>
              </li>
            ))}
          </ul>
        ))}
        <p>{DISCLAIMER[locale]}</p>
        <p suppressHydrationWarning>© {now.getFullYear()} DestinyPal. All rights reserved.</p>
      </div>
    </footer>
  )
}
