'use client'

import { useEffect, type CSSProperties, type RefObject } from 'react'

/**
 * WCAG 2.2 SC 2.4.11 (Focus Not Obscured, Minimum) — 화면 아래에 떠 있는 겹층(동의 배너 · PWA 설치
 * 안내 · 매일 운세 알림 배너)이 키보드 포커스를 받은 컨트롤을 통째로 덮지 않게 한다(K2).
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
