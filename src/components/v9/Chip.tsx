/**
 * mono 선 칩(Chip) — 36px 알약, 1px 먹 테, mono 12px. 상담 '이어서 묻기' · 타로 시작 질문(시안
 * Counselor9 · Tarot9) · 데이터 출처 토글처럼 '누르면 문장이 들어가는' 작은 선택지.
 *
 * - pressed 를 주면 토글(aria-pressed) — 켜지면 먹 채움 + 종이 글자.
 * - href 면 Next <Link>, 아니면 <button type="button">.
 * - nowrap: 가로로 흐르는 칩 줄(타로 시작 질문)에서 한 줄로.
 *
 * 서버 · 클라이언트 공용(훅 없음).
 */

import Link from 'next/link'
import type { ReactNode } from 'react'
import s from './Chip.module.css'

interface ChipBase {
  children: ReactNode
  nowrap?: boolean
  /** 보이는 글자와 다른 이름이 필요할 때만. */
  ariaLabel?: string
  className?: string
  testId?: string
}

interface ChipButtonProps extends ChipBase {
  href?: undefined
  onClick?: () => void
  /** 주면 토글 칩(aria-pressed). */
  pressed?: boolean
  disabled?: boolean
}

interface ChipLinkProps extends ChipBase {
  href: string
  onClick?: () => void
  pressed?: undefined
  disabled?: undefined
}

export type ChipProps = ChipButtonProps | ChipLinkProps

export default function Chip(props: ChipProps) {
  const { children, nowrap = false, ariaLabel, className, testId } = props
  const cls = [s.chip, nowrap ? s.nowrap : '', props.pressed ? s.on : '', className]
    .filter(Boolean)
    .join(' ')

  if (props.href !== undefined) {
    return (
      <Link
        href={props.href}
        onClick={props.onClick}
        className={cls}
        aria-label={ariaLabel}
        data-v9-chip=""
        data-testid={testId}
      >
        {children}
      </Link>
    )
  }
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={cls}
      aria-label={ariaLabel}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      data-v9-chip=""
      data-testid={testId}
    >
      {children}
    </button>
  )
}
