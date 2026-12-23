// Where a menu or a footer can lead, with its words in both languages. One list: a link is added,
// renamed or dropped here and changes in the new menu, the old drawer and the footer together.
export type SiteLocale = 'en' | 'ko'

export interface SiteLink {
  href: string
  en: string
  ko: string
  /** The words the old drawer still shows on pages that are not converted yet. */
  oldEn?: string
}

export const SITE_LINKS = {
  account: { href: '/profile', en: 'My info', ko: '내 정보', oldEn: 'My Info' },
  tarotHistory: {
    href: '/tarot/history',
    en: 'My tarot readings',
    ko: '타로 리딩 기록',
    oldEn: 'My Tarot Readings',
  },
  credits: { href: '/pricing', en: 'Get credits', ko: '크레딧 충전', oldEn: 'Recharge Credits' },
  terms: { href: '/policy/terms', en: 'Terms', ko: '이용약관' },
  privacy: { href: '/policy/privacy', en: 'Privacy', ko: '개인정보' },
  refund: { href: '/policy/refund', en: 'Refund', ko: '환불 정책' },
  about: { href: '/about', en: 'About', ko: '소개' },
  faq: { href: '/faq', en: 'FAQ', ko: 'FAQ' },
  blog: { href: '/blog', en: 'Blog', ko: '블로그' },
  contact: { href: '/contact', en: 'Contact', ko: '문의' },
  free: { href: '/free', en: 'Free readings', ko: '무료로 보기' },
  calendar: { href: '/calendar', en: 'Calendar', ko: '달력' },
  fortune: { href: '/fortune', en: 'Zodiac today', ko: '오늘의 띠 운세' },
  zodiacPairs: { href: '/compatibility/zodiac', en: 'Zodiac matches', ko: '띠 궁합' },
  cards: { href: '/tarot/cards', en: 'Tarot card meanings', ko: '타로 카드 의미' },
} as const satisfies Record<string, SiteLink>

/** The small links at the end of a menu, in the order people know them. */
export const SMALL_LINKS: readonly SiteLink[] = [
  SITE_LINKS.terms,
  SITE_LINKS.privacy,
  SITE_LINKS.refund,
  SITE_LINKS.about,
  SITE_LINKS.faq,
  SITE_LINKS.blog,
  SITE_LINKS.contact,
]
