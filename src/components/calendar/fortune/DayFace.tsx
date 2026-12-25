/**
 * The look of one day, the same under the month, in the window of a day and beside the month on a laptop: one
 * big picture, one short sentence, a few things, the good hours and why, in this order. Everything else is
 * folded away under it (DayRead).
 *
 * Only for a day whose kind is known (`acts.kind`). A month stored before the thirteen kinds has none: DayRead
 * then shows the day as it always did, and no kind is guessed.
 */
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import { longestSpan } from '@/lib/calendar-engine/plain/hourSpan'
import type { DayActs, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { longDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { KindPicture } from '@/components/site/KindPicture'
import { Icon, MarkIcon } from './icons'
import { DateChip, DayNote } from './DayBits'
import {
  cx,
  dayNote,
  dayTitle,
  drawnState,
  iconClass,
  isGood,
  shortHours,
  wholeTimes,
} from './calendarView'
import styles from './FortuneCalendar.module.css'

/** The acts of a day that has a picture. */
export const picturedActs = (day: PlainDay): DayActs | null => (day.acts?.kind ? day.acts : null)

/**
 * The reasons that stand open and the ones that wait in the fold. Korean astrology first. Western astrology
 * tells the angle that speaks for the thing or against it, or that it could not be checked. When it has
 * nothing that counts, the open line is the other thing it speaks for that day, or that there is nothing; the
 * angle it only touched stays in the fold.
 */
export function dayWhy(acts: DayActs, locale: AppLocale): { shown: string[]; folded: string[] } {
  const { sajuWhy, skyWhy, skyExtra, note } = acts
  const counts = ['help', 'against', 'unknown'].includes(acts.skyState ?? '')
  const shown =
    acts.basis === 'none'
      ? [note]
      : [sajuWhy, counts ? skyWhy : (skyExtra ?? ui('skyNone', locale))]
  const text = (xs: Array<string | undefined>) => [...new Set(xs)].filter((x): x is string => !!x)
  return {
    shown: text(shown),
    folded: text([sajuWhy, skyWhy, skyExtra, note]).filter((x) => !shown.includes(x)),
  }
}

const SYSTEM =
  /^(?:Korean astrology \(saju\):|Western astrology:|By Western astrology|사주:|서양 점성술:|서양 점성술로는)/

/** One reason, with the name of the system it comes from in front. */
export function WhyText({ text }: { text: string }) {
  const name = SYSTEM.exec(text)?.[0]
  return (
    <span data-engine-text="">
      {name && <b>{name}</b>}
      {wholeTimes(text.slice(name?.length ?? 0))}
    </span>
  )
}

/** The strip shows the hours people are up: six in the morning to midnight. */
const STRIP = { from: 6 * 60, to: 24 * 60 }

/** Where the longest stretch of the good hours lies on the strip, from 0 to 1. */
export function stripSpan(hours: string | null): { from: number; to: number } | null {
  const s = longestSpan(hours)
  if (!s) return null
  const at = (t: number) =>
    (Math.min(Math.max(t, STRIP.from), STRIP.to) - STRIP.from) / (STRIP.to - STRIP.from)
  return { from: at(s.from), to: at(s.to > s.from ? s.to : s.to + 1440) }
}

/** The best hours of a day as words and as a strip from the morning sun to the moon. */
function Hours({ hours, locale: L }: { hours: string | null; locale: AppLocale }) {
  const span = stripSpan(hours)
  const words = shortHours(hours, L)
  if (!span || !words) return null
  return (
    <div className={styles.hours}>
      <p>
        {ui('hoursLabel', L)} <b data-engine-text="">{words}</b>
      </p>
      <div
        className={styles.strip}
        style={{ '--from': span.from, '--to': span.to } as CSSProperties}
        aria-hidden="true"
      >
        <Icon id="good" className={cx(styles.ic, styles.icGood)} />
        <span />
        <Icon id="night" className={styles.ic} />
      </div>
    </div>
  )
}

export function DayFace({
  day,
  acts,
  month,
  locale: L,
  todayIso,
  children,
}: {
  day: PlainDay
  acts: DayActs
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  /** Under the name of the day: what it was picked for. */
  children?: ReactNode
}) {
  const mark = drawnState(day.k)
  const isToday = day.iso === todayIso
  const crossed = acts.side === 'leave'
  const words = acts.words ?? [acts[crossed ? 'leave' : 'do']?.text ?? '']
  const { shown } = dayWhy(acts, L)
  return (
    <div className={styles.face}>
      <KindPicture
        kind={acts.kind!}
        young={acts.young}
        state={mark}
        size="large"
        className={styles.facePic}
      />
      <div className={cx(styles.dhead, styles.faceHead)}>
        <DateChip day={day} isToday={isToday} locale={L} />
        <div className={styles.vline}>
          <h2 className={styles.verdict}>{dayTitle(day, L)}</h2>
          <MarkIcon mark={mark} className={cx(styles.ic, styles.vicon, iconClass(mark))} />
        </div>
        <DayNote
          parts={[
            ...(acts.under ? [acts.under] : []),
            ...dayNote(day, month, L, { window: true, todayIso, hours: false }),
          ]}
          className={styles.grade}
        />
      </div>
      <span className={styles.vh}>
        {longDate(day.iso, L)}
        {isToday ? `, ${ui('today', L).toLowerCase()}` : ''}
      </span>
      {children}
      {words[0] && (
        <p className={styles.words}>
          <Icon id={crossed ? 'no' : 'yes'} className={cx(styles.ic, !crossed && styles.yes)} />
          <span>
            <span className={styles.vh}>{ui(crossed ? 'rowLeave' : 'rowDo', L)}: </span>
            <span data-engine-text="">
              {/* A row ends between two things, never inside one. */}
              {words.map((x, i) => (
                <Fragment key={x}>
                  {i > 0 && ' '}
                  <span className={styles.piece}>{i < words.length - 1 ? `${x} ·` : x}</span>
                </Fragment>
              ))}
            </span>
          </span>
        </p>
      )}
      {isGood(day) && day.iso >= todayIso && <Hours hours={day.hours} locale={L} />}
      {shown.length > 0 && (
        <div className={styles.whys}>
          <h3>{ui('whyHead', L)}</h3>
          {shown.map((x) => (
            <p key={x}>
              <WhyText text={x} />
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
