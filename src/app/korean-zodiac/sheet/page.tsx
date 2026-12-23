// One page to print: why Korea's new year comes a day later, the twelve animals, and lines for a family.
import type { Metadata } from 'next'
import { JsonLd } from '@/components/seo/JsonLd'
import { getServerLocale } from '@/components/seo/SEO'
import { PrintSheet } from '@/components/zodiacYear/PrintSheet'
import { zodiacYearSheet } from '@/lib/zodiacYear/page'
import { zodiacYearJsonLd, zodiacYearMetadata } from '@/lib/zodiacYear/searchData'
import { SHEET } from '@/lib/zodiacYear/words/sheet'
import { yearFor } from '@/lib/zodiacYear/yearFor'

export async function generateMetadata(): Promise<Metadata> {
  return zodiacYearMetadata(zodiacYearSheet(yearFor(new Date()).year), await getServerLocale())
}

export default async function ZodiacYearSheetPage() {
  const locale = await getServerLocale()
  const page = zodiacYearSheet(yearFor(new Date()).year)
  const lead = { en: SHEET.en.lead(page.facts), ko: SHEET.ko.lead(page.facts) }
  return (
    <>
      {zodiacYearJsonLd(page, lead, locale).map((data) => (
        <JsonLd key={data['@type']} data={data} />
      ))}
      <PrintSheet page={page} locale={locale} />
    </>
  )
}
