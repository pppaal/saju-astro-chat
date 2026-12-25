'use client'

/* 구간 카드 — 결 알약 · 영역 · 날짜(큰 글씨) · 제목 · 한 줄 · 할 일 · 정점 날 · 달력에 넣기 · Why 접기. */

import type { ViewLang, ViewStretch } from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { AddButtons, DateTile, PenMark, Pill, Press, WhyFold, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function StretchCard({
  s,
  lang,
  stamp,
  whyOpen,
}: {
  s: ViewStretch
  lang: ViewLang
  stamp: string
  whyOpen?: boolean
}) {
  const { openDay, icsHref } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <article className={styles.st} id={s.anchor} aria-labelledby={`${s.anchor}-t`}>
      <div className={styles.stTop}>
        <Pill tone={s.tone}>{s.pill}</Pill>
        <span className={styles.area}>{s.areaLabel}</span>
      </div>
      <p className={styles.stDates}>
        {s.fromLabel}
        <span className={styles.arr} role="img" aria-label={L('부터', 'to')}>
          <PenMark id="to" />
        </span>
        {s.toLabel}
        <small>{s.lengthLabel}</small>
      </p>
      <h3 id={`${s.anchor}-t`} className={styles.stTitle}>
        {s.title}
      </h3>
      <p className={styles.stLine}>{s.line}</p>
      <p className={styles.stDo}>{s.do}</p>
      {s.peak ? (
        <Press className={styles.peak} onClick={() => openDay(s.peak!.ref)}>
          <DateTile tile={s.peak.tile} />
          <span>
            <b>{s.peak.label}</b>
            <span className={styles.peakSub}>{s.peak.title}</span>
          </span>
          <span className={styles.go}>
            <PenMark id="right" />
          </span>
        </Press>
      ) : null}
      <AddButtons ev={s.ics} stamp={stamp} href={icsHref?.(s.ref)} />
      <WhyFold
        summary={L('왜 이 구간인가요?', 'Why this stretch?')}
        open={whyOpen}
        lang={lang}
        rows={[
          { label: L('사주 쪽', 'Saju side'), text: s.whySaju, tags: s.tagsSaju },
          { label: L('하늘 쪽', 'Sky side'), text: s.whySky, tags: s.tagsSky },
          { label: s.whyToneLabel, text: s.whyTone },
        ]}
      />
    </article>
  )
}
