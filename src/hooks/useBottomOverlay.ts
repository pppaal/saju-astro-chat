'use client'

import { useEffect, useState, type RefObject } from 'react'

/**
 * 화면 아래에 떠 있는 안내(쿠키 배너 · 앱 설치 안내 등)가 차지하는 높이를 <html> 에 알린다.
 *
 * - `data-bottom-overlay` — 하나라도 떠 있으면 붙는다.
 * - `--bottom-overlay-h` — 떠 있는 것 중 가장 큰 높이(요소 높이 + 화면 아래 여백, px).
 *
 * 하단에 붙는 UI 가 이걸 보고 그 바로 위에 선다 — 메인 홈 입력창(폰 · 데스크톱,
 * main-page.module.css)과 타로 · 운명 상담사 · 궁합 상담사의 공용 입력창
 * (ChatInputArea.module.css). 여러 안내가 동시에 떠도 서로의 값을 지우지 않도록
 * 모듈 단위 레지스트리로 모아서 낸다.
 *
 * 마운트돼 있어도 화면에서 빠져 있으면(높이 0 — 예: 폰에서 홈 입력창에 글을 쓰는
 * 동안 globals.css 의 [data-bottom-card] 규칙이 display:none 으로 비켜 줄 때) 없는
 * 것으로 친다. ResizeObserver 가 그 전환(0 ↔ 실제 높이)마다 다시 잰다.
 *
 * - `--bottom-overlay-reserve` — 마운트돼 있는 안내의 마지막 높이(잠시 비켜 서 있는
 *   동안에도 유지, 닫히면 지움). 가로로 눕힌 낮은 폰 홈은 이걸 페이지 끝 여백으로 써서,
 *   글을 쓰는 동안 여백이 줄었다 돌아오며 스크롤이 밀리지 않게 한다(main-page.module.css).
 */
const active = new Map<symbol, number>()
const reserved = new Map<symbol, number>()

function publish() {
  const root = document.documentElement
  if (reserved.size === 0) root.style.removeProperty('--bottom-overlay-reserve')
  else root.style.setProperty('--bottom-overlay-reserve', `${Math.max(...reserved.values())}px`)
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
        reserved.set(key, h)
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
      reserved.delete(key)
      publish()
    }
  }, [ref, visible])
}

/**
 * 이 화면이 마운트된 뒤 하단 안내가 한 번이라도 떴는지(`data-bottom-overlay`). 안내가 닫혀도 true 로
 * 남고, 화면이 언마운트되면 다음 마운트는 다시 false 부터 센다.
 *
 * 데스크톱 한 화면 홈은 배너가 떠 있는 동안 히어로를 줄여 서비스 목록 칸을 지킨다. 그 줄임을 배너에만
 * 묶으면 배너에 답하는 순간 히어로가 다시 펴져 'Explore readings' 와 입력창이 한꺼번에 밀렸다
 * (1280×800: 버튼 y323→410, 입력창 y488→627). 이 값으로 줄인 히어로를 그 화면이 떠 있는 동안
 * 그대로 두면, 답한 뒤엔 입력창만 배너가 비운 자리로 내려간다(main-page.module.css).
 */
export function useBottomOverlaySeen(): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (root.hasAttribute('data-bottom-overlay')) {
      setSeen(true)
      return
    }
    if (typeof MutationObserver === 'undefined') return
    const mo = new MutationObserver(() => {
      if (!root.hasAttribute('data-bottom-overlay')) return
      setSeen(true)
      mo.disconnect()
    })
    mo.observe(root, { attributes: true, attributeFilter: ['data-bottom-overlay'] })
    return () => mo.disconnect()
  }, [])
  return seen
}
