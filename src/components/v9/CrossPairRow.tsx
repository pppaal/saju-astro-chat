/**
 * 짝 교차 행(CrossPairRow) — 궁합의 PERSON A × PERSON B 판. 한 사람의 SAJU × STARS 를 맞대는
 * CrossCheckRow 의 두 사람판이다(시안 Compat9 '01 / Where you meet', 브리프 §3.6).
 *
 *   TOP AGREEMENT · STARS                      ← kicker(선택)
 *   How you show warmth              [SAME]    ← 축 이름 + 판정(trait) 또는 ▲ Favorable(timing)
 *   A · YOU 戌            ×   B · ALEX 巳
 *   Moon in Leo               Sun in Leo
 *   what you need at home     how Alex shows up
 *   MOON 28°17′ LEO           TIME UNKNOWN · SUN ONLY
 *   한 문장 노트(엔진 문구)
 *
 * - 판정 trait: verdict(resonant · complement · tension · neutral) → 리포트와 같은 VERDICT 라벨.
 * - timing: mark 'up' ▲ Favorable / 'down' ▼ Adverse. 교차는 두 차트가 같은 쪽일 때만 생기므로
 *   행이 있다는 것이 곧 합의다 — mark 가 없으면 표지를 그리지 않는다(지어내지 않는다).
 * - 값 문구는 호출자가 locale 에 맞춰 엔진 결과에서 넘긴다(시안의 샘플 값을 쓰지 않는다).
 * - 한자 묶음은 lang="ko"(WCAG 3.1.2).
 *
 * 서버 · 클라이언트 공용(훅 없음).
 */

import type { ReactNode } from 'react'
import { Glyph, MarkTriangle, type PlanetGlyph } from './Glyph'
import { LEGEND, TONE_TO_VERDICT, VERDICT, pick, type CrossToneKey, type Lang } from './v9Copy'
import s from './CrossPairRow.module.css'

export interface PairCell {
  /** 사람 이름('You' · 'Alex') — 라벨은 'A · You'. */
  name: string
  /** 라벨 옆 한자(戌 · 偏財). */
  hanja?: string
  /** 값 앞 행성 기호. */
  glyph?: PlanetGlyph
  /** 값('Moon in Leo' · 'Dog'). */
  text: string
  /** 둘째 줄 설명('what you need at home'). */
  w?: string
  /** mono 보조 줄('Moon 28°17′ Leo' · 'Day branch'). */
  sub?: string
}

interface PairBase {
  /** 축 이름('How you show warmth' · 'This year'). */
  axis: string
  a: PairCell
  b: PairCell
  /** 행 위 mono 한 줄('Top agreement · Stars' · 'Timing · 2026 丙午'). */
  kicker?: string
  /** 행 아래 한 문장(엔진 문구). */
  note?: string
  /** 묶음의 첫 행 — 위 실선 없음. */
  first?: boolean
  locale: Lang
  className?: string
}

interface PairTraitProps extends PairBase {
  kind: 'trait'
  verdict: CrossToneKey
}

interface PairTimingProps extends PairBase {
  kind: 'timing'
  mark?: 'up' | 'down'
}

export type CrossPairRowProps = PairTraitProps | PairTimingProps

const HANJA_RUN = /([㐀-鿿]+)/

/** 글줄 속 한자 묶음에 lang="ko" — 영어 음성이 코드 포인트를 읽지 않게. */
function WithHanja({ text }: { text: string }) {
  const parts = text.split(HANJA_RUN)
  if (parts.length === 1) return <>{text}</>
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className={s.hjRun} lang="ko">
            {p}
          </span>
        ) : (
          p
        )
      )}
    </>
  )
}

function Cell({ side, cell }: { side: 'A' | 'B'; cell: PairCell }) {
  return (
    <span className={s.cell} data-side={side}>
      <span className={s.lbl}>
        {side} · {cell.name}
        {cell.hanja ? (
          <span className={s.hj} lang="ko">
            {cell.hanja}
          </span>
        ) : null}
      </span>
      <span className={s.val}>
        {cell.glyph ? <Glyph name={cell.glyph} className={s.pg} /> : null}
        {cell.text}
        {cell.w ? <span className={s.w}>{cell.w}</span> : null}
      </span>
      {cell.sub ? (
        <span className={s.sub}>
          <WithHanja text={cell.sub} />
        </span>
      ) : null}
    </span>
  )
}

export default function CrossPairRow(props: CrossPairRowProps) {
  const { axis, a, b, kicker, note, first = false, locale, className } = props
  const cls = [s.row, first ? s.first : '', locale === 'ko' ? s.ko : '', className]
    .filter(Boolean)
    .join(' ')

  let badge: ReactNode = null
  let data: Record<string, string>
  if (props.kind === 'trait') {
    const v = TONE_TO_VERDICT[props.verdict]
    badge = (
      <>
        <span
          className={`${s.vd} ${s[v]}`}
          title={pick(VERDICT[v].long, locale)}
          aria-hidden="true"
        >
          {pick(VERDICT[v].short, locale)}
        </span>
        <span className={s.sr}>{pick(VERDICT[v].long, locale)}</span>
      </>
    )
    data = { 'data-kind': 'trait', 'data-verdict': v }
  } else {
    const { mark } = props
    badge = mark ? (
      <span className={s.tm}>
        <MarkTriangle dir={mark} />
        {pick(mark === 'up' ? LEGEND.favorable : LEGEND.adverse, locale)}
      </span>
    ) : null
    data = { 'data-kind': 'timing', 'data-mark': mark ?? 'none' }
  }

  return (
    <div className={cls} data-v9-pair="" {...data}>
      {kicker ? (
        <span className={s.kicker}>
          <WithHanja text={kicker} />
        </span>
      ) : null}
      <span className={s.ax}>
        <span className={s.axName}>{axis}</span>
        {badge}
      </span>
      <Cell side="A" cell={a} />
      <span className={s.x} aria-hidden="true">
        ×
      </span>
      <Cell side="B" cell={b} />
      {note ? (
        <p className={s.nt}>
          <WithHanja text={note} />
        </p>
      ) : null}
    </div>
  )
}
