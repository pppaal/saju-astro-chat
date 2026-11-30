/**
 * 잔액 칩(BalanceChip) — 상단 바 오른쪽의 mono 칩. 구독 시절 '7/10' CreditBadge 를 대신한다
 * (브리프 §3.2 · §3.9, 시안 Counselor9 balance 네 상태).
 *
 *   normal  '12 CREDITS'       종이 바탕 · --line 테
 *   low     '2 LEFT'           먹 채움(빨강 아님 — 빨강은 --seal 하나뿐이고 상태엔 안 쓴다)
 *   zero    '+ TOP UP'         종이 바탕 · 먹 테
 *   guest   '5 FREE · SIGN IN' 종이 바탕 · 먹 테
 *
 * 스크린 리더 이름은 '12 credits left. Top up' 꼴(시안 chipLabel). 값만 받는다 — 잔액을 가져오지
 * 않는다(호출자가 balance/guest 를 넘긴다). 잔액을 아직 모르면(로그인 · 잔액 null) 그리지 않는다:
 * 틀린 숫자를 잠깐이라도 보이지 않게.
 *
 * 행동: 대화 안에선 onClick(충전 시트), 그 밖에선 href('/pricing'), 게스트는 로그인 시트 —
 * 무엇을 열지는 호출자가 정한다. 가입 보너스 수는 creditService 의 SIGNUP_BONUS(타입 고정,
 * moneyCopy SIGNUP_BONUS_CREDITS). 서버 · 클라이언트 공용(훅 없음).
 */

import Link from 'next/link'
import { BALANCE, SIGNUP_BONUS_CREDITS } from './moneyCopy'
import { fill, pick, type Lang } from './v9Copy'
import s from './BalanceChip.module.css'

/** '얼마 안 남음' 경계 — 이 수 이하(0 제외)면 low. 브리프 §2 step 6 · §3.2(≤2). */
export const LOW_BALANCE_MAX = 2

export type BalanceChipState = 'normal' | 'low' | 'zero' | 'guest'

/** 칩 상태 — 게스트가 먼저, 잔액을 모르면 null(그리지 않음). */
export function balanceChipState(
  balance: number | null | undefined,
  guest: boolean
): BalanceChipState | null {
  if (guest) return 'guest'
  if (balance == null || !Number.isFinite(balance)) return null
  if (balance <= 0) return 'zero'
  return balance <= LOW_BALANCE_MAX ? 'low' : 'normal'
}

/** 칩의 스크린 리더 이름(시안 Counselor9 chipLabel). */
export function balanceChipLabel(
  state: BalanceChipState,
  balance: number | null | undefined,
  locale: Lang
): string {
  if (state === 'guest') return fill(pick(BALANCE.ariaGuest, locale), { n: SIGNUP_BONUS_CREDITS })
  if (state === 'zero') return pick(BALANCE.ariaZero, locale)
  const n = Math.max(0, Math.floor(balance ?? 0))
  return fill(pick(n === 1 ? BALANCE.ariaOne : BALANCE.ariaMany, locale), { n })
}

function PlusIcon() {
  return (
    <svg
      className={s.plus}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export interface BalanceChipProps {
  /** 현재 잔액. 모르면 null(게스트가 아니면 칩을 그리지 않는다). */
  balance?: number | null
  guest?: boolean
  locale: Lang
  /** 대화 안: 충전 시트 · 로그인 시트를 연다. */
  onClick?: () => void
  /** 대화 밖: '/pricing' 등으로 간다. onClick 보다 먼저. */
  href?: string
  className?: string
  testId?: string
}

export default function BalanceChip({
  balance,
  guest = false,
  locale,
  onClick,
  href,
  className,
  testId = 'balance-chip',
}: BalanceChipProps) {
  const state = balanceChipState(balance, guest)
  if (!state) return null

  const n = Math.max(0, Math.floor(balance ?? 0))
  const label = balanceChipLabel(state, balance, locale)
  const cls = [s.chip, s[state], locale === 'ko' ? s.ko : '', className].filter(Boolean).join(' ')

  const face =
    state === 'guest' ? (
      <span>{fill(pick(BALANCE.guest, locale), { n: SIGNUP_BONUS_CREDITS })}</span>
    ) : state === 'zero' ? (
      <>
        <PlusIcon />
        <span>{pick(BALANCE.topUp, locale)}</span>
      </>
    ) : (
      <>
        <b className={s.n}>{n}</b>
        <span>{pick(state === 'low' ? BALANCE.left : BALANCE.credits, locale)}</span>
      </>
    )

  const common = {
    className: cls,
    'aria-label': label,
    'data-v9-balance': state,
    'data-testid': testId,
  } as const

  if (href !== undefined) {
    return (
      <Link href={href} onClick={onClick} {...common}>
        {face}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} {...common}>
        {face}
      </button>
    )
  }
  // 행동이 없는 칩(읽기 전용) — 이름은 보이는 글자 대신 숨은 글자로 준다(span 의 aria-label 은
  // 읽히지 않는 화면 낭독기가 있다).
  return (
    <span className={cls} data-v9-balance={state} data-testid={testId}>
      <span aria-hidden="true" className={s.face}>
        {face}
      </span>
      <span className={s.sr}>{label}</span>
    </span>
  )
}
