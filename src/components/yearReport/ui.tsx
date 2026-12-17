'use client'

/* 신년 리포트 v3 — 작은 공용 조각: 아이콘 · 날짜 타일 · 태그 · Why 접기 · 달력에 넣기 버튼 ·
   작은 달력 · 범례 · 윗줄. 화면 모델(calendarViewTypes)만 읽는다. */

import type { ReactNode } from 'react'
import Link from 'next/link'
import { buildIcs, googleCalendarUrl, type IcsEvent } from '@/lib/destiny/yearReport/ics'
import type { ViewLang, ViewMonth, ViewTile } from '@/lib/destiny/yearReport/calendarViewTypes'
import styles from './yearCalendar.module.css'

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ')
export const pick = (lang: ViewLang, ko: string, en: string) => (lang === 'ko' ? ko : en)
export const hasCjk = (s: string) => /[㐀-鿿가-힯]/.test(s)

// ── EN 화면엔 한글 · 한자를 보이지 않는다 ──
// 엔진 태그(calendarModel)는 EN 에도 간지 한자를 앞에 붙인다('壬寅 Water Tiger month', '壬丁 combine · day
// stem', 'day master 丁 yin Fire', '입춘 立春 Ipchun'). 영어 방문자에겐 읽을 수 없는 글자라, 화면에 그리기
// 직전에 영어로 바꾼다 — 뒤에 이미 영어 이름이 있으면 한자만 빼고, 없으면 오행 · 띠 이름으로 옮기고, 그 밖의
// 한글 · 한자(입춘 · 설날 · 立春)는 뺀다(바로 뒤에 영어 이름 Ipchun · Seollal 이 있다). KO 는 그대로 둔다.

const CJK_RUN = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/g

const STEM_EN: Readonly<Record<string, string>> = {
  甲: 'Wood',
  乙: 'Wood',
  丙: 'Fire',
  丁: 'Fire',
  戊: 'Earth',
  己: 'Earth',
  庚: 'Metal',
  辛: 'Metal',
  壬: 'Water',
  癸: 'Water',
}
const BRANCH_EN: Readonly<Record<string, string>> = {
  子: 'Rat',
  丑: 'Ox',
  寅: 'Tiger',
  卯: 'Rabbit',
  辰: 'Dragon',
  巳: 'Snake',
  午: 'Horse',
  未: 'Goat',
  申: 'Monkey',
  酉: 'Rooster',
  戌: 'Dog',
  亥: 'Pig',
}

/** 간지 한자 묶음 → 영어('丙午' → 'Fire Horse', '壬丁' → 'Water–Fire', '辰酉' → 'Dragon–Rooster').
 *  간지가 아닌 글자(한글 · 다른 한자)가 섞이면 ''. */
function ganzhiWords(run: string): string {
  const cs = [...run]
  if (cs.length === 2 && STEM_EN[cs[0]] && BRANCH_EN[cs[1]])
    return `${STEM_EN[cs[0]]} ${BRANCH_EN[cs[1]]}`
  if (!cs.every((c) => STEM_EN[c] || BRANCH_EN[c])) return ''
  return cs.map((c) => STEM_EN[c] ?? BRANCH_EN[c]).join('–')
}

/** EN 화면용 태그 — 한글 · 한자를 영어로 바꾸거나 뺀다. 남는 게 없으면 ''(호출부가 태그를 버린다). */
export function enTagText(s: string): string {
  if (!s.match(CJK_RUN)) return s
  const out = s.replace(CJK_RUN, (run: string, at: number, whole: string) => {
    const rest = whole.slice(at + run.length).trimStart()
    const words = ganzhiWords(run)
    if (!words) return ''
    // 뒤에 이미 영어 이름이 있다('丙午 Fire Horse month') — 한자만 뺀다.
    if (rest.toLowerCase().startsWith(words.toLowerCase())) return ''
    // 'day master 丁 yin Fire' — 한 글자 천간 뒤에 음양 + 그 오행이 바로 온다.
    if (STEM_EN[run] && new RegExp(`^(yin|yang)\\s+${STEM_EN[run]}\\b`, 'i').test(rest)) return ''
    return words
  })
  return out
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s·=,:;–-]+/, '')
    .trim()
}

