/**
 * V9Sheet — 결제 경로 시트 껍데기(S1a). 포털 + V9Scope, aria-modal · aria-labelledby(제목 id, 원하면
 * 눈썹 + 제목), 닫기 'Close', 처음 포커스 = 제목, 공용 useFocusTrap(Tab 순환 · 바깥 inert · Esc),
 * blocking 이면 닫기 · Esc · 막 누르기 없음, 막 누르기로 닫기, 닫히면 연 버튼으로 포커스.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import V9Sheet, { V9_SHEET_EXIT_MS } from '@/components/v9/V9Sheet'

async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
  })
}

/** 열림 → DOM 붙음 → 가두기 효과 → rAF 포커스까지. */
async function settle() {
  await nextFrame()
  await nextFrame()
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  act(() => {
    ;(document.activeElement ?? document.body).dispatchEvent(event)
  })
  return event
}

function Harness({
  blocking = false,
  nameIncludesEyebrow = false,
  onClose: onCloseSpy,
}: {
  blocking?: boolean
  nameIncludesEyebrow?: boolean
  onClose?: () => void
}) {
  const [open, setOpen] = useState(false)
  const close = () => {
    onCloseSpy?.()
    setOpen(false)
  }
  const common = {
    open,
    locale: 'en' as const,
    title: 'Your question is ready to send.',
    eyebrow: 'To continue',
    eyebrowEnd: 'Balance 0',
    nameIncludesEyebrow,
    footer: (
      <button type="button" data-testid="pay">
        Pay
      </button>
    ),
  }
  return (
    <div>
      <div data-testid="page">
        <button type="button" onClick={() => setOpen(true)}>
          Open sheet
        </button>
        <input aria-label="Background field" />
      </div>
      {blocking ? (
        <V9Sheet {...common} blocking>
          <button type="button">Agree</button>
        </V9Sheet>
      ) : (
        <V9Sheet {...common} onClose={close}>
          <a href="/pricing">All packs and prices</a>
        </V9Sheet>
      )}
    </div>
  )
}

async function openSheet() {
  const opener = screen.getByRole('button', { name: 'Open sheet' })
  opener.focus()
  fireEvent.click(opener)
  await settle()
  return opener
}

afterEach(() => {
  vi.useRealTimers()
  document.body.style.position = ''
  document.body.style.top = ''
})

