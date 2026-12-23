'use client'

import { usePathname } from 'next/navigation'
import { ERROR_WORDS } from './errorWords'
import { siteFonts } from './fonts'
import type { SiteLink } from './links'
import { Notice, type NoticeProps } from './Notice'
import own from './NoticeScreen.module.css'
import { SitePage, type SitePageProps } from './SitePage'
import styles from './site.module.css'

/** Old links from a search engine usually still point to the right shelf: offer the whole list. */
const SHELVES: readonly SiteLink[] = [
  { href: '/blog', en: 'All articles', ko: '글 전체 보기' },
  { href: '/fortune', en: 'All twelve animals', ko: '열두 띠 보기' },
  { href: '/compatibility/zodiac', en: 'All animal pairs', ko: '띠 궁합 전체 보기' },
  { href: '/tarot/cards', en: 'All tarot cards', ko: '타로 카드 전체 보기' },
]

export interface NoticeScreenProps extends NoticeProps {
  /** The action in the header. Leave out for "Try it free", null for none. */
  header?: SitePageProps['action']
  /** Inside a page with the old look, on a sheet of its own, instead of the whole screen. */
  sheet?: boolean
}

/** Not used directly: NoticePage and NoticeSheet fetch it when somebody gets to see it. */
export default function NoticeScreen({ header, sheet, ...notice }: NoticeScreenProps) {
  const path = usePathname() ?? ''
  if (sheet) {
    return (
      <div className={`${siteFonts} ${styles.ground} ${styles.card} ${own.sheet}`}>
        <Notice {...notice} />
      </div>
    )
  }
  const { locale } = notice
  const home = { label: ERROR_WORDS[locale].home, href: '/' }
  const shelf = SHELVES.find(({ href }) => path.includes(`${href}/`))
  return (
    <SitePage locale={locale} action={header}>
      <Notice
        actions={shelf ? [{ label: shelf[locale], href: shelf.href }, home] : [home]}
        {...notice}
        as="h1"
      />
    </SitePage>
  )
}
