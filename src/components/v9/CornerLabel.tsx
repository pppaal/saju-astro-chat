/**
 * 모서리 줄 — 계산 블록 · 섹션을 여는 mono 한 줄: 왼쪽 블록 이름('01 / Your chart' · 'Pricing'),
 * 오른쪽 범위 · 단위('computed' · 'One-time · Nothing renews'). 아래 실선 하나.
 *
 * 홈 · 인생 흐름 · 캘린더 모듈의 `.lr` 을 부품으로 옮겼다(S1b — 화면은 그대로). 좁은 화면(320)에서
 * 두 칸이 한 줄에 안 들어가면 오른쪽 칸을 말줄임하지 않고 다음 줄 오른쪽으로 내린다(캘린더 QA R-VC-2).
 * 값 하나가 줄보다 길 때만 말줄임.
 *
 * - theme 'dark': 먹 띠(InkBand) 안 — 글자 --on-dark-3, 실선 --line-dark.
 * - heading: 모서리 줄이 곧 섹션 제목일 때(시안 Counselor9 'Try asking') 왼쪽 칸을 h2/h3 로 —
 *   글꼴은 줄을 그대로 따른다.
 * - 한자 묶음은 호출자가 <span lang="ko"> 로 감싸면 CJK 글꼴 11px 로 그린다.
 *
 * 서버 · 클라이언트 공용(훅 없음).
 */

import type { ReactNode } from 'react'
import type { Lang } from './v9Copy'
import s from './CornerLabel.module.css'

export interface CornerLabelProps {
  left: ReactNode
  right?: ReactNode
  theme?: 'light' | 'dark'
  /** ko 면 mono 대문자 자간을 좁힌다(한글을 한 자씩 벌리지 않게). */
  locale?: Lang
  /** 왼쪽 칸을 제목으로 그린다. */
  heading?: 2 | 3
  /** heading 의 id(섹션 aria-labelledby 용). */
  headingId?: string
  className?: string
}

export default function CornerLabel({
  left,
  right,
  theme = 'light',
  locale,
  heading,
  headingId,
  className,
}: CornerLabelProps) {
  const cls = [s.lr, theme === 'dark' ? s.dark : '', locale === 'ko' ? s.ko : '', className]
    .filter(Boolean)
    .join(' ')
  const Left = heading === 2 ? 'h2' : heading === 3 ? 'h3' : 'span'
  return (
    <div className={cls} data-v9-corner="">
      <Left className={[s.left, heading ? s.heading : ''].filter(Boolean).join(' ')} id={headingId}>
        {left}
      </Left>
      {right != null && right !== '' ? <span className={s.right}>{right}</span> : null}
    </div>
  )
}