describe('V9Sheet', () => {
  it('닫혀 있으면 아무것도 그리지 않는다', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('document.body 로 포털하고 V9Scope(data-v9-scope, data-surface 없음) 안에 그린다', async () => {
    const { container } = render(<Harness />)
    await openSheet()
    const dialog = screen.getByRole('dialog')
    expect(container.contains(dialog)).toBe(false)
    const scope = dialog.closest('[data-v9-scope]')
    expect(scope).not.toBeNull()
    expect(scope?.parentElement).toBe(document.body)
    expect(document.querySelector('[data-surface]')).toBeNull()
  })

  it('aria-modal + aria-labelledby = 제목(h2) id — 이름이 제목이다', async () => {
    render(<Harness />)
    await openSheet()
    const dialog = screen.getByRole('dialog', { name: 'Your question is ready to send.' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Your question is ready to send.',
    })
    expect(dialog.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(heading.id).not.toBe('')
  })

  it('nameIncludesEyebrow — 이름이 눈썹 + 제목(로그인 시트: "Sign in required" 가 이름에 남는다)', async () => {
    render(<Harness nameIncludesEyebrow />)
    await openSheet()
    const dialog = screen.getByRole('dialog')
    const ids = (dialog.getAttribute('aria-labelledby') ?? '').split(' ')
    expect(ids).toHaveLength(2)
    expect(document.getElementById(ids[0])?.textContent).toBe('To continue')
    expect(document.getElementById(ids[1])?.tagName).toBe('H2')
    expect(dialog).toHaveAccessibleName('To continue Your question is ready to send.')
  })

  it('eyebrowIcon · ruled={false} — 눈썹 앞 장식 표지(이름 밖), 실선 없는 머리 줄(로그인 시트)', async () => {
    function MarkHarness() {
      const [open, setOpen] = useState(true)
      return (
        <V9Sheet
          open={open}
          onClose={() => setOpen(false)}
          locale="en"
          title="Sign in to send your question."
          eyebrow="Sign in required"
          eyebrowIcon={<svg data-testid="mark" />}
          ruled={false}
          nameIncludesEyebrow
        />
      )
    }
    render(<MarkHarness />)
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName('Sign in required Sign in to send your question.')
    const mark = screen.getByTestId('mark')
    expect(mark.closest('[aria-hidden="true"]')).not.toBeNull()
    const ids = (dialog.getAttribute('aria-labelledby') ?? '').split(' ')
    expect(document.getElementById(ids[0])?.contains(mark)).toBe(false)
  })

  it('처음 포커스는 제목(tabIndex −1) — 결제 버튼이 아니다', async () => {
    render(<Harness />)
    await openSheet()
    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading).toHaveAttribute('tabindex', '-1')
    expect(document.activeElement).toBe(heading)
    expect(document.activeElement).not.toBe(screen.getByTestId('pay'))
  })

  it('닫기 버튼 이름은 "Close"', async () => {
    render(<Harness />)
    await openSheet()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('Tab 이 시트 안에서만 돈다 — 마지막에서 Tab 이면 첫 컨트롤, 첫에서 Shift+Tab 이면 마지막', async () => {
    render(<Harness />)
    await openSheet()
    const close = screen.getByRole('button', { name: 'Close' })
    const pay = screen.getByTestId('pay')
    // 제목(시트 안, 탭 순서 밖)에서 Tab → 첫 컨트롤.
    let event = press('Tab')
    expect(event.defaultPrevented).toBe(false) // 제목은 시트 안 — 브라우저 기본 이동에 맡긴다
    pay.focus()
    event = press('Tab')
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(close)
    event = press('Tab', { shiftKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(pay)
  })

  it('열린 동안 바깥 페이지는 inert, 닫히면 풀린다', async () => {
    render(<Harness />)
    await openSheet()
    const page = screen.getByTestId('page')
    expect(page.closest('[inert]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await settle()
    expect(page.closest('[inert]')).toBeNull()
  })

  it('Esc 로 닫고, 닫히면 연 버튼으로 포커스가 돌아간다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const opener = await openSheet()
    const event = press('Escape')
    expect(event.defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(opener)
    // 닫히는 전환 뒤 DOM 에서 빠진다.
    await act(async () => {
      await new Promise((r) => setTimeout(r, V9_SHEET_EXIT_MS + 20))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('막(scrim)을 누르면 닫힌다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await openSheet()
    const scrim = document.querySelector('[data-v9-sheet-scrim]') as HTMLElement
    expect(scrim).not.toBeNull()
    expect(scrim).toHaveAttribute('aria-hidden', 'true')
    expect(scrim.closest('[inert]')).toBeNull() // 막은 inert 가 아니라 누를 수 있다
    fireEvent.click(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('닫기(×) 버튼으로 닫는다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await openSheet()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  describe('blocking', () => {
    it('닫기 버튼이 없고, Esc 와 막 누르기로 닫히지 않는다', async () => {
      render(<Harness blocking />)
      await openSheet()
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveAttribute('data-blocking')
      expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

      const event = press('Escape')
      expect(event.defaultPrevented).toBe(false)
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      fireEvent.click(document.querySelector('[data-v9-sheet-scrim]') as HTMLElement)
      await settle()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('막는 시트도 포커스를 가둔다', async () => {
      render(<Harness blocking />)
      await openSheet()
      const agree = screen.getByRole('button', { name: 'Agree' })
      const pay = screen.getByTestId('pay')
      pay.focus()
      press('Tab')
      expect(document.activeElement).toBe(agree)
      expect(screen.getByTestId('page').closest('[inert]')).not.toBeNull()
    })
  })

  it('열린 동안 뒤 페이지 스크롤을 잠그고(body 고정), 닫히면 되돌린다', async () => {
    render(<Harness />)
    await openSheet()
    expect(document.body.style.position).toBe('fixed')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await settle()
    expect(document.body.style.position).toBe('')
  })

  it('데스크톱 카드 너비는 420–480 으로 자른다', async () => {
    function Wide() {
      return (
        <V9Sheet open locale="en" title="Wide" width={900} onClose={() => {}}>
          body
        </V9Sheet>
      )
    }
    render(<Wide />)
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(dialog.style.getPropertyValue('--sheet-w')).toBe('480px')
  })

  it('ko — 닫기 버튼 이름이 "닫기"', async () => {
    render(
      <V9Sheet open locale="ko" title="제목" onClose={() => {}}>
        본문
      </V9Sheet>
    )
    await settle()
    expect(screen.getByRole('button', { name: '닫기' })).toBeInTheDocument()
  })
})
