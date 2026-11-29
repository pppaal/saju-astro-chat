'use client'

import { useEffect, useRef } from 'react'

/**
 * 모달 대화상자(role="dialog" aria-modal="true")의 키보드 · 보조기기 동작 — 모든 모달이 이 훅 하나를
 * 쓴다(M1, tests/a11y/modalDialogs.test.ts 가 지킨다). 열려 있는 동안:
 *
 * 1) 포커스가 대화상자 안으로 옮겨 간다 — `autoFocus`(기본 true)면 첫 컨트롤, false 면 컨테이너
 *    자체(tabIndex={-1} 이어야 한다; 첫 컨트롤이 입력창이라 모바일 키보드가 바로 뜨는 걸 막을 때).
 *    이미 안의 무언가가 포커스를 가졌으면 그대로 둔다.
 * 2) Tab / Shift+Tab 이 대화상자 안에서만 돈다 — 포커스가 밖(body 등)에 있어도 다음 Tab 은 안으로.
 * 3) 바깥은 inert — 대화상자를 품은 가지만 남기고 그 위 조상마다 형제(페이지 · 헤더 · 건너뛰기 링크 ·
 *    동의 배너 …)에 `inert` 를 단다. Tab · 클릭 · 보조기기 읽기에서 빠진다(네이티브
 *    <dialog>.showModal() 과 같은 뜻). 예전엔 /compatibility 의 로그인 모달이 포커스를 옮기지도
 *    가두지도 않아 Tab 이 뒤의 폼만 돌았다. 알림 영역(`data-inert-exempt`, 토스트)만 남긴다 — 모달 안
 *    동작의 '복사됨' 같은 알림이 계속 들리게.
 * 4) `onEscape` 를 주면 Esc 로 닫는다 — 닫을 수 있는 모달만 준다(동의 모달처럼 막는 모달은 안 준다).
 *    한글 입력 조합 중의 Esc, 안쪽 위젯이 이미 처리한(preventDefault) Esc 는 넘긴다.
 * 5) 닫히면 열기 전 포커스(연 버튼)로 돌아간다.
 *
 * 모달 위에 모달이 뜨면(예: 메뉴 → 확인 창) 맨 위 하나만 키를 받고 inert 범위를 정한다 — 맨 위가
 * 닫히면 아래 모달이 다시 제 바깥을 inert 로 잡는다.
 *
 * 컨테이너는 대화상자 안 컨트롤을 모두 품어야 한다. inert 의 기준은 컨테이너에서 가장 가까운
 * [aria-modal="true"] 조상(자기 포함) — 막(backdrop)이 대화상자 바깥 형제면(메뉴 서랍) 둘을 함께 감싼
 * 요소를 컨테이너로 준다.
 */

/** 모달이 열려 있어도 inert 로 만들지 않는 형제 — 토스트 같은 알림(aria-live) 영역에만 단다. */
export const INERT_EXEMPT_ATTR = 'data-inert-exempt'

const FOCUSABLE_SELECTOR = [
  'a[href]:not([disabled]):not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"]):not([type="hidden"])',
  'select:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ')

/** inert 를 달 필요가 없는(그려지지 않는) 형제. */
const NON_RENDERED_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT'])

type TrapEntry = { getContainer: () => HTMLElement | null }

/** 열린 모달 — 마지막이 맨 위. */
const openTraps: TrapEntry[] = []
/** 이 훅이 inert 를 단 요소 — 다시 계산하거나 모두 닫히면 뗀다(남이 단 inert 는 건드리지 않는다). */
let inertedByTrap: HTMLElement[] = []

function isTopTrap(entry: TrapEntry): boolean {
  return openTraps[openTraps.length - 1] === entry
}

/** 컨테이너 안에서 Tab 으로 닿는 컨트롤(문서 순서). */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden || el.closest('[inert]')) return false
    const style = window.getComputedStyle(el)
    return style.display !== 'none' && style.visibility !== 'hidden'
  })
}

