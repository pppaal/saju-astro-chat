/** What search engines and link previews get. It says only what the page itself shows. */
import type { Metadata } from 'next'
import { generateLocalizedMetadata, toKoUrl } from '@/components/seo/SEO'
import type { Locale } from './format'
import { hubName } from './page'
import { HUB_PATH, IN_SEARCH, animalPath } from './paths'
import type { AnimalYearPage, Localized, ZodiacYearHubPage } from './types'

type Page = AnimalYearPage | ZodiacYearHubPage

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const COMPANY = { '@type': 'Organization', name: 'DestinyPal', url: BASE_URL } as const

/** The year makes it a new address every year, because chats and search engines keep a picture for long. */
const pictureOf = ({ meta, facts }: Page) => `${meta.path}/opengraph-image?${facts.year.year}`
const isIndexed = ({ meta }: Page) =>
  meta.path === HUB_PATH || IN_SEARCH.some((animal) => animalPath(animal) === meta.path)

export function zodiacYearMetadata(page: Page, locale: Locale): Metadata {
  const { meta, published, checked } = page
  const metadata = generateLocalizedMetadata(
    {
      en: { title: meta.title.en, description: meta.description.en },
      ko: { title: meta.title.ko, description: meta.description.ko },
      canonicalUrl: `${BASE_URL}${meta.path}`,
      ogImage: pictureOf(page),
      ogType: 'article',
      publishedTime: published,
      modifiedTime: checked,
    },
    locale
  )
  // Open for visitors, not yet for search: see IN_SEARCH.
  return isIndexed(page) ? metadata : { ...metadata, robots: { index: false, follow: true } }
}

/** Article and trail of links. `lead` is the text right under the headline. */
export function zodiacYearJsonLd(page: Page, lead: Localized, locale: Locale) {
  const { meta, published, checked, facts } = page
  const address = (path: string) =>
    locale === 'ko' ? toKoUrl(`${BASE_URL}${path}`, BASE_URL) : `${BASE_URL}${path}`
  const trail = [
    { name: 'DestinyPal', path: '/' },
    { name: hubName(facts.year.year)[locale], path: HUB_PATH },
    ...(meta.path === HUB_PATH ? [] : [{ name: meta.h1[locale], path: meta.path }]),
  ]
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: meta.h1[locale],
      description: lead[locale],
      image: `${BASE_URL}${pictureOf(page)}`,
      datePublished: published,
      dateModified: checked,
      inLanguage: locale === 'ko' ? 'ko-KR' : 'en-US',
      mainEntityOfPage: address(meta.path),
      author: COMPANY,
      publisher: COMPANY,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(({ name, path }, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item: address(path),
      })),
    },
  ]
}
