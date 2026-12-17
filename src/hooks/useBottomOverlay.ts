'use client'

import { useEffect, type RefObject } from 'react'

/**
 * 화면 아래에 떠 있는 안내(쿠키 배너 · 앱 설치 안내 등)가 차지하는 높이를 <html> 에 알린다.
 *
 * - `data-bottom-overlay` — 하나라도 떠 있으면 붙는다.
 * - `--bottom-overlay-h` — 떠 있는 것 중 가장 큰 높이(요소 높이 + 화면 아래 여백, px).
 *
 * 하단에 붙는 UI(메인 홈 입력창)가 이걸 보고 겹쳐 쌓이지 않게 비켜 선다
 * (main-page.module.css). 여러 안내가 동시에 떠도 서로의 값을 지우지 않도록
 * 모듈 단위 레지스트리로 모아서 낸다.
 */
const active = new Map<symbol, number>()

function publish() {
  const root = document.documentElement
  if (active.size === 0) {
    root.removeAttribute('data-bottom-overlay')
    root.style.removeProperty('--bottom-overlay-h')
    return
  }
  root.setAttribute('data-bottom-overlay', 'open')
  root.style.setProperty('--bottom-overlay-h', `${Math.max(...active.values())}px`)
}

export function useBottomOverlay(ref: RefObject<HTMLElement | null>, visible: boolean) {
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return
    const el = ref.current
    if (!el) return
    const key = Symbol('bottom-overlay')
    const measure = () => {
      // 화면 아래 가장자리부터 안내 위쪽 끝까지 = 요소 높이 + bottom 여백.
      const bottomGap = parseFloat(window.getComputedStyle(el).bottom) || 0
      active.set(key, Math.max(0, Math.round(el.offsetHeight + bottomGap)))
      publish()
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
      active.delete(key)
      publish()
    }
  }, [ref, visible])
}