function releaseInert(): void {
  for (const el of inertedByTrap) el.removeAttribute('inert')
  inertedByTrap = []
}

/** 맨 위 모달의 바깥을 inert 로 — 대화상자에서 <body> 까지 올라가며 각 층의 형제에 단다. */
function syncInert(): void {
  releaseInert()
  const top = openTraps[openTraps.length - 1]
  const container = top?.getContainer()
  if (!container || !container.isConnected) return
  let node: HTMLElement = container.closest<HTMLElement>('[aria-modal="true"]') ?? container
  while (node !== document.body && node.parentElement) {
    const parent: HTMLElement = node.parentElement
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node || !(sibling instanceof HTMLElement)) continue
      if (NON_RENDERED_TAGS.has(sibling.tagName)) continue
      if (sibling.hasAttribute('inert') || sibling.hasAttribute(INERT_EXEMPT_ATTR)) continue
      sibling.setAttribute('inert', '')
      inertedByTrap.push(sibling)
    }
    node = parent
  }
}

export interface FocusTrapOptions {
  /** 열릴 때 첫 컨트롤로(기본 true). false 면 컨테이너 자체로 — 컨테이너에 tabIndex={-1}. */
  autoFocus?: boolean
  /** Esc 로 닫기 — 닫을 수 있는 모달만. 없으면 Esc 는 아무것도 하지 않는다. */
  onEscape?: () => void
}

/**
 * `isOpen` 인 동안 돌려준 ref 의 요소를 모달 대화상자로 다룬다(위 1–5). ref 는 대화상자(또는 막과
 * 대화상자를 함께 감싼 요소)에 단다.
 */
export function useFocusTrap<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  options?: FocusTrapOptions
) {
  const autoFocus = options?.autoFocus ?? true
  const containerRef = useRef<T>(null)
  // Esc 처리기는 최신 것을 부른다 — 호출부가 매 렌더 새 함수를 넘겨도 열림 효과를 다시 돌리지 않게.
  const onEscapeRef = useRef(options?.onEscape)
  useEffect(() => {
    onEscapeRef.current = options?.onEscape
  })

  useEffect(() => {
    if (!isOpen) return

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const entry: TrapEntry = { getContainer: () => containerRef.current }
    openTraps.push(entry)
    syncInert()

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopTrap(entry)) return
      const container = containerRef.current
      if (!container) return

      if (event.key === 'Escape') {
        const onEscape = onEscapeRef.current
        if (!onEscape || event.isComposing || event.defaultPrevented) return
        event.preventDefault()
        onEscape()
        return
      }
      if (event.key !== 'Tab') return

      const focusables = getFocusableElements(container)
      if (focusables.length === 0) {
        // 안에 컨트롤이 없으면 포커스를 대화상자에 붙잡아 둔다(바깥으로 나가지 않게).
        event.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      const inside = active instanceof Node && active !== container && container.contains(active)

      if (!inside) {
        // 포커스가 밖(body · 컨테이너 자체)에 있다 — 안으로 데려온다.
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    // 다음 프레임에 포커스를 안으로 — 열리는 렌더가 그려진 뒤. preventScroll: 모바일에서 .focus() 가
    // 페이지를 대상 요소로 스크롤시켜 모달을 열고 닫을 때 화면이 튀던 회귀를 막는다.
    const frame = requestAnimationFrame(() => {
      const container = containerRef.current
      if (!container) return
      if (document.activeElement && container.contains(document.activeElement)) return
      const target = autoFocus ? (getFocusableElements(container)[0] ?? container) : container
      target.focus({ preventScroll: true })
    })

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      const index = openTraps.indexOf(entry)
      if (index !== -1) openTraps.splice(index, 1)
      // inert 를 먼저 풀어야 연 버튼에 포커스를 돌려줄 수 있다.
      syncInert()
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true })
    }
  }, [isOpen, autoFocus])

  return containerRef
}
