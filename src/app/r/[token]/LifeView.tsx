import { Curve } from '@/components/personal/Curve'
import { FactList, type Fact } from '@/components/personal/FactList'
import type { SiteLocale } from '@/components/site/links'
import type { LifeShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import { SHARED_WORDS } from './words'

/**
 * The links hold years, "1992" first. We show ages, so that a friend who is sent the curve doesn't
 * learn the birth year with it.
 */
function agesOf(years: readonly string[] | undefined): number[] | null {
  const numbers = (years ?? []).map(Number)
  if (numbers.length < 2 || numbers.some((year) => !Number.isInteger(year))) return null
  return numbers.map((year) => year - numbers[0])
}

/** Somebody's life as one curve, with the highest place and today. */
export function LifeView({
  reading,
  locale,
}: {
  reading: LifeShareLinkPayload
  locale: SiteLocale
}) {
  const { headline, subline, typeName, curve, axisLabels, markerIndex, peakIndex } = reading
  const words = SHARED_WORDS[locale].life
  const last = curve.length - 1
  const ages = agesOf(axisLabels)
  const ageAt = (index: number) =>
    ages && Math.round((index / last) * (ages[ages.length - 1] as number))
  const facts: Fact[] = []
  if (typeName) facts.push({ label: words.type, value: typeName })
  if (subline) facts.push({ label: words.says, value: subline })
  return (
    <SharedPage locale={locale} kind="life" title={headline} own="/destiny">
      <Curve
        values={curve}
        alt={words.curve}
        axis={ages?.map((age) => (age === 0 ? words.birth : words.age(age)))}
        high={
          peakIndex === undefined
            ? undefined
            : { at: peakIndex / last, label: words.high(ageAt(peakIndex)) }
        }
        now={markerIndex === undefined ? undefined : { at: markerIndex / last, label: words.now }}
      />
      {facts.length > 0 && <FactList items={facts} />}
    </SharedPage>
  )
}
