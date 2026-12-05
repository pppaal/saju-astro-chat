/**
 * V9Button — 먹 · 선 · 작은 선 알약 · 글자 버튼(S1a). 링크/버튼, 처리 중(aria-busy, 포커스 유지,
 * 누름 무시), 막힘 + 이유(aria-disabled + aria-describedby → polite 이유 줄, 조용히 막힌 버튼 금지),
 * 이유 없는 막힘 = native disabled.
 */
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import V9Button from '@/components/v9/V9Button'

describe('V9Button', () => {
  it('기본은 먹 알약 <button type="button">', () => {
    render(<V9Button>Save &amp; start</V9Button>)
    const btn = screen.getByRole('button', { name: 'Save & start' })
    expect(btn).toHaveAttribute('type', 'button')
    expect(btn).toHaveAttribute('data-v9-button', 'dark')
    expect(btn.className).toContain('dark')
    expect(btn.className).toContain('block')
  })

  it.each(['line', 'sm', 'link'] as const)('variant=%s', (variant) => {
    render(<V9Button variant={variant}>Go</V9Button>)
    const btn = screen.getByRole('button', { name: 'Go' })
    expect(btn).toHaveAttribute('data-v9-button', variant)
    expect(btn.className).toContain(variant)
    // 줄 너비 전체는 dark · line 만 기본.
    expect(btn.className.includes('block')).toBe(variant === 'line')
  })

  it('href 면 링크로 그린다', () => {
    render(
      <V9Button href="/pricing" variant="link">
        All packs and prices
      </V9Button>
    )
    const link = screen.getByRole('link', { name: 'All packs and prices' })
    expect(link).toHaveAttribute('href', '/pricing')
  })

  it('arrow — 장식 화살표(aria-hidden)를 끝에 단다', () => {
    const { container } = render(<V9Button arrow>Pay $1.99</V9Button>)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: 'Pay $1.99' })).toBeInTheDocument()
  })

  it('누르면 onClick', () => {
    const onClick = vi.fn()
    render(<V9Button onClick={onClick}>Go</V9Button>)
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  describe('loading', () => {
    it('aria-busy + 스피너 + loadingLabel, 포커스는 남고 누름은 무시', () => {
      const onClick = vi.fn()
      const { container } = render(
        <V9Button loading loadingLabel="Opening checkout…" onClick={onClick}>
          Pay $1.99
        </V9Button>
      )
      const btn = screen.getByRole('button', { name: 'Opening checkout…' })
      expect(btn).toHaveAttribute('aria-busy', 'true')
      expect(btn).toHaveAttribute('aria-disabled', 'true')
      expect(btn).not.toBeDisabled() // native disabled 는 포커스를 떨어뜨린다
      expect(container.querySelector('[data-v9-spinner]')).not.toBeNull()
      btn.focus()
      expect(document.activeElement).toBe(btn)
      fireEvent.click(btn)
      expect(onClick).not.toHaveBeenCalled()
    })

    it('loadingLabel 이 없으면 원래 글자를 둔다', () => {
      render(<V9Button loading>Pay</V9Button>)
      expect(screen.getByRole('button', { name: 'Pay' })).toHaveAttribute('aria-busy', 'true')
    })
  })

  describe('disabled', () => {
    it('이유 없이 막히면 native disabled', () => {
      const onClick = vi.fn()
      render(
        <V9Button disabled onClick={onClick}>
          Pay
        </V9Button>
      )
      const btn = screen.getByRole('button', { name: 'Pay' })
      expect(btn).toBeDisabled()
      expect(btn).not.toHaveAttribute('aria-describedby')
    })

    it('이유가 있으면 aria-disabled + aria-describedby → polite 이유 줄(조용히 막힌 버튼 금지)', () => {
      const onClick = vi.fn()
      const onDisabledClick = vi.fn()
      render(
        <V9Button
          disabled
          hint="Tick the box above to continue"
          hintPlacement="above"
          onClick={onClick}
          onDisabledClick={onDisabledClick}
        >
          Pay $1.99
        </V9Button>
      )
      const btn = screen.getByRole('button', { name: 'Pay $1.99' })
      expect(btn).not.toBeDisabled()
      expect(btn).toHaveAttribute('aria-disabled', 'true')
      expect(btn).toHaveAccessibleDescription('Tick the box above to continue')
      const hint = document.getElementById(btn.getAttribute('aria-describedby') as string)
      expect(hint).toHaveAttribute('role', 'status')
      expect(hint).toHaveAttribute('aria-live', 'polite')
      // above — 이유 줄이 버튼 앞에 온다(시트 바닥의 결제 버튼 위).
      expect(hint?.compareDocumentPosition(btn)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

      fireEvent.click(btn)
      expect(onClick).not.toHaveBeenCalled()
      expect(onDisabledClick).toHaveBeenCalledTimes(1)
    })

    it('이유 줄은 막힘이 풀려도 자리를 지키고(빈 라이브 영역), 버튼은 다시 눌린다', () => {
      const onClick = vi.fn()
      const { rerender } = render(
        <V9Button disabled hint="Tick the box above to continue" onClick={onClick}>
          Continue with Google
        </V9Button>
      )
      const hint = document.querySelector('[data-v9-button-hint]') as HTMLElement
      expect(hint).toHaveTextContent('Tick the box above to continue')
      rerender(
        <V9Button disabled={false} hint="Tick the box above to continue" onClick={onClick}>
          Continue with Google
        </V9Button>
      )
      expect(document.querySelector('[data-v9-button-hint]')).toBe(hint)
      expect(hint).toBeEmptyDOMElement()
      const btn = screen.getByRole('button', { name: 'Continue with Google' })
      expect(btn).not.toHaveAttribute('aria-disabled')
      expect(btn).not.toHaveAttribute('aria-describedby')
      fireEvent.click(btn)
      expect(onClick).toHaveBeenCalledTimes(1)
    })

    it('submit 버튼이 막혀 있으면 폼을 보내지 않는다', () => {
      const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
      render(
        <form onSubmit={onSubmit}>
          <V9Button type="submit" disabled hint="Still needed: birth date">
            Save
          </V9Button>
        </form>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(onSubmit).not.toHaveBeenCalled()
    })
  })
})
