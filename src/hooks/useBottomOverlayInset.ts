'use client'

import { useEffect, type CSSProperties, type RefObject } from 'react'

/**
 * WCAG 2.2 SC 2.4.11 (Focus Not Obscured, Minimum) — 화면 아래에 떠 있는 겹층(동의 배너 · PWA 설치
 * 안내 · 매일 운세 알림 배너)이 키보드 포커스를 받은 컨트롤을 통째로 덮지 않게 한다(K2). 화면 위 붙박이
 * 상단 바는 같은 방식의 useTopOverlayInset(이 파일 아래, M1).
 *
 * 떠 있는 겹층이 화면 아래에서 가리는 높이(겹층 위 끝 ~ 화면 아래 끝, 여유 포함)를 html 의 CSS 변수
 * `--bottom-overlay-h` 에 단다. globals.css 가 그 값으로
 *   - `html { scroll-padding-bottom }` — Tab 으로 옮겨 간 컨트롤을 브라우저가 겹층 위로 스크롤해 보인다;
 *   - `body::after` 높이 — 문서 맨 끝(푸터 링크)도 겹층 위까지 올라올 수 있다;
 * 를 잡고, 화면에 고정된 아래 버튼(맨 위로)은 그만큼 올라선다. 겹층이 모두 닫히면 변수를 지운다 —
 * 모두 0 이 되어 겹층이 없는 화면은 전과 같다. 스크롤 애니메이션은 더하지 않는다(브라우저 기본 그대로).
 */
const BOTTOM_OVERLAY_VAR = '--bottom-overlay-h'

/** 동의 배너 하나가 가리는 높이 — 설치 안내 · 알림 배너가 그 위로 쌓인다(서로 겹쳐 덮지 않게). */
export const CONSENT_OVERLAY_VAR = '--consent-overlay-h'

/** 겹층 위 끝과 포커스된 컨트롤 사이 여유 — 포커스 링(2px, offset 2px)까지 보이게. */
const BOTTOM_OVERLAY_GAP_PX = 8

/**
 * 가리는 높이의 상한(화면 높이 대비). 아주 낮은 화면에서 겹층이 화면 대부분을 차지해도
 * scroll-padding 이 화면보다 커져 '보이는 칸'이 없어지지 않게, 위쪽 1/4 은 늘 남긴다.
 */
const MAX_COVER_RATIO = 0.75

/**
 * 동의 배너 위로 쌓이는 아래 시트(설치 안내 · 알림 배너)의 자리. 인라인 style 로 둔다 — globals.css
 * 모바일 규칙 `[role='dialog'] { position: fixed; inset: 0 }` 이 Tailwind 클래스(같은 특이도, 앞선
 * 순서)를 이겨 시트를 화면 전체 판으로 부풀렸다(QA VH-6). 동의 배너가 떠 있으면 그 위 끝까지 올라선다.
 */
export const STACKED_BOTTOM_SHEET_POSITION: CSSProperties = {
  position: 'fixed',
  top: 'auto',
  bottom: `max(0.75rem, calc(env(safe-area-inset-bottom) + 0.375rem), var(${CONSENT_OVERLAY_VAR}, 0px))`,
  left: 'max(0.75rem, env(safe-area-inset-left))',
  right: 'max(0.75rem, env(safe-area-inset-right))',
  overflowY: 'visible',
}

type OverlayEntry = {
  /** 이 겹층 하나의 가리는 높이를 따로 달 CSS 변수(예: CONSENT_OVERLAY_VAR). */
  exposeAs?: string
}

const overlays = new Map<HTMLElement, OverlayEntry>()
/** 한 번이라도 단 exposeAs 변수 — 겹층이 닫히면 지운다. */
const exposedVars = new Set<string>()
let resizeObserver: ResizeObserver | null = null
let pendingFrame: number | null = null

function coveredHeight(el: HTMLElement): number {
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return 0
  const viewport = window.innerHeight
  const covered = Math.ceil(viewport - rect.top) + BOTTOM_OVERLAY_GAP_PX
  return Math.max(0, Math.min(covered, Math.floor(viewport * MAX_COVER_RATIO)))
}

