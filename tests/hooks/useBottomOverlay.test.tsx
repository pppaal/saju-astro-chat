import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import fs from 'fs'
import path from 'path'
import { useBottomOverlay } from '@/hooks/useBottomOverlay'

// 화면 아래 안내(쿠키 배너 · 앱 설치 안내)가 떠 있는 동안 <html> 에 높이를 알려,
// 홈 입력창이 그 위로 겹쳐 쌓이지 않고 비켜 서게 한다.
function Overlay({
  visible,
  height,
  bottom,
}: {
  visible: boolean
  height: number | (() => number)
  bottom: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  useBottomOverlay(ref, visible)
  return (
    <div
      ref={(el) => {
        if (el) {
          Object.defineProperty(el, 'offsetHeight', {
            configurable: true,
            get: typeof height === 'function' ? height : () => height,
          })
        }
        ref.current = el
      }}
      style={{ position: 'fixed', bottom: `${bottom}px` }}
    />
  )
}

const root = () => document.documentElement
const flag = () => root().getAttribute('data-bottom-overlay')
const height = () => root().style.getPropertyValue('--bottom-overlay-h')

afterEach(() => {
  cleanup()
})

describe('useBottomOverlay', () => {
  it('publishes the overlay height (element + bottom gap) while visible', () => {
    const { unmount } = render(<Overlay visible height={120} bottom={12} />)
    expect(flag()).toBe('open')
    expect(height()).toBe('132px')
    unmount()
    expect(flag()).toBeNull()
    expect(height()).toBe('')
  })

  it('publishes nothing while hidden and clears when it hides', () => {
    const { rerender } = render(<Overlay visible={false} height={120} bottom={0} />)
    expect(flag()).toBeNull()
    rerender(<Overlay visible height={120} bottom={0} />)
    expect(height()).toBe('120px')
    rerender(<Overlay visible={false} height={120} bottom={0} />)
    expect(flag()).toBeNull()
    expect(height()).toBe('')
  })

  // 폰에서 글을 쓰는 동안 카드가 display:none 으로 비켜 서면(globals.css) 높이가 0 이 된다 —
  // 그동안은 "안내 없음"이라 입력창이 키보드 바로 위로 내려온다. 다시 보이면 다시 낸다.
  it('treats a mounted but hidden (0 height) overlay as absent and re-publishes when it returns', () => {
    let h = 0
    render(<Overlay visible height={() => h} bottom={12} />)
    expect(flag()).toBeNull()
    expect(height()).toBe('')
    act(() => {
      h = 100
      window.dispatchEvent(new Event('resize'))
    })
    expect(flag()).toBe('open')
    expect(height()).toBe('112px')
    act(() => {
      h = 0
      window.dispatchEvent(new Event('resize'))
    })
    expect(flag()).toBeNull()
    expect(height()).toBe('')
  })

  it('keeps the tallest of several overlays and does not clear the others', () => {
    const a = render(<Overlay visible height={80} bottom={0} />)
    const b = render(<Overlay visible height={150} bottom={10} />)
    expect(height()).toBe('160px')
    b.unmount()
    expect(flag()).toBe('open')
    expect(height()).toBe('80px')
    a.unmount()
    expect(flag()).toBeNull()
  })
})

// 쿠키 배너 · 앱 설치 안내(data-bottom-card)는 터치 화면에서 홈 입력창([data-bottom-composer])에
// 글을 쓰는 동안 숨는다 — 안드로이드는 화면이 키보드 위로 줄어 카드가 입력창을 밀어냈다.
describe('bottom cards step aside while typing in the home composer', () => {
  const css = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8')
  const at = css.indexOf('[data-bottom-card] {')
  const start = css.lastIndexOf('@media (pointer: coarse) {', at)

  it('hides [data-bottom-card] while the bottom composer textarea is focused on touch screens', () => {
    expect(at).toBeGreaterThan(-1)
    expect(start).toBeGreaterThan(-1)
    const rule = css.slice(start, css.indexOf('}', at) + 1)
    expect(rule).toMatch(
      /html:has\(\[data-bottom-composer\] textarea:focus\) \[data-bottom-card\]\s*{\s*display:\s*none;/
    )
  })

  it('is wired to the home composer (and not to inputs that auto-focus)', () => {
    const src = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8')
    expect(src('src/app/(main)/components/HomeChatInput.tsx')).toContain('data-bottom-composer=""')
    // 상담사 입력창은 열리자마자 자동 포커스한다 — 여기 붙이면 동의 배너가 안 보이게 된다.
    expect(src('src/components/destiny-map/chat-panels/ChatInputArea.tsx')).not.toContain(
      'data-bottom-composer'
    )
    expect(src('src/components/consent/ConsentBanner.tsx')).toContain('data-bottom-card=""')
    expect(src('src/components/pwa/PWAInstallPrompt.tsx')).toContain('data-bottom-card=""')
  })
})
