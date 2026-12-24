/**
 * The free part of the new yearly report on /2027: the drawing, the month, what kind of year it is and one
 * sample month for every version. The days are worked out as well, because the month must be the one of the bought report, but
 * they stay on the server. No model, no charge. The same birthday is worked out once a day.
 */
import { buildYearFree, readYearWithCalendar } from '@/lib/destiny/twoReports'
import { inLanguage, type InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { VersionId, YearFree } from '@/lib/destiny/twoReports/types'
import type { NormalizedYearReportInput } from '@/lib/destiny/yearReport/input'
import { yearEasyDays } from './yearEasyDays'
import { cachedYearTeaser, yearTeaserCacheKey } from './yearTeaserCache'

export type FreeYearVersions = Partial<Record<VersionId, InLanguage<YearFree>>>

/** Goes up when the page could no longer draw what is stored under the old name. */
const FREE_YEAR_CACHE_PREFIX = 'year-free:v2:'

const isFreeYear = (value: unknown): value is FreeYearVersions =>
  !!value &&
  typeof value === 'object' &&
  Object.values(value).some(
    (version) => typeof version?.headline === 'string' && Array.isArray(version.year?.lines)
  )

/** @throws ReportFactsError when the planets are not available. */
export async function loadFreeYear(
  { factsInput, snapshot }: NormalizedYearReportInput,
  { lang, year, asOf, now }: { lang: 'ko' | 'en'; year: number; asOf: string; now: Date }
): Promise<FreeYearVersions> {
  const key = yearTeaserCacheKey(
    { snapshot, targetYear: year, lang, asOf },
    { prefix: FREE_YEAR_CACHE_PREFIX }
  )
  const { value } = await cachedYearTeaser(
    key,
    async () => {
      const facts = await readYearWithCalendar(
        factsInput,
        { year, now },
        yearEasyDays(snapshot, now)
      )
      return inLanguage(buildYearFree(facts), lang) as FreeYearVersions
    },
    isFreeYear
  )
  if (!value) throw new Error('no free year')
  return value
}
