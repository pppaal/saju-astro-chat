/**
 * 먹 띠(InkBand) — 화면을 여는 어두운 띠(반경 28, 화면 가장자리에서 12px). 홈 '리딩은 이렇게
 * 만들어져요' · 인생 흐름 히어로 · 캘린더 히어로의 `.band` 를 부품으로 옮겼다(S1b — 화면은 그대로).
 *
 * - byline: 까치 마크 + 한 줄('Kkachi brought this'). 계산된 결과 · 빈 상태 · 성공에만 —
 *   **가격 옆에는 까치를 두지 않는다**(브리프 원칙 7). 요금제 히어로엔 넘기지 않는다.
 * - computed: 오른쪽 위 'COMPUTED' + 算 도장(엔진이 계산한 블록 표지). 계산하지 않은 화면(요금제)엔 끈다.
 * - compact: 요금제 히어로(≤220px, 브리프 §3.5)처럼 위아래를 줄인 띠.
 * - 안쪽 모서리 줄은 <CornerLabel theme="dark" /> 를, 제목 · 리드는 호출자가 그린다(띠가 글자색
 *   --on-dark 를 물려준다).
 *
 * 서버 · 클라이언트 공용(훅 없음).
 */

import type { ReactNode } from 'react'
import KkachiMark from '@/components/branding/KkachiMark'
import { PROVENANCE, pick, type Lang } from './v9Copy'
import s from './InkBand.module.css'

export interface InkBandProps {
  children: ReactNode
  locale: Lang
  /** 까치 한 줄 — 'Kkachi brought this'. 가격이 있는 띠엔 넘기지 않는다. */
  byline?: string
  /** 'COMPUTED' + 算 도장. */
  computed?: boolean
  compact?: boolean
  /** 띠 요소 — 기본 section. */
  as?: 'section' | 'div' | 'header'
  /** section 의 이름(제목 id). */
  labelledBy?: string
  className?: string
  testId?: string
}

export default function InkBand({
  children,
  locale,
  byline,
  computed = false,
  compact = false,
  as: Tag = 'section',
  labelledBy,
  className,
  testId,
}: InkBandProps) {
  const cls = [s.band, compact ? s.compact : '', locale === 'ko' ? s.ko : '', className]
    .filter(Boolean)
    .join(' ')
  return (
    <Tag className={cls} aria-labelledby={labelledBy} data-v9-inkband="" data-testid={testId}>
      {byline || computed ? (
        <div className={s.hby}>
          {byline ? (
            <>
              <KkachiMark size={24} light="var(--ink)" className={s.av} />
              <span>{byline}</span>
            </>
          ) : null}
          {computed ? (
            <span className={s.stamp}>
              {pick(PROVENANCE.computed, locale)}
              <span className={s.seal} role="img" aria-label={pick(PROVENANCE.seal, locale)}>
                算
              </span>
            </span>
          ) : null}
        </div>
      ) : null}
      {children}
    </Tag>
  )
}
