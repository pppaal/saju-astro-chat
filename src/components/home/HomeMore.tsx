import { FounderLine } from '@/components/seo/FounderLine'
import PWAInstallPrompt from '@/components/pwa/PWAInstallPrompt'
import { LinkList, type LinkListItem } from '@/components/site/LinkList'
import type { SiteLocale } from '@/components/site/links'
import { allFreeThings, DEEPER } from '@/components/site/offers'
import { TextLink } from '@/components/site/TextLink'
import { founder } from '@/lib/config/founder'
import { ABOUT_LINK, COMPANY_DESCRIPTION } from '@/lib/seo/siteText'
import { MoreTaps } from './MoreTaps'
import styles from './home.module.css'
import { COUNSELOR_PRICE, HOME_WORDS, TAROT_READING_PRICE } from './words'

/** The rest of the site, in the order people look for it. Nothing here repeats a band. */
function rows(locale: SiteLocale, yearOpen: boolean): LinkListItem[] {
  const ko = locale === 'ko'
  const free = allFreeThings(locale, { yearOpen })
  const known = (href: string) => ({ href, label: free.find((f) => f.href === href)?.label ?? '' })
  return [
    {
      href: '/integrated-report',
      label: ko ? '내 출생 차트' : 'Your birth chart',
      note: ko
        ? '태양, 달, 상승궁, 사주 네 기둥. 상승궁은 태어난 시간과 도시가 필요해요.'
        : 'Sun, Moon, rising and your four pillars. Rising needs your birth time and city.',
    },
    {
      href: DEEPER.askPair.href,
      label: DEEPER.askPair[locale],
      note: COUNSELOR_PRICE[locale],
    },
    { href: DEEPER.reading.href, label: DEEPER.reading[locale], note: TAROT_READING_PRICE[locale] },
    known('/destiny'),
    known('/fortune'),
    known('/compatibility/zodiac'),
    known('/tarot/cards'),
    { href: '/free', label: ko ? '무료로 볼 수 있는 것 모두' : 'Everything that’s free' },
    { href: '/blog', label: ko ? '블로그' : 'Blog' },
  ]
}

/** Below the bands: what this is, what it costs, and the way to everything else. */
export function HomeMore({ locale, yearOpen }: { locale: SiteLocale; yearOpen: boolean }) {
  const w = HOME_WORDS[locale]
  return (
    <MoreTaps className={styles.more}>
      <p>{w.aboutSaju}</p>
      <p>
        {w.money} <TextLink href="/pricing">{w.prices}</TextLink>
      </p>
      <h2>{w.moreTitle}</h2>
      <LinkList items={rows(locale, yearOpen)} />
      <p>{COMPANY_DESCRIPTION[locale]}</p>
      {founder ? (
        <FounderLine locale={locale} />
      ) : (
        <p className={styles.aboutLink}>
          <TextLink href="/about">{ABOUT_LINK[locale]}</TextLink>
        </p>
      )}
      <PWAInstallPrompt />
    </MoreTaps>
  )
}
