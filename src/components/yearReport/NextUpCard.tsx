'use client'

/* "지금" 카드 — 보는 사람의 오늘로 지금 든 구간 + 다가오는 날(산 뒤 첫 화면). now 를 주입할 수 있다
   (없으면 공용 상태의 오늘 — 서버 값으로 그리고 마운트 뒤 기기 시계). */

import {
  nextUpRows,
  todayInTz,
  type YearCalendarView,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { DateTile, PenMark, Pill, Press, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function NextUpCard({
  view,
  tz,
  now,
}: {
  view: Pick<YearCalendarView, 'lang' | 'spans' | 'order' | 'days' | 'yearName'> &
    Partial<Pick<YearCalendarView, 'year'>>
  tz: string
  now?: Date
}) {
  const ctx = useYearCalendar()
  const today = now ? todayInTz(now, tz) : ctx.today
  const rows = nextUpRows(view, today)
  const L = (ko: string, en: string) => pick(view.lang, ko, en)
  return (
    <div className={styles.next} aria-live="polite" data-testid="yr-nextup">
      {rows.length === 0 ? (
        <p className={styles.s}>
          {L(
            `${view.yearName}의 해가 끝났어요. 언제든 다시 돌아볼 수 있어요.`,
            `Your ${view.yearName} year is complete. Scroll back through it any time.`
          )}
        </p>
      ) : null}
      {rows.map((r, i) => (
        <div key={r.kind === 'span' ? r.anchor : r.ref}>
          {i > 0 ? <hr /> : null}
          {r.kind === 'span' ? (
            <a className={styles.row} href={`#${r.anchor}`}>
              <Pill tone={r.tone}>{r.pill}</Pill>
              <span>
                <span className={styles.t}>{r.title}</span>
                <br />
                <span className={styles.s}>{r.sub}</span>
                {r.note ? <span className={styles.nowNote}>{r.note}</span> : null}
                {r.do ? <span className={styles.nowDo}>{r.do}</span> : null}
              </span>
              <span className={styles.go}>
                <PenMark id="right" />
              </span>
            </a>
          ) : (
            <DayRow refKey={r.ref} label={r.label} when={r.when} view={view} />
          )}
        </div>
      ))}
    </div>
  )
}

function DayRow({
  refKey,
  label,
  when,
  view,
}: {
  refKey: string
  label: string
  /** 오늘이 아닌 날 — 남은 때. 그 날의 한 줄('오늘 밤 …')은 그날만 보여 준다. */
  when: string | null
  view: Pick<YearCalendarView, 'days'>
}) {
  const { openDay } = useYearCalendar()
  const d = view.days[refKey]
  if (!d) return null
  return (
    <Press className={styles.row} onClick={() => openDay(refKey)}>
      <DateTile tile={d.tile} />
      <span>
        <span className={styles.lbl}>{label}</span>
        <br />
        <span className={styles.t}>{d.title}</span>
        <br />
        <span className={styles.s}>
          {when ?? ''}
          {when && d.timeLabel ? ' · ' : ''}
          {d.timeLabel ? (when ? d.timeLabel : `${d.timeLabel} · `) : ''}
          {when ? '' : d.line}
        </span>
      </span>
      <span className={styles.go}>
        <PenMark id="right" />
      </span>
    </Press>
  )
}
