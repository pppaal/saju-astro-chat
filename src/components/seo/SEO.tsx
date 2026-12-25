import { Metadata } from 'next'
import { headers } from 'next/headers'
import { KO_ENABLED, enabledLocale } from '@/i18n/localeSwitch'
import { companyProfiles, founder, type Founder } from '@/lib/config/founder'
import {
  COMPANY_DESCRIPTION,
  LOGO_PICTURE_ALT,
  SITE_NAME,
  SITE_OTHER_NAMES,
} from '@/lib/seo/siteText'
import { storyBrandHandle } from '@/lib/share/storyBrand'

export interface SEOProps {
  title: string
  description: string
  keywords?: string[]
  ogImage?: string
  ogType?: 'website' | 'article' | 'profile'
  twitterCard?: 'summary' | 'summary_large_image' | 'app' | 'player'
  canonicalUrl?: string
  author?: string
  publishedTime?: string
  modifiedTime?: string
  /** locale for openGraph + meta. default 'en' (영어 시장 우선). */
  locale?: 'ko' | 'en'
}

/**
 * Middleware가 심어둔 `x-locale` 헤더로 현재 요청 locale을 파악.
 * 영어 시장 우선이라 default는 'en'.
 */
export async function getServerLocale(): Promise<'ko' | 'en'> {
  try {
    const h = await headers()
    // 로케일 스위치를 거친다 — 영어 전용(KO_ENABLED=false) 중엔 x-locale 과 무관하게 'en'.
    return enabledLocale(h.get('x-locale'))
  } catch {
    return 'en'
  }
}

/**
 * 영어/한국어 두 set의 SEO 텍스트를 받아 locale에 맞는 Metadata 반환.
 * 영어 검색자에 영문 title/description, 한국어 검색자에 한글 — Google이
 * 그 검색자에 맞는 결과 SERP에 표시.
 *
 * 사용:
 *   export async function generateMetadata() {
 *     const locale = await getServerLocale()
 *     return generateLocalizedMetadata({
 *       en: { title: '...', description: '...', keywords: [...] },
 *       ko: { title: '...', description: '...', keywords: [...] },
 *       canonicalUrl: 'https://destinypal.com/foo',
 *     }, locale)
 *   }
 */
export function generateLocalizedMetadata(
  input: {
    en: Pick<SEOProps, 'title' | 'description' | 'keywords'>
    ko: Pick<SEOProps, 'title' | 'description' | 'keywords'>
    ogImage?: string
    ogType?: SEOProps['ogType']
    twitterCard?: SEOProps['twitterCard']
    canonicalUrl?: string
    author?: string
    publishedTime?: string
    modifiedTime?: string
  },
  requestedLocale: 'ko' | 'en'
): Metadata {
  // 서빙하지 않는 로케일은 영어로(로케일 스위치) — canonical·og·본문이 /ko 를 가리키지 않게.
  const locale = enabledLocale(requestedLocale)
  const pick = locale === 'ko' ? input.ko : input.en
  return generateMetadata({
    title: pick.title,
    description: pick.description,
    keywords: pick.keywords,
    // The pictures under /og (lib/share/pageCards.tsx) exist once per language.
    ogImage:
      locale === 'ko' && input.ogImage?.startsWith('/og/') ? `${input.ogImage}-ko` : input.ogImage,
    ogType: input.ogType,
    twitterCard: input.twitterCard,
    canonicalUrl: input.canonicalUrl,
    author: input.author,
    publishedTime: input.publishedTime,
    modifiedTime: input.modifiedTime,
    locale,
  })
}

/**
 * 베어(영어) URL 을 /ko 프리픽스 한국어 URL 로 변환.
 * proxy.ts 의 /ko 리라이트 규약과 쌍 — 베어 경로 = en canonical,
 * /ko/... = ko canonical. hreflang 이 서로 다른 URL 을 가리켜야
 * 두 언어가 같은 URL 을 놓고 경쟁하지 않는다.
 */
