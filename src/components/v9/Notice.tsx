'use client'

/**
 * 알림 줄(Notice) — 먹 글자 on --paper-2, mono 라벨 한 줄 + 문장, 선택: 행동(링크 · 버튼) 하나와
 * 닫기(×). 결제 경로의 호박색 알림 · 검은 토스트를 대신한다(S1a, 시안 Birth9 'Still needed' ·
 * Counselor9 'Balance · 2 questions left' · Pricing9 'Checkout closed').
 *
 * - announce(기본 true): role="status"(polite) — 나타날 때 읽힌다. 화면에 늘 있는 안내면 false.
 * - 빨강(--seal)은 쓰지 않는다 — 상태 · 오류도 먹 글자. 강조는 굵기와 라벨로만.
 * - 행동: action.href 면 Next <Link>, 아니면 onClick 버튼. 닫기는 onDismiss 를 줄 때만.
 */

import Link from 'next/link'
import type { ReactNode } from 'react'
import { CONTROLS, pick, type Lang } from './v9Copy'
import s from './Notice.module.css'

export interface NoticeAction {
  label: ReactNode
  href?: string
  onClick?: () => void
}

export interface NoticeProps {
  /** mono 라벨(예: 'Missing' · 'Balance' · 'Checkout'). */
  label?: ReactNode
  children: ReactNode
  action?: NoticeAction
  /** 주면 닫기(×) 버튼을 단다. */
  onDismiss?: () => void
  /** 닫기 버튼 이름의 언어. */
  locale: Lang
  /** role="status" 로 알릴지 — 기본 true. */
  announce?: boolean
  className?: string
  /** 테스트 · e2e 용 표지(data-testid). */
  testId?: string
}

export default function Notice({
  label,
  children,
  action,
  onDismiss,
  locale,
  announce = true,
  className,
  testId,
}: NoticeProps) {
  const withControls = Boolean(action || onDismiss)
  return (
    <div
      className={[s.notice, withControls ? s.row : '', className].filter(Boolean).join(' ')}
      role={announce ? 'status' : undefined}
      data-v9-notice=""
      data-testid={testId}
    >
      <div className={s.body}>
        {label ? <span className={s.tag}>{label}</span> : null}
        <p className={s.msg}>{children}</p>
      </div>
      {action ? (
        action.href ? (
          <Link href={action.href} className={s.act} onClick={action.onClick}>
            {action.label}
          </Link>
        ) : (
          <button type="button" className={s.act} onClick={action.onClick}>
            {action.label}
          </button>
        )
      ) : null}
      {onDismiss ? (
        <button
          type="button"
          className={s.x}
          onClick={onDismiss}
          aria-label={pick(CONTROLS.dismiss, locale)}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      ) : null}
    </div>
  )
}
