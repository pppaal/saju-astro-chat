// One animal in one year, month by month. The address carries no year, so it never changes.
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { JsonLd } from '@/components/seo/JsonLd'
import { getServerLocale } from '@/components/seo/SEO'
import { AnimalYear } from '@/components/zodiacYear/AnimalYear'
import { fromOldSlug, isYearAnimal } from '@/lib/zodiacYear/animals'
import { animalYearPage } from '@/lib/zodiacYear/page'
import { animalPath } from '@/lib/zodiacYear/paths'
import { zodiacYearJsonLd, zodiacYearMetadata } from '@/lib/zodiacYear/searchData'
import { yearFor } from '@/lib/zodiacYear/yearFor'

type Props = { params: Promise<{ animal: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { animal } = await params
  if (!isYearAnimal(animal)) return { title: 'Not Found', robots: { index: false, follow: false } }
  const { year } = yearFor(new Date())
  return zodiacYearMetadata(animalYearPage(animal, year), await getServerLocale())
}

export default async function AnimalYearRoute({ params }: Props) {
  const { animal } = await params
  if (!isYearAnimal(animal)) {
    // Our older pages say "sheep".
    const known = fromOldSlug(animal)
    if (known) permanentRedirect(animalPath(known))
    notFound()
  }
  const locale = await getServerLocale()
  const shown = yearFor(new Date())
  const page = animalYearPage(animal, shown.year)
  return (
    <>
      {zodiacYearJsonLd(page, page.words.answer, locale).map((data) => (
        <JsonLd key={data['@type']} data={data} />
      ))}
      <AnimalYear page={page} shown={shown} locale={locale} />
    </>
  )
}
