/**
 * 판(Panel) — 종이 위 한 장의 카드: --surface 바탕, 1px --line 테, 반경 16. 캘린더 `.panel`(톤 카드 ·
 * 고른 날) · 인생 흐름 `.panel`(전략 판독) · 시안 Counselor9 '01 / Your chart' 를 부품으로 옮겼다
 * (S1b — 화면은 그대로).
 *
 * - pad 'all'(기본): 사방 18px. 'top': 아래 여백 없음 — 판이 줄 링크(Lrow)로 끝날 때(캘린더 톤 카드).
 *   'none': 칸마다 제 여백을 갖는 판(인생 흐름 판독 넷).
 * - 안쪽 모서리 줄은 <CornerLabel /> 를 호출자가 넣는다.
 *
 * 서버 · 클라이언트 공용(훅 없음).
 */

import type { ReactNode } from 'react'
import s from './Panel.module.css'

export interface PanelProps {
  children: ReactNode
  pad?: 'all' | 'top' | 'none'
  as?: 'div' | 'section' | 'article' | 'fieldset'
  /** section · article 의 이름(제목 id). */
  labelledBy?: string
  className?: string
  testId?: string
}

export default function Panel({
  children,
  pad = 'all',
  as: Tag = 'div',
  labelledBy,
  className,
  testId,
}: PanelProps) {
  const cls = [s.panel, s[pad], className].filter(Boolean).join(' ')
  return (
    <Tag className={cls} aria-labelledby={labelledBy} data-v9-panel="" data-testid={testId}>
      {children}
    </Tag>
  )
}