export function toKoUrl(url: string, baseUrl: string): string {
  if (url === baseUrl || url === `${baseUrl}/`) return `${baseUrl}/ko`
  if (url.startsWith(`${baseUrl}/`)) return `${baseUrl}/ko${url.slice(baseUrl.length)}`
  return url
}

/** Share pictures that show only our logo. Every other picture belongs to one page. */
const LOGO_PICTURES: readonly string[] = ['/og-image.png', '/og-card-v2.png']

function generateMetadata({
  title,
  description,
  keywords = [],
  ogImage = '/og-image.png',
  ogType = 'website',
  twitterCard = 'summary_large_image',
  canonicalUrl,
  author = 'DestinyPal',
  publishedTime,
  modifiedTime,
  locale = 'en',
}: SEOProps): Metadata {
  const siteName = 'DestinyPal'
  const pageTitle = title.trim()
  const socialTitle = pageTitle.includes(siteName) ? pageTitle : `${pageTitle} | ${siteName}`
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  const twitterHandle = process.env.NEXT_PUBLIC_TWITTER_HANDLE?.trim()
  const enUrl = canonicalUrl || baseUrl
  const koUrl = toKoUrl(enUrl, baseUrl)
  const canonical = locale === 'ko' ? koUrl : enUrl
  const fullOgImage = ogImage.startsWith('http') ? ogImage : `${baseUrl}${ogImage}`

  return {
    // Let root layout template ("%s | DestinyPal") compose the final <title> once.
    title: pageTitle.includes(siteName) ? { absolute: pageTitle } : pageTitle,
    description,
    keywords: keywords.join(', '),
    authors: [{ name: author }],
    creator: author,
    publisher: siteName,

    // Open Graph
    openGraph: {
      type: ogType,
      locale: locale === 'ko' ? 'ko_KR' : 'en_US',
      // 영어 전용(KO_ENABLED=false) 중엔 대체 로케일(ko_KR)을 광고하지 않는다.
      ...(KO_ENABLED ? { alternateLocale: [locale === 'ko' ? 'en_US' : 'ko_KR'] } : {}),
      url: canonical,
      siteName,
      title: socialTitle,
      description,
      images: [
        {
          url: fullOgImage,
          width: 1200,
          height: 630,
          alt: LOGO_PICTURES.includes(ogImage) ? LOGO_PICTURE_ALT : title,
        },
      ],
      ...(publishedTime && { publishedTime }),
      ...(modifiedTime && { modifiedTime }),
    },

    // Twitter
    twitter: {
      card: twitterCard,
      title: socialTitle,
      description,
      images: [fullOgImage],
      ...(twitterHandle ? { creator: twitterHandle, site: twitterHandle } : {}),
    },

    // Additional
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },

    alternates: {
      canonical,
      // hreflang — 영어 전용(KO_ENABLED=false) 중엔 /ko 가 영어 URL 로 308 이라 en + x-default 만.
      languages: {
        'en-US': enUrl,
        ...(KO_ENABLED ? { 'ko-KR': koUrl } : {}),
        'x-default': enUrl,
      },
    },

    // Verification
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION,
      yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION,
    },
  }
}

// JSON-LD inLanguage — 서빙하는 언어만(영어 전용 중엔 en-US).
const SITE_LANGUAGES: string[] = KO_ENABLED ? ['en-US', 'ko-KR'] : ['en-US']

// ---------------------------------------------------------------- page data (JSON-LD)
//
// Page data is the block that search engines and AI answers read next to the text. It may only say what the
// page itself shows. The site and the company each have one fixed address (@id), so a robot can join what it
// finds on different pages.

const siteBase = () => process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const websiteId = (baseUrl: string) => `${baseUrl}/#website`
const companyId = (baseUrl: string) => `${baseUrl}/#organization`
/** Also the place on the page where the founder is named (FounderLine). */
export const FOUNDER_PLACE = '/about#founder'

