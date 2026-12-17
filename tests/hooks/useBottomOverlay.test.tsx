import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { useBottomOverlay } from '@/hooks/useBottomOverlay'

// 화면 아래 안내(쿠키 배너 · 앱 설치 안내)가 떠 있는 동안 <html> 에 높이를 알려,
// 홈 입력창이 그 위로 겹쳐 쌓이지 않고 비켜 서게 한다.
function Overlay({
  visible,
  height,
  bottom,
}: {
  visible: boolean
  height: number
  bottom: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  useBottomOverlay(ref, visible)
  return (
    <div
      ref={(el) => {
        if (el) Object.defineProperty(el, 'offsetHeight', { configurable: true, value: height })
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
