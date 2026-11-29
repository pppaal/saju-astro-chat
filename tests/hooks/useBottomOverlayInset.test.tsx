/**
 * K2 — WCAG 2.2 SC 2.4.11: 화면 아래 겹층(동의 배너 · 설치 안내 · 알림 배너)이 가리는 높이를
 * html 의 --bottom-overlay-h 에 달고(globals.css 가 scroll-padding-bottom · 문서 끝 빈칸 · 맨 위로
 * 버튼에 쓴다), 겹층이 닫히면 지운다. 동의 배너는 --consent-overlay-h 도 달아 다른 시트가 그 위로 쌓인다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useRef } from 'react'
import { readFileSync } from 'fs'
import path from 'path'
import {
  CONSENT_OVERLAY_VAR,
  STACKED_BOTTOM_SHEET_POSITION,
  useBottomOverlayInset,
  useTopOverlayInset,
} from '@/hooks/useBottomOverlayInset'

/** globals.css(scroll-padding-bottom · body::after) · ScrollToTop · AppShell 이 읽는 변수 이름. */
const BOTTOM_OVERLAY_VAR = '--bottom-overlay-h'
/** 겹층 위 끝과 포커스 컨트롤 사이 여유(포커스 링 2px + offset 2px 를 덮지 않게) — 모듈과 같은 값. */
const BOTTOM_OVERLAY_GAP_PX = 8

/** 훅으로 겹층 하나를 등록한다(active) — 돌려준 함수로 언마운트(닫힘). */
function registerBottomOverlay(el: HTMLElement, options: { exposeAs?: string } = {}): () => void {
  const { unmount } = renderHook(() => {
    const ref = useRef<HTMLElement | null>(el)
    useBottomOverlayInset(ref, true, options)
  })
  return unmount
}

type Rect = { top: number; height: number; width?: number }

/** 겹층 하나 — getBoundingClientRect 를 rect() 가 정한다(happy-dom 은 배치를 계산하지 않는다). */
function overlay(rect: () => Rect): HTMLDivElement {
  const el = document.createElement('div')
  document.body.appendChild(el)
  el.getBoundingClientRect = () => {
    const r = rect()
    const width = r.width ?? 360
    return {
      top: r.top,
      bottom: r.top + r.height,
      left: 0,
      right: width,
      width,
      height: r.height,
      x: 0,
      y: r.top,
      toJSON: () => ({}),
    } as DOMRect
  }
  return el
}

function cssVar(name: string): string {
  return document.documentElement.style.getPropertyValue(name)
}

/** ResizeObserver 대역 — 관찰 중인 요소의 크기가 바뀐 것처럼 콜백을 부른다. */
const observers: Array<{ cb: ResizeObserverCallback; els: Set<Element> }> = []
class FakeResizeObserver {
  private entry: { cb: ResizeObserverCallback; els: Set<Element> }
  constructor(cb: ResizeObserverCallback) {
    this.entry = { cb, els: new Set() }
    observers.push(this.entry)
  }
  observe(el: Element) {
    this.entry.els.add(el)
  }
  unobserve(el: Element) {
    this.entry.els.delete(el)
  }
  disconnect() {
    this.entry.els.clear()
  }
}
function fireResize(el: Element) {
  for (const o of observers) {
    if (o.els.has(el)) o.cb([], o as unknown as ResizeObserver)
  }
}

let cleanups: Array<() => void> = []

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
})

afterEach(() => {
  for (const off of cleanups.splice(0)) off()
  observers.length = 0
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('style')
  vi.unstubAllGlobals()
})