/** Our own public profiles: what is set in the environment, plus the list in lib/config/founder.ts. */
function companyLinks(): string[] {
  const instagram = storyBrandHandle()
  const links = [
    process.env.NEXT_PUBLIC_X_URL,
    process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() ||
      (instagram ? `https://www.instagram.com/${instagram}/` : undefined),
    process.env.NEXT_PUBLIC_FACEBOOK_URL,
    process.env.NEXT_PUBLIC_YOUTUBE_URL,
    ...companyProfiles,
  ]
  return [...new Set(links.map((link) => link?.trim()).filter((link): link is string => !!link))]
}

function company(baseUrl: string, locale: 'ko' | 'en') {
  const links = companyLinks()
  return {
    '@type': 'Organization',
    '@id': companyId(baseUrl),
    name: SITE_NAME,
    alternateName: SITE_OTHER_NAMES,
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    description: COMPANY_DESCRIPTION[locale],
    ...(links.length > 0 ? { sameAs: links } : {}),
  }
}

/**
 * The company together with the person who founded it. Only FounderLine uses it, because the same page must
 * show the sentence. `full` is for the page that also shows the line about the person, the photo and the links.
 */
export function founderJsonLd(person: Founder, locale: 'ko' | 'en', full: boolean) {
  const baseUrl = siteBase()
  return {
    '@context': 'https://schema.org',
    ...company(baseUrl, locale),
    founder: {
      '@type': 'Person',
      '@id': `${baseUrl}${FOUNDER_PLACE}`,
      name: person.name,
      jobTitle: 'Founder',
      url: `${baseUrl}${FOUNDER_PLACE}`,
      worksFor: { '@id': companyId(baseUrl) },
      ...(full && person.line[locale] ? { description: person.line[locale] } : {}),
      ...(full && person.photo ? { image: `${baseUrl}${person.photo}` } : {}),
      ...(full && person.links.length > 0 ? { sameAs: person.links } : {}),
    },
  }
}

/** The person who writes the articles, or null: then the company is the author. */
export const articleWriter = founder?.writesArticles ? founder : null

export function generateJsonLd(data: {
  type:
    | 'WebSite'
    | 'WebPage'
    | 'AboutPage'
    | 'Article'
    | 'Organization'
    | 'BreadcrumbList'
    | 'FAQPage'
  name?: string
  url?: string
  description?: string
  datePublished?: string
  dateModified?: string
  image?: string
  breadcrumbs?: Array<{ name: string; url: string }>
  faqs?: Array<{ question: string; answer: string }>
  /** Language of the sentence about the company. */
  locale?: 'ko' | 'en'
  [key: string]: unknown
}) {
  const baseUrl = siteBase()
  const locale = data.locale ?? 'en'
  const searchUrlTemplate = process.env.NEXT_PUBLIC_SITE_SEARCH_URL_TEMPLATE?.trim()

  const baseSchema = {
    '@context': 'https://schema.org',
    '@type': data.type,
  }

  switch (data.type) {
    case 'WebSite':
      return {
        ...baseSchema,
        '@id': websiteId(baseUrl),
        name: SITE_NAME,
        alternateName: SITE_OTHER_NAMES,
        url: baseUrl,
        // The sentence about us stands in the company block, which is on every page too. Once is enough.
        inLanguage: SITE_LANGUAGES,
        publisher: { '@id': companyId(baseUrl) },
        ...(searchUrlTemplate
          ? {
              potentialAction: {
                '@type': 'SearchAction',
                target: {
                  '@type': 'EntryPoint',
                  urlTemplate: searchUrlTemplate,
                },
                'query-input': 'required name=search_term_string',
              },
            }
          : {}),
      }

    case 'WebPage':
    case 'AboutPage':
      return {
        ...baseSchema,
        name: data.name,
        url: data.url || baseUrl,
        description: data.description,
        inLanguage: SITE_LANGUAGES,
        isPartOf: {
          '@type': 'WebSite',
          '@id': websiteId(baseUrl),
          name: SITE_NAME,
          url: baseUrl,
        },
        ...(data.type === 'AboutPage' ? { mainEntity: { '@id': companyId(baseUrl) } } : {}),
      }

    case 'Article':
      return {
        ...baseSchema,
        headline: data.name,
        description: data.description,
        image: data.image,
        datePublished: data.datePublished,
        dateModified: data.dateModified || data.datePublished,
        // The company, unless a real person writes the articles. Never a person's name that is no person.
        author: articleWriter
          ? {
              '@type': 'Person',
              '@id': `${baseUrl}${FOUNDER_PLACE}`,
              name: articleWriter.name,
              url: `${baseUrl}${FOUNDER_PLACE}`,
            }
          : {
              '@type': 'Organization',
              '@id': companyId(baseUrl),
              name: SITE_NAME,
              url: `${baseUrl}/about`,
            },
        publisher: {
          '@type': 'Organization',
          '@id': companyId(baseUrl),
          name: SITE_NAME,
          logo: {
            '@type': 'ImageObject',
            url: `${baseUrl}/logo.png`,
          },
        },
      }

    case 'Organization':
      return { '@context': 'https://schema.org', ...company(baseUrl, locale) }

    case 'BreadcrumbList':
      return {
        ...baseSchema,
        itemListElement: data.breadcrumbs?.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: crumb.name,
          // Some pages hand in a whole address, some only the path.
          item: crumb.url.startsWith('http') ? crumb.url : `${baseUrl}${crumb.url}`,
        })),
      }

    case 'FAQPage':
      return {
        ...baseSchema,
        mainEntity: data.faqs?.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      }

    default:
      return baseSchema
  }
}