/** 화면 언어에 맞춘 태그 목록 — EN 은 enTagText 를 거쳐 빈 태그를 버린다. */
export function tagsFor(lang: ViewLang, list: string[]): string[] {
  if (lang !== 'en') return list
  return list.map(enTagText).filter(Boolean)
}

/** 인장 두 글자 — KO 는 세운 간지(丁 未), EN 은 한자 대신 해 숫자 두 줄('20' '27'). */
export function sealFor(lang: ViewLang, seal: [string, string], year: number): [string, string] {
  if (lang !== 'en') return seal
  const y = String(year)
  return [y.slice(0, 2), y.slice(2)]
}

// ── 아이콘 ──

const svg = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  viewBox: '0 0 24 24',
}

export const IconPlus = () => (
  <svg {...svg}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17M12 13v5M9.5 15.5h5" />
  </svg>
)
export const IconChev = () => (
  <svg {...svg} width="20" height="20">
    <path d="m9 6 6 6-6 6" />
  </svg>
)
export const IconLeft = () => (
  <svg {...svg}>
    <path d="m15 6-6 6 6 6" />
  </svg>
)
export const IconRight = () => (
  <svg {...svg}>
    <path d="m9 6 6 6-6 6" />
  </svg>
)
export const IconDown = () => (
  <svg {...svg}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
export const IconX = () => (
  <svg {...svg} width="22" height="22">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)
export const IconCheck = () => (
  <svg {...svg} strokeWidth={2.4}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)
export const IconLogo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect
      x="3"
      y="4.5"
      width="18"
      height="16"
      rx="4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path d="M8 3v3.5M16 3v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="13.5" r="2.6" fill="#C8352B" />
  </svg>
)

// ── 조각 ──

export function DateTile({ tile }: { tile: ViewTile }) {
  return (
    <span className={styles.tile}>
      <span className={styles.tm}>{tile.m}</span>
      <span className={styles.td}>{tile.d}</span>
      <span className={styles.tw}>{tile.w}</span>
    </span>
  )
}

export function Tags({ list, lang }: { list: string[]; lang?: ViewLang }) {
  const shown = lang ? tagsFor(lang, list) : list
  if (!shown.length) return null
  return (
    <div className={styles.tags}>
      {shown.map((t, i) => (
        <span key={`${i}-${t}`} className={hasCjk(t) ? styles.cjk : undefined}>
          {t}
        </span>
      ))}
    </div>
  )
}

