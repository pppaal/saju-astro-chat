/**
 * 줄 링크(Lrow) — 굵은 라벨 + 보조 한 줄 + (오른쪽 mono 메타) + 끝 화살표. 위 실선 하나.
 * 캘린더 `.lrow`('Open the full day') 를 부품으로 옮기고(S1b — 화면은 그대로), 시안의 두 가지 쓰임을
 * 더했다:
 *   - 펼침(expanded): 'See other packs · 3 more'(TopUp9) · 'Why the counselor said this · 2 traits'
 *     (Counselor9) — 버튼 + aria-expanded/aria-controls, 끝은 화살표 대신 꺾쇠(펼치면 뒤집힘).
 *   - size 'lg': 'Try the free Saju Card'(Pricing9) — 18px 라벨 · 14px 보조.
 *
 * href 면 Next <Link>, 아니면 <button type="button">. 서버 · 클라이언트 공용(훅 없음).
 */

import Link from 'next/link'
import type { ReactNode } from 'react'
import ArrowIcon from './ArrowIcon'
import s from './Lrow.module.css'

interface LrowBase {
  label: ReactNode
  /** 라벨 아래 보조 한 줄(--mute). */
  sub?: ReactNode
  /** 오른쪽 mono 메타('3 more' · '2 traits'). */
  meta?: ReactNode
  size?: 'md' | 'lg'
  /** 아래 실선도 긋는다 — 줄 하나만 따로 놓일 때. */
  bare?: boolean
  className?: string
  testId?: string
}

interface LrowLinkProps extends LrowBase {
  href: string
  onClick?: () => void
  expanded?: undefined
  controls?: undefined
}

interface LrowButtonProps extends LrowBase {
  href?: undefined
  onClick: () => void
  /** 펼침 줄이면 현재 상태 — 주면 aria-expanded + 꺾쇠. */
  expanded?: boolean
  /** 펼쳐지는 영역의 id. */
  controls?: string
}

export type LrowProps = LrowLinkProps | LrowButtonProps

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={[s.chev, open ? s.open : ''].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

export default function Lrow(props: LrowProps) {
  const { label, sub, meta, size = 'md', bare = false, className, testId } = props
  const cls = [s.lrow, size === 'lg' ? s.lg : '', bare ? s.bare : '', className]
    .filter(Boolean)
    .join(' ')
  const foldable = props.href === undefined && props.expanded !== undefined

  const inner = (
    <>
      <span className={s.text}>
        <b className={s.label}>{label}</b>
        {sub ? <span className={s.sub}>{sub}</span> : null}
      </span>
      <span className={s.end}>
        {meta ? <span className={s.meta}>{meta}</span> : null}
        {foldable ? <Chevron open={props.expanded === true} /> : <ArrowIcon className={s.arrow} />}
      </span>
    </>
  )

  if (props.href !== undefined) {
    return (
      <Link
        href={props.href}
        onClick={props.onClick}
        className={cls}
        data-v9-lrow=""
        data-testid={testId}
      >
        {inner}
      </Link>
    )
  }
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={cls}
      aria-expanded={foldable ? props.expanded : undefined}
      aria-controls={foldable ? props.controls : undefined}
      data-v9-lrow=""
      data-testid={testId}
    >
      {inner}
    </button>
  )
}
