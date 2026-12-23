import Link from 'next/link'
import { founder } from '@/lib/config/founder'
import { SITE_NAME } from '@/lib/seo/siteText'
import { JsonLd } from './JsonLd'
import { FOUNDER_PLACE, articleWriter, founderJsonLd } from './SEO'

type Locale = 'en' | 'ko'

/** 'https://www.example.com/me' is shown as 'example.com'. */
const siteOf = (href: string) => href.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]

/**
 * The sentence that says who founded DestinyPal, with the same fact as page data right beside it, so the two
 * can't drift apart. Draws nothing while nobody is named in lib/config/founder.ts.
 *
 * Without `full`: one line with a link to /about, for the home page.
 * With `full`: also the line about the person, the photo and the links. For /about, inside the part that has
 * the id "founder".
 */
export function FounderLine({
  locale,
  full = false,
  className,
}: {
  locale: Locale
  full?: boolean
  className?: string
}) {
  if (!founder) return null
  const ko = locale === 'ko'
  const name = full ? (
    founder.name
  ) : (
    <Link href={FOUNDER_PLACE} prefetch={false}>
      {founder.name}
    </Link>
  )
  const about = full ? founder.line[locale] : ''

  return (
    <>
      <JsonLd data={founderJsonLd(founder, locale, full)} />
      {full && founder.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- one small photo from /public
        <img src={founder.photo} alt={founder.name} width={96} height={96} />
      ) : null}
      <p className={className}>
        {ko ? (
          <>
            {'DestinyPal을 만든 사람은 '}
            {name}
            {' 님이에요.'}
          </>
        ) : (
          <>
            {/* The first sentence of /about already has the name both ways. */}
            {full
              ? 'DestinyPal was founded by '
              : 'DestinyPal (also written Destiny Pal) was founded by '}
            {name}
            {'.'}
          </>
        )}
        {about ? ` ${about}` : null}
      </p>
      {full && founder.links.length > 0 ? (
        <ul className={className}>
          {founder.links.map((href) => (
            <li key={href}>
              <a href={href} rel="me noopener">
                {siteOf(href)}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

/**
 * Who wrote an article: "By DestinyPal", or "By <name>" once the founder writes them. The page data names the
 * same author (generateJsonLd, type Article).
 */
export function ArticleByline({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <span className={className}>
      {locale === 'ko' ? '글 ' : 'By '}
      <Link href={articleWriter ? FOUNDER_PLACE : '/about'}>
        {articleWriter?.name ?? SITE_NAME}
      </Link>
    </span>
  )
}
