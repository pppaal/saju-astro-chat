'use client'

/**
 * v9 시트 — 결제 경로의 모달 껍데기(S1a). 로그인 · 충전 · 출생 정보 · 스프레드 고르기 시트가 이것
 * 하나를 쓴다. 시안: TopUp9 · SignIn9 · Birth9 · Tarot9(390 바닥 시트), 데스크톱은 가운데 카드.
 *
 * - 390: 바닥 시트 — 위 모서리 28px, 손잡이, 최대 88dvh(tall: 92dvh), 안쪽 스크롤, 아래 여백 =
 *   max(safe-area, --kb-inset). ≥720px: 가운데 카드(width 420–480, 기본 440) · 모서리 16 ·
 *   --card-shadow. 막(scrim) = --ink-50.
 * - 접근성: role="dialog" aria-modal, aria-labelledby = 제목(h2) id(nameIncludesEyebrow 면 눈썹 줄 +
 *   제목 — 로그인 시트의 이름에 'Sign in required' 가 남게), 닫기 버튼 이름 'Close'. 처음 포커스는
 *   제목(tabIndex −1) — 결제 버튼을 실수로 누르지 않고 맥락부터 읽게. 공용 useFocusTrap(포커스
 *   가두기 · 바깥 inert · Esc · 닫히면 연 자리로). blocking 이면 닫기 버튼 · Esc · 막 누르기가 없다
 *   (약관 동의처럼 막는 시트만).
 * - useModalTransition 으로 열고 닫는 전환, prefers-reduced-motion 이면 움직임 없이 나타난다.
 * - document.body 로 포털하고 V9Scope 로 감싼다 — navy 화면 위에서도 v9 토큰 · 글꼴을 읽고, html
 *   배경(data-surface)은 바꾸지 않는다. 열린 동안 뒤 페이지 스크롤을 잠근다(스크롤바 자리는 그대로).
 */

import { useEffect, useId, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useModalTransition } from '@/hooks/useModalA11y'
import V9Scope from './V9Scope'
import { CONTROLS, pick, type Lang } from './v9Copy'
import s from './V9Sheet.module.css'

/** 닫히는 전환 길이(ms) — V9Sheet.module.css 의 전환 시간과 같다. */
export const V9_SHEET_EXIT_MS = 220

const MIN_WIDTH = 420
const MAX_WIDTH = 480

interface V9SheetBaseProps {
  open: boolean
  locale: Lang
  /** 시트 제목(h2) — 대화상자의 이름. */
  title: ReactNode
  /** 머리 줄 왼쪽 mono 눈썹(예: 'To continue' · 'Birth details'). */
  eyebrow?: ReactNode
  /** 머리 줄 오른쪽 mono(예: 'Balance 0' · 'used for every reading'). */
  eyebrowEnd?: ReactNode
  /** 대화상자 이름에 눈썹 줄도 넣는다(aria-labelledby="눈썹 제목"). */
  nameIncludesEyebrow?: boolean
  /** 눈썹 앞 표지(장식, 예: 24px 까치 — 로그인 시트). 대화상자 이름에는 들어가지 않는다. */
  eyebrowIcon?: ReactNode
  /** 눈썹 띠 아래 실선 — 기본 true. 로그인 시트(SignIn9)는 까치 + 눈썹만 두고 실선이 없다. */
  ruled?: boolean
  /** aria-describedby 로 걸 id(예: 제목 아래 설명 문단). */
  describedBy?: string
  /** 제목 크기 — md 20px(충전 · 스프레드), lg 26px(로그인 · 출생 정보). 기본 md. */
  titleSize?: 'md' | 'lg'
  /** tall: 390 에서 거의 전체 높이(92dvh, 출생 정보 시트). 기본 auto(내용만큼, 최대 88dvh). */
  height?: 'auto' | 'tall'
  /** 데스크톱 카드 너비(px) — 420–480 으로 자른다. 기본 440. */
  width?: number
  /** 스크롤 밖 바닥 줄(결제 · 저장 버튼 등) — 늘 보인다. */
  footer?: ReactNode
  /** 처음 포커스를 줄 요소(기본: 제목). */
  initialFocusRef?: RefObject<HTMLElement | null>
  children?: ReactNode
  className?: string
  testId?: string
}

export type V9SheetProps = V9SheetBaseProps &
  (
    | { blocking?: false; /** 닫기(×) · Esc · 막 누르기. */ onClose: () => void }
    | { blocking: true; onClose?: undefined }
  )

/**
 * 열린 동안 뒤 페이지 스크롤 잠금 — body 를 지금 위치에 고정했다가 닫히면 그 자리로 되돌린다.
 * html 의 overflow 는 건드리지 않아 스크롤바 자리가 그대로다(가로로 화면이 밀리지 않는다).
 * iOS Safari 는 overflow:hidden 만으로는 스크롤 연쇄를 막지 못해 position 고정을 쓴다
 * (useModalDismiss 와 같은 방식, Esc 는 useFocusTrap 이 맡는다).
 */
function useSheetScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    const body = document.body
    const y = window.scrollY
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    }
    body.style.position = 'fixed'
    body.style.top = `-${y}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    return () => {
      body.style.position = prev.position
      body.style.top = prev.top
      body.style.left = prev.left
      body.style.right = prev.right
      body.style.width = prev.width
      // html 의 scroll-behavior: smooth 를 타지 않게 — 닫을 때 페이지가 위에서부터 굴러 내려오지 않는다.
      window.scrollTo({ top: y, left: 0, behavior: 'instant' })
    }
  }, [active])
}

export default function V9Sheet(props: V9SheetProps) {
  const {
    open,
    locale,
    title,
    eyebrow,
    eyebrowEnd,
    nameIncludesEyebrow = false,
    eyebrowIcon,
    ruled = true,
    describedBy,
    titleSize = 'md',
    height = 'auto',
    width = 440,
    footer,
    initialFocusRef,
    children,
    className,
    testId,
  } = props
  const blocking = props.blocking === true
  const onClose = props.blocking ? undefined : props.onClose

  const { isVisible, isAnimating } = useModalTransition(open, V9_SHEET_EXIT_MS)
  // DOM 이 붙은 뒤에 가둔다 — 그래야 첫 효과에서 바깥 inert 와 포커스 이동이 실제 요소에 걸린다.
  const active = open && isVisible
  // 컨테이너 = 막 + 시트를 함께 감싼 층. 막이 inert 가 되지 않아 막 누르기로 닫을 수 있다.
  const trapRef = useFocusTrap<HTMLDivElement>(active, { autoFocus: false, onEscape: onClose })
  const titleRef = useRef<HTMLHeadingElement>(null)
  const baseId = useId()
  const titleId = `${baseId}title`
  const eyebrowId = `${baseId}eyebrow`
  useSheetScrollLock(active)

  // 처음 포커스 — 제목(또는 initialFocusRef). useFocusTrap 은 안에 이미 포커스가 있으면 그대로 둔다.
  useEffect(() => {
    if (!active) return
    const target = initialFocusRef?.current ?? titleRef.current
    target?.focus({ preventScroll: true })
    // 열릴 때 한 번만 — initialFocusRef 는 ref 객체라 바뀌지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  if (!isVisible) return null

  const hasEyebrow = eyebrow !== undefined && eyebrow !== null
  const labelledBy = nameIncludesEyebrow && hasEyebrow ? `${eyebrowId} ${titleId}` : titleId
  const showHead = hasEyebrow || eyebrowEnd !== undefined || !blocking
  const cardWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width))
  const sheetStyle = { '--sheet-w': `${cardWidth}px` } as CSSProperties

  return createPortal(
    <V9Scope>
      <div
        ref={trapRef}
        tabIndex={-1}
        className={[s.layer, isAnimating ? s.open : ''].filter(Boolean).join(' ')}
        data-v9-sheet-layer=""
      >
        <div
          className={s.scrim}
          aria-hidden="true"
          onClick={blocking ? undefined : onClose}
          data-v9-sheet-scrim=""
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          className={[s.sheet, height === 'tall' ? s.tall : '', className]
            .filter(Boolean)
            .join(' ')}
          style={sheetStyle}
          data-v9-sheet=""
          data-blocking={blocking ? '' : undefined}
          data-testid={testId}
        >
          <span className={s.grab} aria-hidden="true" />
          {showHead ? (
            <div className={s.head}>
              {hasEyebrow || eyebrowEnd !== undefined ? (
                <div className={ruled ? s.strip : `${s.strip} ${s.stripPlain}`}>
                  {eyebrowIcon ? (
                    <span className={s.eyebrowLead}>
                      <span className={s.eyebrowIcon} aria-hidden="true">
                        {eyebrowIcon}
                      </span>
                      <span id={eyebrowId}>{eyebrow}</span>
                    </span>
                  ) : (
                    <span id={eyebrowId}>{eyebrow}</span>
                  )}
                  {eyebrowEnd !== undefined ? <span>{eyebrowEnd}</span> : null}
                </div>
              ) : (
                <span className={s.stripGap} />
              )}
              {!blocking ? (
                <button
                  type="button"
                  className={s.xBtn}
                  onClick={onClose}
                  aria-label={pick(CONTROLS.close, locale)}
                  data-v9-sheet-x=""
                >
                  <svg
                    width="20"
                    height="20"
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
          ) : null}
          <div className={s.scroll} data-v9-sheet-body="">
            <h2
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
              className={titleSize === 'lg' ? `${s.title} ${s.titleLg}` : s.title}
            >
              {title}
            </h2>
            {children}
          </div>
          {footer ? (
            <div className={s.foot} data-v9-sheet-foot="">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </V9Scope>,
    document.body
  )
}
