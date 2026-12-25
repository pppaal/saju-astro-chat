'use client'

/* 날 시트 — 표시한 날 하나의 한 줄 읽기 + 달력에 넣기 + "Why this day?" 접기.
   아래에서 올라오는 시트(컴퓨터에선 가운데). Esc · 바깥 누름 · 닫기 버튼으로 닫고, 연 자리로 포커스를
   돌려준다. 열려 있는 동안 페이지 스크롤을 잠근다. */

import { useEffect, useRef } from 'react'
import { CloseMark } from '@/components/site/icons'
import type { ViewDay, ViewLang } from '@/lib/destiny/yearReport/calendarViewTypes'
import { AddButtons, Pill, Press, WhyFold, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function DaySheet({
  day,
  lang,
  stamp,
  icsHref,
  onClose,
  whyOpen,
}: {
  day: ViewDay
  lang: ViewLang
  stamp: string
  /** 보관된 리포트의 .ics 링크(없으면 기기에서 만든다). */
  icsHref?: string | null
  onClose: () => void
  /** 처음부터 Why 를 펼친다(스크린샷 · 테스트). */
  whyOpen?: boolean
}) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  }, [onClose])

  useEffect(() => {
    const last = document.activeElement as HTMLElement | null
    // 스크롤을 잠그는 건 실제로 스크롤하는 <html>. html · body 가 height: 100%(globals.css)라
    // body 를 잠그면 문서가 한 화면으로 줄어 시트 뒤 페이지가 맨 위로 튄다.
    const root = document.documentElement
    const prevOverflow = root.style.overflow
    root.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeFn.current()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const f = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
      )
      if (!f.length) return
      const first = f[0]
      const end = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        end.focus()
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      root.style.overflow = prevOverflow
      last?.focus?.({ preventScroll: true })
    }
  }, [])

  const dateLine = [
    day.dateLong,
    day.timeLabel,
    day.around ? L('이 날 무렵', 'around this day') : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className={styles.sheet}>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`yr-sheet-${day.ref}`}
      >
        <div className={styles.grab} />
        <div className={styles.shBar}>
          <Press
            ref={closeRef}
            className={styles.iconbtn}
            onClick={onClose}
            aria-label={L('닫기', 'Close')}
          >
            <CloseMark />
          </Press>
        </div>
        <p className={styles.shDate}>{dateLine}</p>
        <h3 id={`yr-sheet-${day.ref}`} className={styles.shTitle}>
          {day.title}
        </h3>
        {day.ctx ? (
          <div className={styles.shCtx}>
            <Pill tone={day.ctx.tone}>{day.ctx.label}</Pill>
          </div>
        ) : null}
        <p className={styles.shLine}>{day.line}</p>
        {day.ics ? <AddButtons ev={day.ics} stamp={stamp} href={icsHref} /> : null}
        {day.note ? <p className={`${styles.fine} ${styles.shNote}`}>{day.note}</p> : null}
        <WhyFold
          summary={L('왜 이 날인가요?', 'Why this day?')}
          open={whyOpen}
          lang={lang}
          rows={[
            { label: L('사주 쪽', 'Saju side'), text: day.whySaju, tags: day.tagsSaju },
            { label: L('하늘 쪽', 'Sky side'), text: day.whySky, tags: day.tagsSky },
          ]}
        />
        <p className={`${styles.fine} ${styles.shFoot}`}>
          {L('읽기는 흐름이지 약속이 아니에요.', 'A reading is a tendency, not a promise.')}
        </p>
      </div>
    </div>
  )
}
