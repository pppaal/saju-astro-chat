import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import {
  COMPOSER_TYPING_ATTR,
  STEP_BACK_DELAY_MS,
  useBottomCardsStepAside,
} from '@/hooks/useBottomCardsStepAside'

// 홈 입력창에 글을 쓰는 동안 하단 안내 카드(쿠키 배너 · 앱 설치 안내)가 비켜 서되,
// 되돌아오는 건 탭이 다 끝난 뒤여야 한다. 포커스(:focus)에 바로 묶었더니 보내기 버튼
// 탭의 mousedown 에서 카드가 다시 떠 버튼을 덮고, 첫 탭의 click 이 카드 쪽으로 샜다
// (안드로이드에서 첫 탭이 아무 일도 안 함).
function Composer() {
  const ref = useRef<HTMLDivElement>(null)
  useBottomCardsStepAside(ref)
  return (
    <div ref={ref} data-bottom-composer="">
      <textarea aria-label="question" />
      <button type="button">send</button>
    </div>
  )
}

const typingFlag = () => document.documentElement.hasAttribute(COMPOSER_TYPING_ATTR)
const pointer = (type: string, pointerId = 1) => {
  const ev = new Event(type, { bubbles: true })
  Object.defineProperty(ev, 'pointerId', { value: pointerId })
  document.dispatchEvent(ev)
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.documentElement.removeAttribute(COMPOSER_TYPING_ATTR)
})

describe('useBottomCardsStepAside', () => {
  it('marks <html> while the composer textarea is focused, after the tap that focused it', () => {
    const { getByLabelText } = render(<Composer />)
    act(() => getByLabelText('question').focus())
    // 탭 중간(mouseup/click 전)에 입력창이 내려앉지 않게 다음 태스크에서.
    expect(typingFlag()).toBe(false)
    act(() => vi.advanceTimersByTime(0))
    expect(typingFlag()).toBe(true)
  })

  it('keeps the cards away through the send tap and brings them back afterwards', () => {
    const onClick = vi.fn()
    const { getByLabelText, getByText } = render(<Composer />)
    const send = getByText('send')
    send.addEventListener('click', onClick)
    act(() => {
      getByLabelText('question').focus()
      vi.advanceTimersByTime(0)
    })
    // 터치 탭: pointerdown → pointerup → (mousedown 에서 포커스 이동) → click.
    act(() => {
      pointer('pointerdown')
      pointer('pointerup')
      send.focus()
    })
    expect(typingFlag()).toBe(true)
    act(() => send.click())
    expect(onClick).toHaveBeenCalledTimes(1)
    act(() => vi.advanceTimersByTime(STEP_BACK_DELAY_MS - 1))
    expect(typingFlag()).toBe(true)
    act(() => vi.advanceTimersByTime(1))
    expect(typingFlag()).toBe(false)
  })

  it('waits for a held pointer (mouse) to be released before counting down', () => {
    const { getByLabelText, getByText } = render(<Composer />)
    act(() => {
      getByLabelText('question').focus()
      vi.advanceTimersByTime(0)
    })
    act(() => {
      pointer('pointerdown', 7)
      getByText('send').focus()
    })
    act(() => vi.advanceTimersByTime(STEP_BACK_DELAY_MS * 4))
    expect(typingFlag()).toBe(true)
    act(() => pointer('pointerup', 7))
    expect(typingFlag()).toBe(true)
    act(() => vi.advanceTimersByTime(STEP_BACK_DELAY_MS))
    expect(typingFlag()).toBe(false)
  })

  it('stays marked when focus comes back to the textarea before the delay ends', () => {
    const { getByLabelText, getByText } = render(<Composer />)
    const ta = getByLabelText('question')
    act(() => {
      ta.focus()
      vi.advanceTimersByTime(0)
    })
    act(() => getByText('send').focus())
    act(() => vi.advanceTimersByTime(STEP_BACK_DELAY_MS / 2))
    act(() => ta.focus())
    act(() => vi.advanceTimersByTime(STEP_BACK_DELAY_MS * 2))
    expect(typingFlag()).toBe(true)
  })

  it('ignores focus on the other composer controls (source chips, send)', () => {
    const { getByText } = render(<Composer />)
    act(() => {
      getByText('send').focus()
      vi.advanceTimersByTime(STEP_BACK_DELAY_MS)
    })
    expect(typingFlag()).toBe(false)
  })

  it('clears the mark on unmount (navigating to the counselor)', () => {
    const { getByLabelText, unmount } = render(<Composer />)
    act(() => {
      getByLabelText('question').focus()
      vi.advanceTimersByTime(0)
    })
    expect(typingFlag()).toBe(true)
    unmount()
    expect(typingFlag()).toBe(false)
  })
})
