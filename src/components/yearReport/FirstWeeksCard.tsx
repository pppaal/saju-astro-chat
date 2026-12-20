'use client'

/* /2027 무료 미리보기의 첫 중요한 몇 주(성장 계획 #6) — 날짜 + 삶의 쪽 칩을 먼저, 그 밑에 열린 세 줄
   (한국 사주 → 영역 · 내 출생 차트 → 영역 · 같은 삶의 쪽: 영역, 날짜). 나머지(제목 · 한 줄 · 해 볼 일 ·
   정점 날 · 달력에 넣기 · 이유 접기)는 보관된 리포트의 StretchCard 와 같은 값이다. 보관된 리포트의 카드는
   바꾸지 않는다 — 산 리포트가 담는 것은 그대로. */

import type {
  ViewLang,
  ViewStretch,
  YearPreviewView,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { AddButtons, DateTile, IconChev, Pill, WhyFold, cx, pick } from './ui'
import styles from './yearCalendar.module.css'

type Cross = NonNullable<YearPreviewView['cross']>

/** 'Same part of life: Work, Apr 6 – May 4' — 날짜 범위는 한 줄로(폰에서 'Mar' / '4' 로 끊기지 않게). */
function sameLine(text: string, range: string) {
  if (!range || !text.endsWith(range)) return text
  return (
    <>
      {text.slice(0, text.length - range.length)}
      <span className={styles.nw}>{range}</span>
    </>
  )
}

function SideIcon({ side }: { side: Cross['rows'][number]['side'] | 'same' }) {
  if (side === 'saju')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <g fill="currentColor">
          <rect x="3" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="8.1" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="13.2" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="18.3" y="5" width="3.2" height="14" rx="1.2" opacity=".45" />
        </g>
      </svg>
    )
  if (side === 'sky')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <ellipse
          cx="12"
          cy="12"
          rx="9.5"
          ry="4.2"
          transform="rotate(-20 12 12)"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="12" cy="12" r="3.4" fill="currentColor" />
        <circle cx="20" cy="8.6" r="1.7" fill="currentColor" />
      </svg>
    )
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 9.5h12M6 14.5h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export default function FirstWeeksCard({
  s,
  cross,
  label,
  lang,
  stamp,
}: {
  s: ViewStretch
  cross: Cross
  /** 'Your first key weeks: Apr 6 – May 4, work' — 카드의 접근 이름. */
  label: string | null
  lang: ViewLang
  stamp: string
}) {
  const { openDay, icsHref } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <article
      className={cx(styles.st, styles.kw)}
      id={s.anchor}
      aria-labelledby={label ? undefined : `${s.anchor}-t`}
      aria-label={label ?? undefined}
      data-testid="year-preview-first"
    >
      <p className={styles.kwKicker}>{cross.kicker}</p>
      <h2 id={`${s.anchor}-t`} className={styles.kwRange}>
        {s.rangeLabel} <span className={styles.kwArea}>{cross.area}</span>
      </h2>
      <p className={styles.kwMeta}>
        <span>{s.lengthLabel}</span>
        <Pill tone={s.tone}>{s.pill}</Pill>
      </p>
      <ul className={styles.cross} data-testid="year-preview-cross">
        {cross.rows.map((r) => (
          <li key={r.side} className={r.side === 'saju' ? styles.crossSaju : styles.crossSky}>
            <SideIcon side={r.side} />
            <span>
              {r.who}{' '}
              <span className={styles.crossArr} aria-hidden="true">
                →
              </span>
              <span className={styles.sr}>{L(' 가리키는 쪽: ', ' points at ')}</span> {r.area}
            </span>
          </li>
        ))}
        <li className={styles.crossSame}>
          <SideIcon side="same" />
          <span>{sameLine(cross.same, s.rangeLabel)}</span>
        </li>
      </ul>
      <h3 className={styles.stTitle}>{s.title}</h3>
      <p className={styles.stLine}>{s.line}</p>
      <p className={styles.stDo}>{s.do}</p>
      {s.peak ? (
        <button type="button" className={styles.peak} onClick={() => openDay(s.peak!.ref)}>
          <DateTile tile={s.peak.tile} />
          <span>
            <b>{s.peak.label}</b>
            <span className={styles.peakSub}>{s.peak.title}</span>
          </span>
          <span className={styles.go}>
            <IconChev />
          </span>
        </button>
      ) : null}
      <AddButtons ev={s.ics} stamp={stamp} href={icsHref?.(s.ref)} />
      <WhyFold
        summary={cross.why}
        lang={lang}
        rows={[
          { label: cross.rows[0].who, text: s.whySaju, tags: s.tagsSaju },
          { label: cross.rows[1].who, text: s.whySky, tags: s.tagsSky },
          { label: s.whyToneLabel, text: s.whyTone },
        ]}
      />
    </article>
  )
}