function writeVar(name: string, px: number): boolean {
  const style = document.documentElement.style
  const next = px > 0 ? `${px}px` : ''
  if (style.getPropertyValue(name) === next) return false
  if (next) style.setProperty(name, next)
  else style.removeProperty(name)
  return true
}

/** 등록된 겹층을 모두 재고 변수를 다시 쓴다. */
function syncBottomOverlayInset(): void {
  if (typeof document === 'undefined') return
  let max = 0
  const exposed = new Map<string, number>()
  overlays.forEach((entry, el) => {
    const h = coveredHeight(el)
    max = Math.max(max, h)
    if (entry.exposeAs) exposed.set(entry.exposeAs, Math.max(exposed.get(entry.exposeAs) ?? 0, h))
  })
  let stackChanged = false
  exposedVars.forEach((name) => {
    if (writeVar(name, exposed.get(name) ?? 0)) stackChanged = true
  })
  writeVar(BOTTOM_OVERLAY_VAR, max)
  // 쌓이는 시트는 exposeAs 변수로 자리를 옮긴다 — 옮긴 뒤의 자리를 다음 프레임에 다시 잰다
  // (ResizeObserver 는 크기만 보고 자리 이동은 알리지 않는다). 동의 배너의 자리는 변수와 무관해 한 번에 멎는다.
  if (stackChanged && pendingFrame === null && typeof window.requestAnimationFrame === 'function') {
    pendingFrame = window.requestAnimationFrame(() => {
      pendingFrame = null
      syncBottomOverlayInset()
    })
  }
}

function onViewportChange(): void {
  syncBottomOverlayInset()
}

/**
 * 겹층 하나를 등록한다 — 크기(ResizeObserver) · 화면 크기 · 등장 애니메이션 끝을 따라 변수를 고친다.
 * 돌려준 함수로 풀면 변수를 다시 계산하고, 남은 겹층이 없으면 지운다.
 */
function registerBottomOverlay(el: HTMLElement, entry: OverlayEntry = {}): () => void {
  overlays.set(el, entry)
  if (entry.exposeAs) exposedVars.add(entry.exposeAs)
  if (overlays.size === 1) window.addEventListener('resize', onViewportChange)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver ??= new ResizeObserver(() => syncBottomOverlayInset())
    resizeObserver.observe(el)
  }
  // 등장 애니메이션(translateY)이 끝나야 제자리 — 그때 한 번 더 잰다.
  el.addEventListener('animationend', onViewportChange)
  el.addEventListener('transitionend', onViewportChange)
  syncBottomOverlayInset()

  return () => {
    overlays.delete(el)
    resizeObserver?.unobserve(el)
    el.removeEventListener('animationend', onViewportChange)
    el.removeEventListener('transitionend', onViewportChange)
    if (overlays.size === 0) {
      window.removeEventListener('resize', onViewportChange)
      resizeObserver?.disconnect()
      resizeObserver = null
    }
    syncBottomOverlayInset()
  }
}

/**
 * `active` 인 동안 `ref` 의 겹층을 아래 겹층으로 등록한다. 겹층은 이 값이 참일 때 DOM 에 그려져
 * 있어야 한다(조건부 렌더링이면 같은 조건을 넘긴다).
 */
export function useBottomOverlayInset(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  options: OverlayEntry = {}
): void {
  const { exposeAs } = options
  useEffect(() => {
    const el = ref.current
    if (!active || !el) return
    return registerBottomOverlay(el, { exposeAs })
  }, [ref, active, exposeAs])
}

