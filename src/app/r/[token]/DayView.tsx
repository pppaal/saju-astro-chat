import { Curve } from '@/components/personal/Curve'
import { DayMark, DayMarkShapes, markOf } from '@/components/personal/DayMark'
import { KindPicture } from '@/components/site/KindPicture'
import type { SiteLocale } from '@/components/site/links'
import { drawnState, drawnTitle } from '@/lib/calendar-engine/plain/plainWords'
import type { DayShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

/**
 * One of somebody's days: its name, its picture and one line. Links from before the thirteen kinds have the
 * mark and their sentence, and links from before the marks have a number and a curve.
 */
export function DayView({ reading, locale }: { reading: DayShareLinkPayload; locale: SiteLocale }) {
  const { dateLabel, headline, subline, mark, act, score, curve, markerIndex } = reading
  const words = SHARED_WORDS[locale].day
  const drawn = mark && markOf(mark)
  if (mark && act)
    return (
      <SharedPage locale={locale} kind="day" title={act.title} own="/calendar">
        <div className={styles.pictured} data-testid="share-day-kind">
          <KindPicture
            kind={act.kind}
            young={act.young}
            state={drawnState(mark)}
            size="large"
            first
          />
          <p>{dateLabel}</p>
          <p className={styles.lead}>{headline}</p>
        </div>
      </SharedPage>
    )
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
