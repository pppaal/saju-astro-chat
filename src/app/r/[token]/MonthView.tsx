import { Curve } from '@/components/personal/Curve'
import { FactList } from '@/components/personal/FactList'
import { MonthSheet } from '@/components/personal/MonthSheet'
import { KindPicture } from '@/components/site/KindPicture'
import type { SiteLocale } from '@/components/site/links'
import { decodeMarks } from '@/lib/share/dayMarks'
import type { CalendarShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

/** "Best day: Fri, Dec 11. …" as a label and what belongs to it. */
function inTwo(line: string) {
  const [, label, value] = /^([^:]{2,24}): (.+)$/s.exec(line) ?? []
  return label ? { label, value } : null
}

/**
 * Somebody's month from the calendar, and the picture of its best day. Links from before the thirteen kinds
 * have no picture, and links from before the marks have a curve instead of the days.
 */
export function MonthView({
  reading,
  locale,
}: {
  reading: CalendarShareLinkPayload
  locale: SiteLocale
}) {
  const { periodLabel, headline, curve, markerIndex, marks, firstDow, best } = reading
  const highlights = reading.highlights?.slice(0, 5) ?? []
  const kinds = firstDow === undefined ? null : decodeMarks(marks)
  const { compared, curve: alt } = SHARED_WORDS[locale].month
  const facts = highlights.map(inTwo)
  return (
    <SharedPage locale={locale} kind="calendar" title={headline || periodLabel} own="/calendar">
      {kinds ? (
        <MonthSheet locale={locale} title={periodLabel} kinds={kinds} firstDow={firstDow ?? 0} />
      ) : (
        <>
          <h2>{periodLabel}</h2>
          {curve && (
            <Curve
              values={curve}
              alt={alt}
              now={
                markerIndex === undefined
                  ? undefined
                  : { at: markerIndex / (curve.length - 1), label: SHARED_WORDS[locale].life.now }
              }
            />
          )}
        </>
      )}
      {kinds && best && (
        <div className={styles.pictured}>
          <KindPicture kind={best.kind} young={best.young} state="best" size="large" />
          <h2>{best.title}</h2>
        </div>
      )}
      {facts.every((fact) => fact !== null) ? (
        facts.length > 0 && <FactList items={facts} />
      ) : (
        <ul>
          {highlights.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {kinds && <p className={styles.note}>{compared}</p>}
    </SharedPage>
  )
}
