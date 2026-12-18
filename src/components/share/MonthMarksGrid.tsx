/**
 * 공유 페이지(/r/{token})의 달력 칸 — 쉬운 달력 'Share my month' 가 보낸 날 표시(marks)를 그린다.
 * 서버 컴포넌트(상태 없음). 날짜 숫자 · 아이콘 · 범례뿐이고 점수 · 근거 · 출생 정보는 없다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import { dowHeads } from '@/lib/calendar-engine/plain/plainWords'
import {
  MARK_KINDS,
  MARK_WORDS,
  markDataUri,
  monthCells,
  type MarkKind,
  type MarkPalette,
} from '@/lib/share/dayMarks'

const INK = '#211f1b'
const MUTE = '#9a9384'
const CELL_BG = '#FFFDF8'
const SOFT: Partial<Record<MarkKind, string>> = {
  best: '#fff0d4',
  good: '#fff7e8',
  easy: '#eef2f6',
}

export function MonthMarksGrid({
  kinds,
  firstDow,
  locale,
  palette,
}: {
  kinds: MarkKind[]
  firstDow: number
  locale: AppLocale
  palette: MarkPalette
}) {
  const rows = monthCells(kinds, firstDow)
  const heads = dowHeads(locale)
  const icon = (k: MarkKind, bg: string) => markDataUri(k, { ...palette, cutout: bg })
  return (
    <div data-testid="share-month-grid" style={{ marginTop: 26, textAlign: 'left' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 4,
          fontSize: 11,
          letterSpacing: '0.06em',
          color: MUTE,
          textAlign: 'center',
          marginBottom: 4,
        }}
      >
        {heads.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
      </div>
      <div
        role="img"
        aria-label={
          locale === 'ko'
            ? `이달 ${kinds.length}일의 표시`
            : `Marks for the ${kinds.length} days of the month`
        }
        style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}
      >
        {rows.flat().map((c, i) => {
          if (!c) return <span key={i} />
          const bg = SOFT[c.k] ?? CELL_BG
          return (
            <span
              key={i}
              data-mark={c.k}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                aspectRatio: '1 / 1',
                borderRadius: 10,
                background: bg,
                border: '1px solid rgba(169,131,59,0.12)',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 3,
                  left: 5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: INK,
                  opacity: 0.7,
                }}
              >
                {c.d}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={icon(c.k, bg)}
                alt=""
                width={22}
                height={22}
                style={{ marginTop: 8, width: '46%', height: 'auto', maxWidth: 26 }}
              />
            </span>
          )
        })}
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px 14px',
          justifyContent: 'center',
          marginTop: 12,
          fontSize: 12.5,
          color: MUTE,
        }}
      >
        {MARK_KINDS.map((k) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon(k, '#FCFAF4')} alt="" width={16} height={16} />
            {MARK_WORDS[k].word[locale]}
          </span>
        ))}
      </div>
    </div>
  )
}