describe('useBottomOverlayInset — 가리는 높이', () => {
  it('겹층 위 끝부터 화면 아래 끝까지(+ 여유)를 --bottom-overlay-h 에 단다', () => {
    const el = overlay(() => ({ top: 600, height: 180 }))
    cleanups.push(registerBottomOverlay(el))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${200 + BOTTOM_OVERLAY_GAP_PX}px`)
    // exposeAs 를 주지 않았으면 동의 배너 변수는 건드리지 않는다.
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe('')
  })

  it('풀면 변수를 지운다 — 겹층이 없는 화면은 전과 같다(값 0 → 속성 없음)', () => {
    const el = overlay(() => ({ top: 600, height: 180 }))
    const off = registerBottomOverlay(el, { exposeAs: CONSENT_OVERLAY_VAR })
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe(`${200 + BOTTOM_OVERLAY_GAP_PX}px`)
    off()
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe('')
    expect(document.documentElement.getAttribute('style') ?? '').not.toContain('overlay')
  })

  it('여럿이면 가장 많이 가리는 겹층을 따르고, 하나가 닫히면 남은 것으로 다시 잰다', () => {
    const consent = overlay(() => ({ top: 640, height: 140 }))
    const pwa = overlay(() => ({ top: 520, height: 100 }))
    const offConsent = registerBottomOverlay(consent, { exposeAs: CONSENT_OVERLAY_VAR })
    const offPwa = registerBottomOverlay(pwa)
    cleanups.push(offPwa)
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${280 + BOTTOM_OVERLAY_GAP_PX}px`)
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe(`${160 + BOTTOM_OVERLAY_GAP_PX}px`)
    offConsent()
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${280 + BOTTOM_OVERLAY_GAP_PX}px`)
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe('')
  })

  it('겹층 크기가 바뀌면(ResizeObserver) · 화면 크기가 바뀌면(resize) 다시 잰다', () => {
    let top = 600
    const el = overlay(() => ({ top, height: 800 - top }))
    cleanups.push(registerBottomOverlay(el))
    top = 560
    fireResize(el)
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${240 + BOTTOM_OVERLAY_GAP_PX}px`)
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
    window.dispatchEvent(new Event('resize'))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${340 + BOTTOM_OVERLAY_GAP_PX}px`)
  })

  it('등장 애니메이션(translateY)이 끝나면 제자리에서 다시 잰다', () => {
    let top = 608 // 슬라이드 업 첫 프레임 — 8px 아래
    const el = overlay(() => ({ top, height: 180 }))
    cleanups.push(registerBottomOverlay(el))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${192 + BOTTOM_OVERLAY_GAP_PX}px`)
    top = 600
    el.dispatchEvent(new Event('animationend'))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${200 + BOTTOM_OVERLAY_GAP_PX}px`)
  })

  it('화면 대부분을 덮어도 위쪽 1/4 은 남긴다(scroll-padding 이 화면보다 커지지 않게)', () => {
    const el = overlay(() => ({ top: 0, height: 800 }))
    cleanups.push(registerBottomOverlay(el))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('600px')
  })

  it('크기가 0 인(그려지지 않은) 겹층은 가리지 않는다', () => {
    const el = overlay(() => ({ top: 0, height: 0, width: 0 }))
    cleanups.push(registerBottomOverlay(el))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
  })

  it('동의 배너 변수로 자리를 옮기는 시트는 옮긴 뒤 자리를 다음 프레임에 다시 잰다', async () => {
    // 설치 안내 — bottom: max(12px, var(--consent-overlay-h)) 처럼 동의 배너 위로 쌓인다.
    const pwa = overlay(() => {
      const lift = parseFloat(cssVar(CONSENT_OVERLAY_VAR)) || 12
      return { top: 800 - lift - 90, height: 90 }
    })
    const consent = overlay(() => ({ top: 640, height: 140 }))
    cleanups.push(registerBottomOverlay(pwa))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${102 + BOTTOM_OVERLAY_GAP_PX}px`)
    cleanups.push(registerBottomOverlay(consent, { exposeAs: CONSENT_OVERLAY_VAR }))
    const consentH = 160 + BOTTOM_OVERLAY_GAP_PX
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe(`${consentH}px`)
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    // 시트 위 끝 = 800 - consentH - 90 → 가리는 높이 = consentH + 90 (+ 여유)
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${consentH + 90 + BOTTOM_OVERLAY_GAP_PX}px`)
    // 한 번 더 재도 그대로 — 동의 배너 자리는 변수와 무관해 멎는다.
    window.dispatchEvent(new Event('resize'))
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${consentH + 90 + BOTTOM_OVERLAY_GAP_PX}px`)
  })
})

describe('STACKED_BOTTOM_SHEET_POSITION', () => {
  it('아래에 붙는 인라인 자리 — 모바일 [role=dialog] inset:0 을 이기고, 동의 배너가 있으면 그 위로 선다', () => {
    expect(STACKED_BOTTOM_SHEET_POSITION.position).toBe('fixed')
    expect(STACKED_BOTTOM_SHEET_POSITION.top).toBe('auto')
    expect(STACKED_BOTTOM_SHEET_POSITION.bottom).toBe(
      'max(0.75rem, calc(env(safe-area-inset-bottom) + 0.375rem), var(--consent-overlay-h, 0px))'
    )
    expect(STACKED_BOTTOM_SHEET_POSITION.left).toBe('max(0.75rem, env(safe-area-inset-left))')
    expect(STACKED_BOTTOM_SHEET_POSITION.right).toBe('max(0.75rem, env(safe-area-inset-right))')
  })
})

describe('useBottomOverlayInset — 등록 수명', () => {
  it('active 인 동안만 등록하고, 꺼지거나 언마운트되면 지운다', () => {
    const el = overlay(() => ({ top: 650, height: 130 }))
    const { rerender, unmount } = renderHook(
      ({ active }: { active: boolean }) => {
        const ref = useRef<HTMLElement | null>(el)
        useBottomOverlayInset(ref, active, { exposeAs: CONSENT_OVERLAY_VAR })
      },
      { initialProps: { active: false } }
    )
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
    rerender({ active: true })
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe(`${150 + BOTTOM_OVERLAY_GAP_PX}px`)
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe(`${150 + BOTTOM_OVERLAY_GAP_PX}px`)
    rerender({ active: false })
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
    rerender({ active: true })
    unmount()
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
    expect(cssVar(CONSENT_OVERLAY_VAR)).toBe('')
  })

  it('ref 가 비어 있으면(겹층이 아직 그려지지 않음) 아무것도 달지 않는다', () => {
    renderHook(() => {
      const ref = useRef<HTMLElement | null>(null)
      useBottomOverlayInset(ref, true)
    })
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
  })
})

