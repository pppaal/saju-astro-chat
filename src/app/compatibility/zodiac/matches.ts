import type { SiteLocale } from '@/components/site/links'
import type { NameListItem } from '@/components/site/NameList'
import { canonicalPairSlug, computeZodiacCompat } from '@/lib/compatibility/zodiacCompat'
import { ZODIAC_ANIMALS, type ZodiacAnimal } from '@/lib/fortune/zodiacDaily'
import { ZODIAC_WORDS } from './words'

/** The animal with each of the twelve, the best match first. */
export function matchesOf(animal: ZodiacAnimal, locale: SiteLocale): NameListItem[] {
  return ZODIAC_ANIMALS.map((other) => ({ other, match: computeZodiacCompat(animal, other) }))
    .sort((x, y) => y.match.score - x.match.score)
    .map(({ other, match }) => ({
      href: `/compatibility/zodiac/${canonicalPairSlug(animal, other)}`,
      label: ZODIAC_WORDS[locale].pair.names(animal[locale], other[locale]),
      note: `${match.gradeLabel[locale]}, ${match.score}`,
    }))
}

/** The engine has five grades. This is how many of the five dots each one fills. */
export const dotsFor = (score: number) =>
  1 + [50, 62, 75, 88].filter((from) => score >= from).length
