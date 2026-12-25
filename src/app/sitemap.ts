import type { MetadataRoute } from 'next'
import { blogPosts } from '@/data/blog-posts'
import { isBlockedBlogPost } from '@/data/blog/publicFilters'
import { ALL_CARD_SLUGS } from '@/lib/tarot/cardPages'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { allPairSlugs } from '@/lib/compatibility/zodiacCompat'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { changedOn } from '@/lib/seo/pageDates'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

type Often = NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>

/**
 * One page. The day comes from pageDates.ts: a true one or none.
 * With Korean switched on, the English address and its /ko twin both go in and point to each other. While
 * the site is English only, /ko/… forwards to the English address, so it stays out.
 */
function page(
  path: string,
  changeFrequency: Often,
  priority: number,
  ownDay?: string
): MetadataRoute.Sitemap {
  const url = path === '/' ? BASE_URL : `${BASE_URL}${path}`
  const day = changedOn(path, ownDay)
  const entry = { ...(day ? { lastModified: day } : {}), changeFrequency, priority }
  if (!KO_ENABLED) return [{ url, ...entry }]
  const koUrl = path === '/' ? `${BASE_URL}/ko` : `${BASE_URL}/ko${path}`
  const alternates = { languages: { en: url, ko: koUrl } }
  return [
    { url, ...entry, alternates },
    { url: koUrl, ...entry, alternates },
  ]
}

/**
 * The list of pages for search engines. Only addresses that open a page, name themselves as the original and
 * may be shown. Guard: tests/app/ownAddress.guard.test.ts
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...page('/', 'daily', 1),

    // Free, from a birth date.
    ...page('/calendar', 'weekly', 0.9),
    ...page('/calendar/preview', 'weekly', 0.7),
    ...page('/calendar/how', 'monthly', 0.6),
    // Answers 404 while the sale of the 2027 calendar is switched off (YEAR_REPORT_2027).
    ...(isYearReportEnabled() ? page('/2027', 'weekly', 0.9) : []),
    ...page('/integrated-report', 'weekly', 0.9),
    ...page('/destiny', 'weekly', 0.8),
    ...page('/compatibility/free', 'weekly', 0.8),
    ...page('/free', 'weekly', 0.9),

    // Counselors and tarot.
    ...page('/destiny-counselor', 'weekly', 0.9),
    ...page('/compatibility/counselor', 'weekly', 0.8),
    ...page('/tarot', 'weekly', 0.9),
    ...page('/tarot/daily', 'daily', 0.8),

    // About us.
    ...page('/about', 'monthly', 0.8),
    ...page('/faq', 'monthly', 0.7),
    ...page('/pricing', 'weekly', 0.8),
    ...page('/contact', 'monthly', 0.7),
    ...['terms', 'privacy', 'refund'].flatMap((name) => page(`/policy/${name}`, 'monthly', 0.5)),

    // The 12 animals, new every day.
    ...page('/fortune', 'daily', 0.9),
    ...ZODIAC_ANIMALS.flatMap(({ slug }) => page(`/fortune/${slug}`, 'daily', 0.8)),

    // What the 78 tarot cards mean.
    ...page('/tarot/cards', 'monthly', 0.8),
    ...ALL_CARD_SLUGS.flatMap((slug) => page(`/tarot/cards/${slug}`, 'monthly', 0.7)),

    // The 78 pairs of animals. An address in the other order forwards to the one in this list.
    ...page('/compatibility/zodiac', 'monthly', 0.8),
    ...allPairSlugs().flatMap((slug) => page(`/compatibility/zodiac/${slug}`, 'monthly', 0.7)),

    // Articles. The 78 about single cards forward to the card pages (next.config.ts), so they stay out.
    ...page('/blog', 'weekly', 0.9),
    ...blogPosts
      .filter((post) => !isBlockedBlogPost(post) && !post.slug.endsWith('-tarot-card-meaning'))
      .flatMap((post) => page(`/blog/${post.slug}`, 'monthly', 0.7, post.date)),
  ]
}
