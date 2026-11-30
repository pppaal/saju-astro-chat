/**
 * Chip — mono 선 칩(S1b, 시안 Counselor9 · Tarot9): 버튼/링크, pressed 면 토글(aria-pressed + 먹 채움),
 * nowrap. CSS 36px · 1px 먹 테 · mono 12.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { fireEvent, render, screen } from '@testing-library/react'
import Chip from '@/components/v9/Chip'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/Chip.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('Chip', () => {
  it('버튼 — 누르면 onClick, 토글이 아니면 aria-pressed 없음', () => {
    const onClick = vi.fn()
    render(<Chip onClick={onClick}>How do I use both speeds?</Chip>)
    const chip = screen.getByRole('button', { name: 'How do I use both speeds?' })
    expect(chip).toHaveAttribute('type', 'button')
    expect(chip).not.toHaveAttribute('aria-pressed')
    fireEvent.click(chip)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('토글 — aria-pressed + 켜진 클래스', () => {
    const { rerender } = render(
      <Chip pressed={false} onClick={() => {}}>
        Calendar
      </Chip>
    )
    const chip = screen.getByRole('button', { name: 'Calendar' })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    expect(chip.className).not.toContain('on')
    rerender(
      <Chip pressed onClick={() => {}}>
        Calendar
      </Chip>
    )
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(chip.className).toContain('on')
  })

  it('href — 링크, nowrap', () => {
    render(
      <Chip href="/tarot?q=x" nowrap>
        Will it work out?
      </Chip>
    )
    const link = screen.getByRole('link', { name: 'Will it work out?' })
    expect(link).toHaveAttribute('href', '/tarot?q=x')
    expect(link.className).toContain('nowrap')
  })

  it('CSS — 36px · 1px 먹 테 · mono 12, 켜지면 먹 채움', () => {
    expect(CSS).toMatch(/\.chip\s*\{[^}]*min-height:\s*36px/)
    expect(CSS).toMatch(/\.chip\s*\{[^}]*box-shadow:\s*inset 0 0 0 1px var\(--ink\)/)
    expect(CSS).toMatch(/\.chip\s*\{[^}]*font-family:\s*var\(--mono\)/)
    expect(CSS).toMatch(/\.chip\s*\{[^}]*font-size:\s*12px/)
    expect(CSS).toMatch(/\.on\s*\{[^}]*background:\s*var\(--ink\)/)
  })
})
