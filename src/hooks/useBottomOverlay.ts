'use client'

import { useEffect, type RefObject } from 'react'

/**
 * 화면 아래에 떠 있는 안내(쿠키 배너 · 알림 안내 등)가 차지하는 높이를 <html> 에 알린다.
 *
 * - `data-bottom-overlay` — 하나라도 떠 있으면 붙는다.
 * - `--bottom-overlay-h` — 떠 있는 것 중 가장 큰 높이(요소 높이 + 화면 아래 여백, px).
 *
 * 하단에 붙는 UI 가 이걸 보고 그 바로 위에 선다 — 타로 · 운명 상담사 · 궁합 상담사의 공용 입력창
 * (ChatInputArea.module.css). 여러 안내가 동시에 떠도 서로의 값을 지우지 않도록
 * 모듈 단위 레지스트리로 모아서 낸다.
 *
 * 마운트돼 있어도 화면에서 빠져 있으면(높이 0 — 예: 폰에서 입력창에 글을 쓰는
 * 동안 globals.css 의 [data-bottom-card] 규칙이 display:none 으로 비켜 줄 때) 없는
 * 것으로 친다. ResizeObserver 가 그 전환(0 ↔ 실제 높이)마다 다시 잰다.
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
      if (el.offsetHeight <= 0) {
        active.delete(key)
      } else {
        // 화면 아래 가장자리부터 안내 위쪽 끝까지 = 요소 높이 + bottom 여백. 카드 높이는 글줄 때문에
        // 93.17px 처럼 소수로 끝나기도 한다(offsetHeight 는 93) — 올림해야 입력창이 카드 밑으로 들어가지 않는다.
        const bottomGap = parseFloat(window.getComputedStyle(el).bottom) || 0
        const height = Math.max(el.offsetHeight, el.getBoundingClientRect().height)
        const h = Math.max(0, Math.ceil(height + bottomGap))
        active.set(key, h)
      }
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
