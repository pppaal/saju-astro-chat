import { Curve } from '@/components/personal/Curve'
import { DayMark, DayMarkShapes, markOf } from '@/components/personal/DayMark'
import type { SiteLocale } from '@/components/site/links'
import { drawnTitle } from '@/lib/calendar-engine/plain/plainWords'
import type { DayShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

/** One of somebody's days. Links from before the marks have a number and a curve instead. */
export function DayView({ reading, locale }: { reading: DayShareLinkPayload; locale: SiteLocale }) {
  const { dateLabel, headline, subline, mark, score, curve, markerIndex } = reading
  const words = SHARED_WORDS[locale].day
  const drawn = mark && markOf(mark)
  return (
    <SharedPage locale={locale} kind="day" title={headline} own="/calendar">
      <div
        className={styles.day}
        data-testid={mark ? 'share-day-mark' : undefined}
        data-drawn={drawn || undefined}
      >
        {drawn && (
          <>
            <DayMarkShapes />
            <DayMark mark={drawn} size={76} />
          </>
        )}
        <div>
          <p>{dateLabel}</p>
          <h2>{mark ? drawnTitle(mark, locale) : words.score(score)}</h2>
        </div>
        {subline && <p>{subline}</p>}
      </div>
      {!mark && curve && markerIndex !== undefined && (
        <Curve
          values={curve}
          alt={words.curve}
          now={{ at: markerIndex / (curve.length - 1), label: words.here }}
        />
      )}
    </SharedPage>
  )
}