// ---------------------------------------------------------------------------------------------
// 화면 위 겹층 — 붙박이 상단 바(GlobalHeader · AdminNav · 인앱 브라우저 안내)(M1, WCAG 2.4.11).
//
// Shift+Tab 으로 위로 돌아가거나 페이지 안 앵커(#…)로 뛰면 브라우저는 대상을 화면 맨 위 끝에 붙인다 —
// 고정 · sticky 상단 바가 있으면 그 밑에 통째로 숨는다(높이 48px 헤더 뒤의 한 줄 링크 · 버튼). 아래 겹층과
// 같은 방식으로, 떠 있는 상단 바가 가리는 높이(화면 위 끝 ~ 바 아래 끝 + 여유)를 html 의
// `--top-overlay-h` 에 달고 globals.css 가 `html { scroll-padding-top }` 으로 쓴다. 바가 없으면(자기
// 크롬을 그리는 홈 · 인생 흐름 · 달력 · 상담사) 변수가 없어 0 — 포커스가 없을 땐 아무것도 바뀌지 않는다.
// ---------------------------------------------------------------------------------------------

const TOP_OVERLAY_VAR = '--top-overlay-h'

/** e2e · 진단이 찾는 표지 — 상단 겹층으로 등록한 요소에 단다(Focus Not Obscured e2e). */
export const TOP_OVERLAY_ATTR = 'data-top-overlay'

/**
 * 가리는 높이의 상한(화면 높이 대비) — 아주 낮은 화면(가로 모드 폰)에서도 scroll-padding 이 화면을 다
 * 먹지 않게. 아래 겹층 상한(3/4)과 겹쳐도 보이는 칸이 남도록 1/3.
 */
const MAX_TOP_COVER_RATIO = 1 / 3

const topOverlays = new Set<HTMLElement>()
let topResizeObserver: ResizeObserver | null = null

/**
 * 상단 바 하나가 화면 위에서 가리는 높이. sticky 는 붙었을 때의 자리(computed top) + 높이 — 지금
 * 스크롤 위치와 무관하게 같은 값이라 스크롤마다 다시 재지 않는다. fixed 는 지금의 아래 끝.
 */
function coveredTopHeight(el: HTMLElement): number {
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return 0
  const viewport = window.innerHeight
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return 0
  const bottom =
    style.position === 'sticky' ? (parseFloat(style.top) || 0) + rect.height : rect.bottom
  if (bottom <= 0) return 0
  const covered = Math.ceil(bottom) + BOTTOM_OVERLAY_GAP_PX
  return Math.min(covered, Math.floor(viewport * MAX_TOP_COVER_RATIO))
}

function syncTopOverlayInset(): void {
  if (typeof document === 'undefined') return
  let max = 0
  topOverlays.forEach((el) => {
    max = Math.max(max, coveredTopHeight(el))
  })
  writeVar(TOP_OVERLAY_VAR, max)
}

function onTopViewportChange(): void {
  syncTopOverlayInset()
}

function registerTopOverlay(el: HTMLElement): () => void {
  topOverlays.add(el)
  if (topOverlays.size === 1) window.addEventListener('resize', onTopViewportChange)
  if (typeof ResizeObserver !== 'undefined') {
    topResizeObserver ??= new ResizeObserver(() => syncTopOverlayInset())
    topResizeObserver.observe(el)
  }
  el.addEventListener('animationend', onTopViewportChange)
  el.addEventListener('transitionend', onTopViewportChange)
  syncTopOverlayInset()

  return () => {
    topOverlays.delete(el)
    topResizeObserver?.unobserve(el)
    el.removeEventListener('animationend', onTopViewportChange)
    el.removeEventListener('transitionend', onTopViewportChange)
    if (topOverlays.size === 0) {
      window.removeEventListener('resize', onTopViewportChange)
      topResizeObserver?.disconnect()
      topResizeObserver = null
    }
    syncTopOverlayInset()
  }
}

/**
 * `active` 인 동안 `ref` 의 요소(화면 위에 고정 · sticky 로 붙는 상단 바)를 상단 겹층으로 등록한다 —
 * Shift+Tab · 앵커 이동으로 옮긴 포커스가 그 밑에 숨지 않게 html 의 scroll-padding-top 을 잡는다.
 * 요소엔 TOP_OVERLAY_ATTR 를 함께 단다(e2e 가 겹층을 찾는다).
 */
export function useTopOverlayInset(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const el = ref.current
    if (!active || !el) return
    return registerTopOverlay(el)
  }, [ref, active])
}