export function WhyFold({
  summary,
  rows,
  open,
  lang,
}: {
  summary: string
  rows: Array<{ label: string; text: string; tags?: string[] }>
  open?: boolean
  /** 태그를 화면 언어에 맞춘다(EN 은 한글 · 한자 없이). */
  lang?: ViewLang
}) {
  return (
    <details className={styles.why} open={open}>
      <summary>
        {summary}
        <IconDown />
      </summary>
      <div className={styles.whyrows}>
        {rows.map((r) => (
          <div key={r.label} className={styles.whyrow}>
            <b>{r.label}</b>
            <div>
              <p>{r.text}</p>
              <Tags list={r.tags ?? []} lang={lang} />
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}

/** .ics 하나(또는 여럿)를 기기에 저장. */
export function downloadIcs(events: IcsEvent[], stamp: string, fileName: string): void {
  const blob = new Blob([buildIcs(events, stamp)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
    a.remove()
  }, 500)
}

/** "Apple / Outlook"(.ics) + "Google"(템플릿 링크 — 클라이언트에서 만든다).
 *  href 가 있으면(보관된 리포트) .ics 는 서버 라우트 링크 — 휴대폰에서 누르면 캘린더 "추가" 화면이
 *  바로 뜬다. 없으면(미리보기) 기기에서 파일을 만들어 저장한다. */
export function AddButtons({
  ev,
  stamp,
  href,
}: {
  ev: IcsEvent
  stamp: string
  href?: string | null
}) {
  return (
    <div className={styles.adds}>
      {href ? (
        <a className={styles.btn} href={href}>
          <IconPlus />
          Apple / Outlook
        </a>
      ) : (
        <button
          type="button"
          className={styles.btn}
          onClick={() => downloadIcs([ev], stamp, ev.file)}
        >
          <IconPlus />
          Apple / Outlook
        </button>
      )}
      <a
        className={styles.btn}
        target="_blank"
        rel="noopener noreferrer"
        href={googleCalendarUrl(ev)}
      >
        <IconPlus />
        Google
      </a>
    </div>
  )
}

export function Pill({
  tone,
  children,
  className,
}: {
  tone: 'clear' | 'mixed' | 'call'
  children: ReactNode
  className?: string
}) {
  return <span className={cx(styles.pill, styles[tone], className)}>{children}</span>
}

const WEEK = {
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
} as const

/** 한 장 달력의 작은 달. onOpen 이 있으면 누르면 그 달을 연다. */
export function MiniMonth({
  month,
  lang,
  onOpen,
  openLabel,
}: {
  month: ViewMonth
  lang: ViewLang
  onOpen?: (key: string) => void
  openLabel?: string
}) {
  const inner = (
    <>
      <h3>
        {month.miniTitle}
        {month.miniYear ? <small>{month.miniYear}</small> : null}
      </h3>
      <div className={styles.mg} aria-hidden={onOpen ? true : undefined}>
        {WEEK[lang].map((w, i) => (
          <span key={`w${i}`} className={styles.wd}>
            {w}
          </span>
        ))}
        {Array.from({ length: month.lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {month.cells.map((c) => (
          <span
            key={c.date}
            className={cx(
              styles.mc,
              c.out && styles.out,
              c.tone && styles[c.tone],
              c.rs && styles.rs,
              c.re && styles.re,
              c.mark && styles[c.mark]
            )}
          >
            {c.day}
          </span>
        ))}
      </div>
    </>
  )
  if (!onOpen) return <div className={styles.mini}>{inner}</div>
  return (
    <button
      type="button"
      className={styles.mini}
      onClick={() => onOpen(month.key)}
      aria-label={openLabel ?? `${month.name} ${month.year}`}
    >
      {inner}
    </button>
  )
}

export function Legend({ lang }: { lang: ViewLang }) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <div className={styles.legend}>
      <span>
        <i className={cx(styles.sw, styles.clear)} />
        <b>{L('또렷', 'Clear')}</b> {L('둘이 같은 쪽을 가리켜요', 'both point the same way')}
      </span>
      <span>
        <i className={cx(styles.sw, styles.mixed)} />
        <b>{L('섞임', 'Mixed')}</b>{' '}
        {L('같은 삶의 쪽, 다른 당김', 'same part of life, different pull')}
      </span>
      <span>
        <i className={cx(styles.sw, styles.call)} />
        <b>{L('내가 정해요', 'Your call')}</b> {L('둘이 만나지 않아요', 'they don’t line up')}
      </span>
      <span>
        <i className={cx(styles.sw, styles.ring)} />
        {L('표시한 날', 'Marked day')}
      </span>
      <span>
        <i className={cx(styles.sw, styles.new)} />
        {lang === 'ko' ? (
          <>
            사주의 새해 <span className={styles.cjk}>입춘</span>
          </>
        ) : (
          'Korean new year (Ipchun)'
        )}
      </span>
    </div>
  )
}

/** 윗줄 — 홈으로 가는 이름표 + "Your 2027 · Central time". */
export function Topbar({ lang, year, tzName }: { lang: ViewLang; year: number; tzName?: string }) {
  return (
    <header className={styles.topbar}>
      <Link className={styles.brand} href="/">
        <IconLogo />
        DestinyPal
      </Link>
      <span className={styles.who}>
        <b>{pick(lang, `나의 ${year}`, `Your ${year}`)}</b>
        {tzName ? ` · ${tzName}` : ''}
      </span>
    </header>
  )
}
