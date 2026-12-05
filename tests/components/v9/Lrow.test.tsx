/**
 * Lrow — 줄 링크(S1b): 링크/버튼, 라벨 + 보조 + 메타, 끝 화살표(장식). 펼침 줄은 aria-expanded ·
 * aria-controls + 꺾쇠. size lg · bare 클래스.
 */
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import Lrow from '@/components/v9/Lrow'

describe('Lrow', () => {
  it('href — 링크, 라벨 + 보조, 화살표는 장식', () => {
    const { container } = render(
      <Lrow
        href="/"
        label="Try the free Saju Card"
        sub="Your pillars and big three, in 30 seconds."
        size="lg"
      />
    )
    const link = screen.getByRole('link', { name: /Try the free Saju Card/ })
    expect(link).toHaveAttribute('href', '/')
    expect(link).toHaveTextContent('Your pillars and big three, in 30 seconds.')
    expect(link.className).toContain('lg')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('onClick — 버튼, aria-expanded 없음', () => {
    const onClick = vi.fn()
    render(<Lrow onClick={onClick} label="Open the full day" bare />)
    const btn = screen.getByRole('button', { name: 'Open the full day' })
    expect(btn).toHaveAttribute('type', 'button')
    expect(btn).not.toHaveAttribute('aria-expanded')
    expect(btn.className).toContain('bare')
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('펼침 — aria-expanded · aria-controls · 메타, 펼치면 꺾쇠가 뒤집힌다', () => {
    const { container, rerender } = render(
      <Lrow
        onClick={() => {}}
        label="See other packs"
        meta="3 more"
        expanded={false}
        controls="m"
      />
    )
    const btn = screen.getByRole('button', { name: /See other packs/ })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(btn).toHaveAttribute('aria-controls', 'm')
    expect(btn).toHaveTextContent('3 more')
    const chev = () => container.querySelector('svg')!
    expect(chev().getAttribute('class')).not.toContain('open')
    rerender(
      <Lrow onClick={() => {}} label="See other packs" meta="3 more" expanded controls="m" />
    )
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    expect(chev().getAttribute('class')).toContain('open')
  })
})
