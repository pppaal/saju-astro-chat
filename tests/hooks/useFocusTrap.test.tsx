/**
 * useFocusTrap — 모든 aria-modal 대화상자가 쓰는 공용 동작(M1).
 * 포커스를 안으로 · Tab/Shift+Tab 순환(밖에 있던 포커스도 안으로) · 바깥 inert(토스트 영역 제외) ·
 * Esc(맨 위 모달만, 조합 중 · 처리된 Esc 제외) · 닫히면 연 버튼으로 · 모달 위 모달.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { useFocusTrap, getFocusableElements, INERT_EXEMPT_ATTR } from '@/hooks/useFocusTrap'

async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
  })
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  act(() => {
    ;(document.activeElement ?? document.body).dispatchEvent(event)
  })
  return event
}

function Dialog({
  open,
  label = 'Dialog',
  autoFocus,
  onEscape,
  children,
}: {
  open: boolean
  label?: string
  autoFocus?: boolean
  onEscape?: () => void
  children?: React.ReactNode
}) {
  const ref = useFocusTrap(open, { autoFocus, onEscape })
  if (!open) return null
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      {children ?? (
        <>
          <button type="button">{`${label} first`}</button>
          <input aria-label={`${label} field`} />
          <button type="button">{`${label} last`}</button>
        </>
      )}
    </div>
  )
}

/** 페이지 + 연 버튼 + 모달 + 토스트 영역. */
function Page({
  initialOpen = false,
  autoFocus,
  onEscape,
}: {
  initialOpen?: boolean
  autoFocus?: boolean
  onEscape?: () => void
}) {
  const [open, setOpen] = useState(initialOpen)
  return (
    <div>
      <header>
        <a href="#main">Skip</a>
      </header>
      <div data-testid="page">
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <input aria-label="Background field" />
      </div>
      <div data-testid="toasts" role="region" aria-live="polite" {...{ [INERT_EXEMPT_ATTR]: '' }}>
        <button type="button">Dismiss toast</button>
      </div>
      <Dialog
        open={open}
        autoFocus={autoFocus}
        onEscape={() => {
          onEscape?.()
          setOpen(false)
        }}
      />
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useFocusTrap — 열릴 때 포커스', () => {
  it('첫 컨트롤로 포커스를 옮긴다', async () => {
    render(<Page initialOpen />)
    await nextFrame()
    expect(screen.getByRole('button', { name: 'Dialog first' })).toHaveFocus()
  })

  it('autoFocus: false 면 대화상자 자체에 둔다(입력창에 포커스 → 모바일 키보드를 띄우지 않게)', async () => {
    render(<Page initialOpen autoFocus={false} />)
    await nextFrame()
    expect(screen.getByRole('dialog')).toHaveFocus()
  })

  it('이미 안의 컨트롤이 포커스를 가졌으면 그대로 둔다', async () => {
    function AutoFocused() {
      const ref = useFocusTrap(true)
      return (
        <div ref={ref} role="dialog" aria-modal="true">
          <button type="button">One</button>
          <input aria-label="Two" autoFocus />
        </div>
      )
    }
    render(<AutoFocused />)
    await nextFrame()
    expect(screen.getByRole('textbox', { name: 'Two' })).toHaveFocus()
  })

  it('컨트롤이 없으면 대화상자에 포커스를 둔다', async () => {
    render(
      <Dialog open>
        <p>Nothing to press</p>
      </Dialog>
    )
    await nextFrame()
    expect(screen.getByRole('dialog')).toHaveFocus()
    // Tab 은 밖으로 나가지 않는다.
    expect(press('Tab').defaultPrevented).toBe(true)
  })
})

