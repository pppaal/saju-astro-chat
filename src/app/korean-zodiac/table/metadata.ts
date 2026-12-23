import type { Metadata } from 'next'
import { generateLocalizedMetadata } from '@/components/seo/SEO'
import type { SiteLocale } from '@/components/site/links'
import { inviteText, isFull, picturePath, tablePath, type Seats } from '@/lib/zodiacYear/table'
import { PICTURE_SIZE } from '@/lib/zodiacYear/tableLayout'
import { TABLE } from './words'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

/**
 * The preview in a chat: our picture, and under it what to do. Not for search engines, because millions of tables are
 * possible and none of them is a page to read.
 */
export function tableMetadata(seats: Seats, locale: SiteLocale): Metadata {
  const url = picturePath(seats)
  const metadata = generateLocalizedMetadata(
    {
      en: TABLE.en.meta,
      ko: TABLE.ko.meta,
      canonicalUrl: `${BASE_URL}${tablePath(seats)}`,
      ogImage: url,
    },
    locale
  )
  const w = TABLE[locale]
  const title = isFull(seats) ? w.start.title : w.meta.cardTitle
  const alt = seats.length > 0 ? inviteText(seats)[locale] : w.picture(seats)
  return {
    ...metadata,
    robots: { index: false, follow: true },
    openGraph: { ...metadata.openGraph, title, images: [{ url, ...PICTURE_SIZE, alt }] },
    twitter: { ...metadata.twitter, title },
  }
}
