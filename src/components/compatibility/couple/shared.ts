/** What the page and the preview behind /r/[token] need to know about a couple link. No browser code. */
import type { Metadata } from 'next'
import type { SiteLocale } from '@/components/site/links'
import type { CoupleSharePayload } from '@/lib/compatibility/coupleReport/types'

/** The stored couple report, or null for every other kind of link. */
export function asCoupleShare(payload: unknown): CoupleSharePayload | null {
  const link = payload as Partial<CoupleSharePayload> | null
  return link?.v === 1 && link.kind === 'couple' && link.report
    ? (link as CoupleSharePayload)
    : null
}

/** Title and text of the preview in a chat. Search engines stay out, as for every shared link. */
export function coupleMetadata({ report }: CoupleSharePayload, locale: SiteLocale): Metadata {
  const title = report.messages.linkTitle[locale]
  const description = report.messages.linkText[locale]
  return {
    title: `${title} | DestinyPal`,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'article' },
    twitter: { card: 'summary_large_image', title, description },
  }
}
