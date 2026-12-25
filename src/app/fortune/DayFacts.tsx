import { Fragment, type ReactNode } from 'react'
import FortuneZoneCity from '@/components/fortune/FortuneZoneCity'
import { Facts } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { FORTUNE_WORDS } from './words'

interface DayFactsProps {
  locale: SiteLocale
  /** The day the page was made for, 'YYYY-MM-DD', and the zone it was counted in. */
  date: string
  timeZone: string
  dateLabel: string
  /** 'Yin Wood Ox' */
  dayName: string
  /** The two signs of the day. Only Korean readers see them (owner's decision). */
  hanja: string
  /** One more thing for the second line. */
  children?: ReactNode
}

/** Which day a reading is about, and by which city's clock. */
export function DayFacts({
  locale,
  date,
  timeZone,
  dateLabel,
  dayName,
  hanja,
  children,
}: DayFactsProps) {
  const w = FORTUNE_WORDS[locale]
  const [before, after] = w.datesFollow
  return (
    <>
      <Facts
        items={[
          dateLabel,
          <Fragment key="day">
            {w.todayIs(dayName)}
            {locale === 'ko' && (
              <>
                {' '}
                <span title="오늘의 일진(한자)">({hanja})</span>
              </>
            )}
          </Fragment>,
        ]}
      />
      <Facts
        items={[
          <Fragment key="city">
            {before}
            <FortuneZoneCity serverZone={timeZone} serverDate={date} />
            {after}
          </Fragment>,
          ...(children ? [children] : []),
        ]}
      />
    </>
  )
}
