/**
 * CornerLabel — 모서리 줄(S1b): 왼쪽 · 오른쪽 칸, 오른쪽은 비면 그리지 않는다, heading 이면 왼쪽이
 * h2/h3(줄 글꼴 그대로), dark · ko 클래스. CSS 는 화면 모듈 `.lr` 의 줄바꿈판(오른쪽 칸 말줄임 대신
 * 다음 줄 오른쪽, 캘린더 QA R-VC-2).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'
import CornerLabel from '@/components/v9/CornerLabel'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/CornerLabel.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('CornerLabel', () => {
  it('왼쪽 · 오른쪽 칸', () => {
    const { container } = render(<CornerLabel left="01 / Your chart" right="computed" />)
    const row = container.querySelector('[data-v9-corner]')!
    expect(row.children).toHaveLength(2)
    expect(row.children[0]).toHaveTextContent('01 / Your chart')
    expect(row.children[1]).toHaveTextContent('computed')
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('오른쪽이 비면 칸을 그리지 않는다', () => {
    const { container } = render(<CornerLabel left="Pricing" right="" />)
    expect(container.querySelector('[data-v9-corner]')!.children).toHaveLength(1)
  })

  it('heading — 왼쪽이 제목(id 포함)', () => {
    render(<CornerLabel left="Try asking" right="From your chart" heading={2} headingId="try" />)
    const h = screen.getByRole('heading', { level: 2, name: 'Try asking' })
    expect(h).toHaveAttribute('id', 'try')
    expect(h.className).toContain('heading')
  })

  it('dark · ko 클래스', () => {
    const { container } = render(<CornerLabel left="가격" theme="dark" locale="ko" />)
    const row = container.querySelector('[data-v9-corner]')!
    expect(row.className).toContain('dark')
    expect(row.className).toContain('ko')
  })

  it('CSS — mono 10 · 아래 실선 · 줄바꿈(오른쪽 칸은 margin-left:auto), dark 는 --line-dark', () => {
    expect(CSS).toMatch(/\.lr\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(CSS).toMatch(/\.lr\s*\{[^}]*font-family:\s*var\(--mono\)/)
    expect(CSS).toMatch(/\.lr\s*\{[^}]*border-bottom:\s*1px solid var\(--line\)/)
    expect(CSS).toMatch(/\.right\s*\{[^}]*margin-left:\s*auto/)
    expect(CSS).toMatch(/\.dark\s*\{[^}]*border-bottom-color:\s*var\(--line-dark\)/)
    expect(CSS).toMatch(/\.dark\s*\{[^}]*color:\s*var\(--on-dark-3\)/)
  })
})
