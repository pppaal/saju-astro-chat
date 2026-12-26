'use client'

/**
 * 'What do you need a day for?' — one closed line under the month. Somebody picks a thing (a first date, a
 * hard talk, a job interview …) and gets up to three dates still to come in the month on the page, each with
 * its reason, and one day to stay away from. Its words never say that these are all the good days, or the best. A date opens the window of that day, like a day of the grid, and
 * tells it what it was picked for: the window says so first.
 *
 * Which day fits what is decided on the server (lib/calendar-engine/plain/dayPurpose.ts); here only the days
 * that are over fall away (calendarView.purposeAnswer). The thing somebody picked never leaves the phone,
 * unless they send that day to a friend.
 */
import { useEffect, useRef, useState } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainMonth, PurposeId } from '@/lib/calendar-engine/plain/plainTypes'
import {
  addMonths,
  drawnState,
  drawnTitle,
  monthName,
  say,
  shortDate,
  ui,
} from '@/lib/calendar-engine/plain/plainWords'
import { Button } from '@/components/site/Button'
import { KindPicture } from '@/components/site/KindPicture'
import {
  cx,
  iconClass,
  monthPhase,
  purposeAnswer,
  type PurposeDate,
  type PurposePick,
} from './calendarView'
import { Fold } from './Fold'
import { Icon, MarkIcon } from './icons'
import { Press } from './Press'
import styles from './FortuneCalendar.module.css'

export function PurposeRow({
  month,
  next,
  locale: L,
  todayIso,
  onOpen,
  onNext,
}: {
  month: PlainMonth
  /** The month after it, when the page has it already. */
  next?: PlainMonth
  locale: AppLocale
  todayIso: string
  onOpen: (iso: string, trigger: HTMLElement, pick: PurposePick) => void
  /** To the next month. Left out at the end of what the calendar shows. */
  onNext?: () => void
}) {
  const [picked, setPicked] = useState<PurposeId | null>(null)
  // Kept here: a month that is over has no such line, and the next one opens it as it was.
  const [open, setOpen] = useState(false)
  const chosen = useRef<HTMLDivElement>(null)
  // The answer stands under all the buttons: on a small phone that is below the screen, and a tap that only
  // turns a button dark looks like a tap that did nothing. So the page moves until the answer can be read.
  const found = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!picked) return
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    found.current?.scrollIntoView?.({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [picked])
  // The button to the next month is gone once that month is here: the thing that was picked takes the focus.
  const went = useRef(false)
  useEffect(() => {
    if (!went.current) return
    went.current = false
    chosen.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({
      preventScroll: true,
    })
  }, [month.ym])

  const phase = monthPhase(month.ym, todayIso)
  if (!month.purposes?.length || phase === 'past') return null
  const answer = picked && purposeAnswer(month, next, picked, todayIso, L)
  const thing = month.purposes.find((p) => p.id === picked)
  const label = thing?.label ?? ''
  /** This month's dates in one list, the day to stay away from last. */
  const here = answer ? [...answer.days, ...(answer.not ? [answer.not] : [])] : []
  const nextName = monthName(Number(addMonths(month.ym, 1).slice(5)), L)

  const row = (date: PurposeDate) => {
    const { day, why, word } = date
    const mark = drawnState(day.k)
    return (
      <Press
        className={styles.date}
        data-purpose-day={day.iso}
        onClick={(e) => onOpen(day.iso, e.currentTarget, { ...date, label })}
      >
        <b>
          {day.iso === todayIso ? ui('today', L) : shortDate(day.iso, L)}
          {/* The mark is a drawing; the grid says it in words, so this list does too. */}
          {mark !== 'none' && <span className={styles.vh}>, {drawnTitle(day.k, L)}, </span>}
          <MarkIcon mark={mark} className={cx(styles.ic, iconClass(mark))} />
          {day.iso.startsWith(month.ym) && <small>{ui(word, L)}</small>}
        </b>
        <span data-engine-text="">{why}</span>
        <Icon id="right" className={styles.arrow} />
      </Press>
    )
  }

  return (
    <div className={styles.need} data-testid="purpose">
      <Fold
        title={ui('purposeTitle', L)}
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <div className={styles.things} ref={chosen} role="group" aria-label={ui('purposeTitle', L)}>
          {month.purposes.map((p) => (
            <Press
              key={p.id}
              className={cx(styles.thing, p.kind && styles.thingPic)}
              aria-pressed={p.id === picked}
              data-purpose={p.id}
              onClick={() => setPicked(p.id === picked ? null : p.id)}
            >
              {/* A thing is not a day: no mark, so no sign and the plain ground. */}
              {p.kind && (
                <KindPicture
                  kind={p.kind}
                  young={p.id === 'friend' || p.id === 'school'}
                  state="none"
                  size="small"
                />
              )}
              <span>
                {p.label}
                {/* A row ends after a dot, it never begins with one. */}
                {p.hint && <small>{p.hint.replaceAll(' · ', '\u00a0· ')}</small>}
              </span>
            </Press>
          ))}
        </div>
        <div className={styles.found} aria-live="polite" ref={found}>
          {answer && (
            <>
              {answer.days.length === 0 && (
                <p>{thing?.empty ?? say.purposeNone(month.name, phase === 'now', L)}</p>
              )}
              {here.length > 0 && (
                <ul>
                  {here.map((x) => (
                    <li key={x.day.iso}>{row(x)}</li>
                  ))}
                </ul>
              )}
              {answer.next && (
                <>
                  <p>{say.purposeNext(nextName, L)}</p>
                  <ul>
                    <li>{row(answer.next)}</li>
                  </ul>
                </>
              )}
              {answer.days.length === 0 && !answer.next && onNext && (
                <Button
                  kind="second"
                  compact
                  onClick={() => {
                    went.current = true
                    onNext()
                  }}
                >
                  {say.purposeLook(nextName, L)}
                </Button>
              )}
            </>
          )}
        </div>
      </Fold>
    </div>
  )
}