describe('useFocusTrap — Tab 은 대화상자 안에서만', () => {
  it('마지막에서 Tab → 첫, 첫에서 Shift+Tab → 마지막', async () => {
    render(<Page initialOpen />)
    await nextFrame()
    const first = screen.getByRole('button', { name: 'Dialog first' })
    const last = screen.getByRole('button', { name: 'Dialog last' })

    act(() => last.focus())
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(first).toHaveFocus()

    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(last).toHaveFocus()
  })

  it('가운데에선 브라우저 기본 이동에 맡긴다', async () => {
    render(<Page initialOpen />)
    await nextFrame()
    act(() => screen.getByRole('textbox', { name: 'Dialog field' }).focus())
    expect(press('Tab').defaultPrevented).toBe(false)
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(false)
  })

  it('포커스가 밖(토스트 · body)에 있으면 Tab 은 첫, Shift+Tab 은 마지막으로 데려온다', async () => {
    render(<Page initialOpen />)
    await nextFrame()
    // 뒤의 폼은 inert 라 포커스를 받지 못한다.
    const background = screen.getByRole('textbox', { name: 'Background field', hidden: true })
    act(() => background.focus())
    expect(background).not.toHaveFocus()
    // inert 가 아닌 바깥(토스트 닫기)에 포커스가 있어도 다음 Tab 은 대화상자 안으로.
    act(() => screen.getByRole('button', { name: 'Dismiss toast' }).focus())
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(screen.getByRole('button', { name: 'Dialog first' })).toHaveFocus()

    act(() => (document.activeElement as HTMLElement).blur())
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(screen.getByRole('button', { name: 'Dialog last' })).toHaveFocus()
  })

  it('autoFocus: false 로 대화상자에 선 뒤 Shift+Tab 도 안의 마지막으로', async () => {
    render(<Page initialOpen autoFocus={false} />)
    await nextFrame()
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(screen.getByRole('button', { name: 'Dialog last' })).toHaveFocus()
  })

  it('숨김 · disabled · tabindex=-1 · inert 안의 컨트롤은 세지 않는다', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <button style="display:none">hidden</button>
      <button disabled>disabled</button>
      <button tabindex="-1">skip</button>
      <div inert><button>inert</button></div>
      <input type="hidden" />
      <button hidden>hidden attr</button>
      <a href="#x">link</a>
      <button>button</button>
      <div tabindex="0">div</div>`
    document.body.appendChild(root)
    expect(getFocusableElements(root).map((el) => el.textContent || el.tagName)).toEqual([
      'link',
      'button',
      'div',
    ])
    root.remove()
  })
})

describe('useFocusTrap — 바깥은 inert', () => {
  it('열린 동안 페이지 · 헤더 등 형제가 inert, 대화상자 · 조상 · 토스트 영역은 아니다 — 닫히면 모두 뗀다', async () => {
    render(<Page />)
    act(() => screen.getByRole('button', { name: 'Open' }).click())
    await nextFrame()

    const dialog = screen.getByRole('dialog')
    expect(screen.getByTestId('page')).toHaveAttribute('inert')
    expect(document.querySelector('header')).toHaveAttribute('inert')
    expect(screen.getByTestId('toasts')).not.toHaveAttribute('inert')
    expect(dialog).not.toHaveAttribute('inert')
    for (let el = dialog.parentElement; el && el !== document.body; el = el.parentElement) {
      expect(el).not.toHaveAttribute('inert')
    }

    press('Escape')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  })

  it('남이 단 inert 는 건드리지 않는다', async () => {
    const other = document.createElement('div')
    other.setAttribute('inert', '')
    document.body.appendChild(other)
    const { unmount } = render(<Page initialOpen />)
    await nextFrame()
    unmount()
    expect(other).toHaveAttribute('inert')
    other.remove()
  })

  it('막이 대화상자 바깥 형제면 둘을 감싼 요소를 컨테이너로 — 막은 inert 가 아니다', async () => {
    function Drawer() {
      const ref = useFocusTrap(true)
      return (
        <div ref={ref} className="contents">
          <div data-testid="backdrop" aria-hidden="true" />
          <aside role="dialog" aria-modal="true" aria-label="Menu">
            <a href="/">Home</a>
          </aside>
        </div>
      )
    }
    render(
      <div>
        <button type="button">Hamburger</button>
        <Drawer />
      </div>
    )
    await nextFrame()
    expect(screen.getByTestId('backdrop')).not.toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Hamburger', hidden: true })).toHaveAttribute('inert')
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus()
  })
})

describe('useFocusTrap — Esc', () => {
  it('onEscape 가 있으면 Esc 로 닫고, 연 버튼으로 포커스를 돌려준다', async () => {
    const onEscape = vi.fn()
    render(<Page onEscape={onEscape} />)
    const opener = screen.getByRole('button', { name: 'Open' })
    act(() => opener.focus())
    act(() => opener.click())
    await nextFrame()
    expect(screen.getByRole('button', { name: 'Dialog first' })).toHaveFocus()

    const event = press('Escape')
    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('onEscape 가 없으면(막는 모달) Esc 는 아무것도 하지 않는다', async () => {
    render(<Dialog open />)
    await nextFrame()
    expect(press('Escape').defaultPrevented).toBe(false)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('한글 조합 중 · 안쪽 위젯이 이미 처리한 Esc 는 닫지 않는다', async () => {
    const onEscape = vi.fn()
    render(<Dialog open onEscape={onEscape} />)
    await nextFrame()
    press('Escape', { isComposing: true })
    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    handled.preventDefault()
    act(() => {
      document.activeElement?.dispatchEvent(handled)
    })
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('닫혀 있으면 키를 받지 않는다', () => {
    const onEscape = vi.fn()
    render(<Dialog open={false} onEscape={onEscape} />)
    press('Escape')
    expect(onEscape).not.toHaveBeenCalled()
  })
})

describe('useFocusTrap — 모달 위 모달', () => {
  function Stack({ inner }: { inner: boolean }) {
    return (
      <div>
        <button type="button">Background</button>
        <Dialog open label="Outer" onEscape={outerEscape} />
        <Dialog open={inner} label="Inner" onEscape={innerEscape} />
      </div>
    )
  }
  const outerEscape = vi.fn()
  const innerEscape = vi.fn()

  it('맨 위만 키를 받고 바깥(아래 모달 포함)을 inert 로 — 닫히면 아래 모달이 다시 잡는다', async () => {
    outerEscape.mockClear()
    innerEscape.mockClear()
    const { rerender } = render(<Stack inner={false} />)
    await nextFrame()
    const outer = screen.getByRole('dialog', { name: 'Outer' })
    expect(outer).not.toHaveAttribute('inert')

    rerender(<Stack inner />)
    await nextFrame()
    const inner = screen.getByRole('dialog', { name: 'Inner' })
    expect(screen.getByRole('button', { name: 'Inner first' })).toHaveFocus()
    expect(outer).toHaveAttribute('inert')
    expect(inner).not.toHaveAttribute('inert')

    // 안쪽 마지막에서 Tab → 안쪽 첫(바깥 모달이 포커스를 빼앗지 않는다).
    act(() => screen.getByRole('button', { name: 'Inner last' }).focus())
    press('Tab')
    expect(screen.getByRole('button', { name: 'Inner first' })).toHaveFocus()

    press('Escape')
    expect(innerEscape).toHaveBeenCalledTimes(1)
    expect(outerEscape).not.toHaveBeenCalled()

    rerender(<Stack inner={false} />)
    expect(outer).not.toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Background', hidden: true })).toHaveAttribute(
      'inert'
    )
    press('Escape')
    expect(outerEscape).toHaveBeenCalledTimes(1)
  })
})
