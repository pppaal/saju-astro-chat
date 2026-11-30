'use client'

/**
 * v9 버튼 — 먹 알약(dark 54) · 선 알약(line 54) · 작은 선 알약(sm 40) · 글자 버튼(link).
 * 홈 .btn · 캘린더 birth-required .btnDark/.btnLine · 인생 흐름 .btnLine · CounselorCTA .pill 에
 * 하나씩 있던 같은 모양을 한 부품으로 모은다(S1a). 기존 자리는 시각 변화 0 이 확인될 때 옮긴다.
 *
 * - href 를 주면 Next <Link>(이동), 아니면 <button>.
 * - loading: 스피너 + loadingLabel(예: 'Opening checkout…'), aria-busy. 포커스는 버튼에 남고 누름은
 *   무시한다(native disabled 는 포커스를 떨어뜨린다).
 * - disabled + hint: '조용히 막힌 버튼'을 없앤다 — 버튼은 aria-disabled 로 포커스 · 읽기에 남고,
 *   aria-describedby 로 이유(hint, 예: 'Tick the box above to continue')를 가리킨다. 이유 줄은 polite
 *   라이브 영역이라 막힐 때 읽힌다. 누르면 onDisabledClick(예: 동의 상자로 포커스)만 부른다.
 *   hint 없이 disabled 면 native disabled.
 *
 * 모양은 토큰만 쓴다 — V9Root 또는 V9Scope 안에서 그린다.
 */

import Link from 'next/link'
import {
  useId,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from 'react'
import ArrowIcon from './ArrowIcon'
import s from './V9Button.module.css'

export type V9ButtonVariant = 'dark' | 'line' | 'sm' | 'link'

interface CommonProps {
  /** 기본 'dark'(먹 알약 54). */
  variant?: V9ButtonVariant
  children: ReactNode
  /** 끝에 화살표(→). */
  arrow?: boolean
  /** 앞 아이콘(장식 — aria-hidden 으로 넘긴다). */
  icon?: ReactNode
  /** 줄 너비 전체. 기본: dark · line 은 true, sm · link 는 false. */
  block?: boolean
  className?: string
}

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'className' | 'disabled'
>

export type V9ButtonAsButtonProps = CommonProps &
  NativeButtonProps & {
    href?: undefined
    loading?: boolean
    /** loading 동안 글자 대신 보일 말(없으면 원래 글자). */
    loadingLabel?: ReactNode
    disabled?: boolean
    /** disabled 동안 보일 이유 — 있으면 aria-disabled + aria-describedby(조용히 막힌 버튼 금지). */
    hint?: ReactNode
    /** 이유 줄 위치 — 기본 'below'. 'above' 는 시트 바닥(결제 버튼 위)용. */
    hintPlacement?: 'above' | 'below'
    /** 막힌 동안 눌렀을 때(예: 동의 상자로 포커스). */
    onDisabledClick?: () => void
  }

export type V9ButtonAsLinkProps = CommonProps &
  Omit<ComponentProps<typeof Link>, 'children' | 'className' | 'href'> & {
    href: string
  }

export type V9ButtonProps = V9ButtonAsButtonProps | V9ButtonAsLinkProps

function Spinner() {
  return (
    <svg
      className={s.spin}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      data-v9-spinner=""
    >
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  )
}

function classes(variant: V9ButtonVariant, block: boolean | undefined, extra?: string): string {
  const wide = block ?? (variant === 'dark' || variant === 'line')
  return [s.btn, s[variant], wide ? s.block : '', extra].filter(Boolean).join(' ')
}

function Inner({
  icon,
  arrow,
  variant,
  children,
}: Pick<CommonProps, 'icon' | 'arrow' | 'children'> & { variant: V9ButtonVariant }) {
  return (
    <>
      {icon ? (
        <span className={s.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={s.label}>{children}</span>
      {arrow ? <ArrowIcon size={variant === 'sm' ? 16 : 18} /> : null}
    </>
  )
}

export default function V9Button(props: V9ButtonProps) {
  const hintId = useId()

  if (props.href !== undefined) {
    const { variant = 'dark', children, arrow, icon, block, className, href, ...rest } = props
    return (
      <Link
        {...rest}
        href={href}
        className={classes(variant, block, className)}
        data-v9-button={variant}
      >
        <Inner icon={icon} arrow={arrow} variant={variant}>
          {children}
        </Inner>
      </Link>
    )
  }

  const {
    variant = 'dark',
    children,
    arrow,
    icon,
    block,
    className,
    loading = false,
    loadingLabel,
    disabled = false,
    hint,
    hintPlacement = 'below',
    onDisabledClick,
    onClick,
    type = 'button',
    'aria-describedby': describedBy,
    ...rest
  } = props

  const hinted = hint !== undefined && hint !== null && hint !== false
  // 막힘을 aria-disabled 로 표시하는 경우 — 이유가 있거나(포커스에 남아 이유를 읽힌다) 처리 중.
  const softDisabled = (disabled && hinted) || loading
  const describedByIds =
    [describedBy, disabled && hinted ? hintId : undefined].filter(Boolean).join(' ') || undefined

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (softDisabled) {
      event.preventDefault()
      if (disabled && !loading) onDisabledClick?.()
      return
    }
    onClick?.(event)
  }

  const button = (
    <button
      {...rest}
      type={type}
      className={classes(
        variant,
        block,
        [disabled ? s.off : '', loading ? s.busy : '', className].filter(Boolean).join(' ')
      )}
      disabled={disabled && !hinted && !loading ? true : undefined}
      aria-disabled={softDisabled ? true : undefined}
      aria-busy={loading ? true : undefined}
      aria-describedby={describedByIds}
      onClick={handleClick}
      data-v9-button={variant}
    >
      {loading ? (
        <>
          <Spinner />
          <span className={s.label}>{loadingLabel ?? children}</span>
        </>
      ) : (
        <Inner icon={icon} arrow={arrow} variant={variant}>
          {children}
        </Inner>
      )}
    </button>
  )

  if (!hinted) return button

  // 이유 줄은 늘 자리를 지킨다(높이 고정) — 체크 전후로 버튼이 뛰지 않게(시안 SignIn9 의 26px).
  const hintLine = (
    <p
      id={hintId}
      className={[s.hint, hintPlacement === 'above' ? s.hintAbove : s.hintBelow].join(' ')}
      role="status"
      aria-live="polite"
      data-v9-button-hint=""
    >
      {disabled ? hint : null}
    </p>
  )
  return hintPlacement === 'above' ? (
    <>
      {hintLine}
      {button}
    </>
  ) : (
    <>
      {button}
      {hintLine}
    </>
  )
}
