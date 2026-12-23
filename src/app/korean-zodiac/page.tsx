// The Korean zodiac, year by year: when the year starts, which animal you are, and the way to the twelve pages.
// The address carries no year. What stands here comes from src/lib/zodiacYear.
import type { Metadata } from 'next'
import { JsonLd } from '@/components/seo/JsonLd'
import { getServerLocale } from '@/components/seo/SEO'
import { ZodiacYearHub } from '@/components/zodiacYear/ZodiacYearHub'
import { zodiacYearHubPage } from '@/lib/zodiacYear/page'
import { zodiacYearJsonLd, zodiacYearMetadata } from '@/lib/zodiacYear/searchData'
import { yearFor } from '@/lib/zodiacYear/yearFor'

export async function generateMetadata(): Promise<Metadata> {
  const { year } = yearFor(new Date())
  return zodiacYearMetadata(zodiacYearHubPage(year), await getServerLocale())
}

export default async function KoreanZodiacPage() {
  const locale = await getServerLocale()
  const shown = yearFor(new Date())
  const page = zodiacYearHubPage(shown.year)
  return (
    <>
      {zodiacYearJsonLd(page, page.words.lead, locale).map((data) => (
        <JsonLd key={data['@type']} data={data} />
      ))}
      <ZodiacYearHub page={page} shown={shown} locale={locale} />
    </>
  )
}