// M1 — 화면 위 붙박이 상단 바(GlobalHeader · AdminNav · 인앱 브라우저 안내)가 가리는 높이를
// --top-overlay-h 에 달고(globals.css html scroll-padding-top), 바가 사라지면 지운다. Shift+Tab · 앵커로
// 옮긴 포커스가 바 밑에 숨지 않게(WCAG 2.4.11).
const TOP_OVERLAY_VAR = '--top-overlay-h'

function registerTopOverlay(el: HTMLElement, active = true) {
  return renderHook(
    ({ on }: { on: boolean }) => {
      const ref = useRef<HTMLElement | null>(el)
      useTopOverlayInset(ref, on)
    },
    { initialProps: { on: active } }
  )
}

describe('useTopOverlayInset — 상단 바가 가리는 높이', () => {
  it('fixed 바: 화면 위 끝부터 바 아래 끝까지(+ 여유)를 --top-overlay-h 에, 닫히면 지운다', () => {
    const header = overlay(() => ({ top: 0, height: 48 }))
    header.style.position = 'fixed'
    const { unmount } = registerTopOverlay(header)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${48 + BOTTOM_OVERLAY_GAP_PX}px`)
    // 아래 겹층 변수는 건드리지 않는다.
    expect(cssVar(BOTTOM_OVERLAY_VAR)).toBe('')
    unmount()
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('')
  })

  it('sticky 바: 붙었을 때의 자리(top) + 높이 — 지금 스크롤 위치(아직 붙기 전)와 무관', () => {
    const nav = overlay(() => ({ top: 300, height: 60 }))
    nav.style.position = 'sticky'
    nav.style.top = '0px'
    registerTopOverlay(nav)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${60 + BOTTOM_OVERLAY_GAP_PX}px`)
  })

  it('여럿이면 가장 깊게 가리는 것 — 인앱 안내(위 0~92) + 헤더(0~48) → 92', () => {
    const header = overlay(() => ({ top: 0, height: 48 }))
    header.style.position = 'fixed'
    const notice = overlay(() => ({ top: 0, height: 92 }))
    notice.style.position = 'fixed'
    const a = registerTopOverlay(header)
    const b = registerTopOverlay(notice)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${92 + BOTTOM_OVERLAY_GAP_PX}px`)
    b.unmount()
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${48 + BOTTOM_OVERLAY_GAP_PX}px`)
    a.unmount()
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('')
  })

  it('크기가 바뀌면(헤더 줄바꿈 · 안내 접힘) 다시 잰다', () => {
    let height = 48
    const header = overlay(() => ({ top: 0, height }))
    header.style.position = 'fixed'
    registerTopOverlay(header)
    height = 96
    act(() => fireResize(header))
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${96 + BOTTOM_OVERLAY_GAP_PX}px`)
  })

  it('화면 위로 숨은 바(아래 끝 ≤ 0) · 0 크기는 가리지 않는다', () => {
    const hidden = overlay(() => ({ top: -60, height: 56 }))
    hidden.style.position = 'fixed'
    registerTopOverlay(hidden)
    const empty = overlay(() => ({ top: 0, height: 0, width: 0 }))
    registerTopOverlay(empty)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('')
  })

  it('상한 — 아주 낮은 화면에서도 화면의 1/3 까지만(보이는 칸을 남긴다)', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 300 })
    const tall = overlay(() => ({ top: 0, height: 200 }))
    tall.style.position = 'fixed'
    registerTopOverlay(tall)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('100px')
  })

  it('active 가 아니면(헤더를 그리지 않는 화면) 등록하지 않는다', () => {
    const header = overlay(() => ({ top: 0, height: 48 }))
    header.style.position = 'fixed'
    const { rerender } = registerTopOverlay(header, false)
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('')
    rerender({ on: true })
    expect(cssVar(TOP_OVERLAY_VAR)).toBe(`${48 + BOTTOM_OVERLAY_GAP_PX}px`)
    rerender({ on: false })
    expect(cssVar(TOP_OVERLAY_VAR)).toBe('')
  })
})

describe('useTopOverlayInset — 연결', () => {
  const read = (rel: string) => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8')

  it('globals.css 의 html 규칙이 두 변수로 scroll-padding 을 잡는다(없으면 0)', () => {
    const html = read('app/globals.css')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .match(/(^|\n)html \{([^}]*)\}/)
    expect(html?.[2]).toMatch(/scroll-padding-top:\s*var\(--top-overlay-h,\s*0px\)/)
    expect(html?.[2]).toMatch(/scroll-padding-bottom:\s*var\(--bottom-overlay-h,\s*0px\)/)
  })

  it.each([
    'components/ui/GlobalHeader.tsx',
    'app/admin/AdminNav.tsx',
    'components/ui/InAppBrowserNotice.tsx',
  ])('%s — 붙박이 상단 바를 등록하고 표지(data-top-overlay)를 단다', (rel) => {
    const src = read(rel)
    expect(src).toMatch(/useTopOverlayInset\(\w+Ref, /)
    expect(src).toContain('[TOP_OVERLAY_ATTR]')
  })
})
