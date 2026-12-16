'use client'

/**
 * 시계 고르기(date basis) — "달력은 어느 곳의 시계를 쓸까요?"
 *
 *  - 지금 있는 곳(기본, 기기 존) / 태어난 곳. 출생 차트는 어느 쪽이든 태어난 곳 그대로다.
 *  - 고른 값은 dp_basis 쿠키에 남는다(다음 방문 · 다른 달 · 새로 고침에도 같다). 'Done' 을 누르면
 *    쿠키를 쓰고 화면을 새로 받는다(onApply). 'Cancel' · 바깥 탭 · Escape 는 바꾸지 않는다.
 *  - 모바일 바텀 시트 위에도 뜬다 — 그래서 FortuneCalendar 가 뿌리에 두고(data-inert-keep), Tab 은
 *    열려 있는 동안 이 안에서 돈다(FortuneCalendar 의 keydown).
 *
 * 판단은 없다 — 서버(resolveDayZone)가 정한 dayBasis 를 그대로 보인다.
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDayBasis } from '@/lib/calendar-engine/plain/plainTypes'
import { say, ui } from '@/lib/calendar-engine/plain/plainWords'
import type { DayBasis } from '@/lib/datetime/dayBasisShared'
import { cx } from './calendarView'
import styles from './FortuneCalendar.module.css'

export interface ClockChoiceProps {
  open: boolean
  basis: PlainDayBasis
  locale: AppLocale
  /** 고른 뒤 새로 받는 중 — 버튼을 잠그고 안내를 띄운다. */
  applying: boolean
  boxRef: RefObject<HTMLDivElement | null>
  onClose: () => void
  onApply: (choice: DayBasis) => void
}

export function ClockChoice({
  open,
  basis,
  locale: L,
  applying,
  boxRef,
  onClose,
  onApply,
}: ClockChoiceProps) {
  const [choice, setChoice] = useState<DayBasis>(basis.basis)
  const firstRef = useRef<HTMLInputElement>(null)

  // 열 때마다 지금 기준에서 시작하고, 고른 항목에 포커스.
  useEffect(() => {
    if (!open) return
    setChoice(basis.basis)
    const id = window.requestAnimationFrame(() => {
      const checked = boxRef.current?.querySelector<HTMLInputElement>('input:checked')
      ;(checked ?? firstRef.current)?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(id)
  }, [open, basis.basis, boxRef])

  return (
    <div
      className={styles.pop}
      hidden={!open}
      data-inert-keep="1"
      onClick={(e) => {
        if (e.target === e.currentTarget && !applying) onClose()
      }}
    >
      <div
        ref={boxRef}
        className={styles.popc}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fc-clock-title"
      >
        <p id="fc-clock-title" className={styles.popt}>
          {ui('clockTitle', L)}
        </p>
        <div role="radiogroup" aria-labelledby="fc-clock-title">
          <label className={styles.opt}>
            <input
              ref={firstRef}
              type="radio"
              name="fc-clock"
              value="here"
              checked={choice === 'here'}
              disabled={applying}
              onChange={() => setChoice('here')}
            />
            <span>{say.clockOptHere(basis.hereCity, L)}</span>
          </label>
          <label className={styles.opt}>
            <input
              type="radio"
              name="fc-clock"
              value="birth"
              checked={choice === 'birth'}
              disabled={applying}
              onChange={() => setChoice('birth')}
            />
            <span>{say.clockOptBirth(basis.birthCity, L)}</span>
          </label>
        </div>
        <p className={styles.popn}>{say.clockNote(basis.birthCity, L)}</p>
        {applying && (
          <p className={styles.popn} role="status">
            {ui('clockUpdating', L)}
          </p>
        )}
        <div className={styles.popActions}>
          <button
            type="button"
            className={cx(styles.btn, styles.ghost)}
            disabled={applying}
            onClick={onClose}
          >
            {ui('clockCancel', L)}
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={applying}
            onClick={() => onApply(choice)}
          >
            {ui('clockDone', L)}
          </button>
        </div>
      </div>
    </div>
  )
}