// Questions for the page data of /about and /pricing. Add one only if it also stands on the page.
export const SERVICE_FAQS = {
  // No page uses this block any more. An open branch still edits a line of it; delete it once that is in.
  tarot: [
    {
      question: 'How does AI Tarot reading work?',
      answer:
        'Our AI Tarot system uses a full 78-card deck. You ask a question and draw your cards, and our AI provides a detailed reading based on card positions, combinations, and your question.',
    },
    {
      question: 'Is online Tarot as accurate as in-person?',
      answer:
        'Yes, Tarot readings depend on the symbolic meanings of cards drawn. Our AI provides detailed interpretations that many users find insightful and helpful.',
    },
  ],
  pricing: [
    {
      question: 'Is there a subscription or auto-renewal?',
      answer:
        'No. DestinyPal uses one-time credit packs — you pay only for what you use, with no subscription and no automatic renewal.',
    },
    {
      question: 'What can I use credits for?',
      answer:
        'Questions to the Destiny Counselor and the Compatibility Counselor, tarot readings, and your whole 2027 calendar. The Saju × astrology report, the compatibility report and the fortune calendar are free.',
    },
    {
      question: 'Can I try DestinyPal for free?',
      answer:
        'Yes. Sign in to receive sign-up bonus credits, so you can try a reading before purchasing anything.',
    },
    {
      question: 'Can I get a refund?',
      answer:
        'Unused credits may be eligible for a refund under our refund policy. See the Refund Policy page for details.',
    },
  ],
  about: [
    {
      question: 'What is DestinyPal?',
      answer:
        'DestinyPal is an AI self-understanding platform that combines Eastern Saju (Four Pillars), Western astrology, and tarot to give personalized, reflective readings.',
    },
    {
      question: 'Does DestinyPal predict the future?',
      answer:
        'No. Readings are framed as possibilities and tendencies for reflection and decision-making — not fixed predictions of fate.',
    },
    {
      question: 'What languages does DestinyPal support?',
      // The same answer as on /faq. Korean comes back with the switch.
      answer: KO_ENABLED
        ? 'DestinyPal is available in English and Korean.'
        : 'DestinyPal is currently available in English.',
    },
    {
      question: 'Is my birth data kept private?',
      answer:
        'Your birth and reading data are handled according to our Privacy Policy. See the Privacy Policy page for details.',
    },
  ],
}
