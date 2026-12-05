/**
 * Panel — 판(S1b): --surface · 1px --line · 반경 16, pad all/top/none, 요소 고르기(section · article ·
 * fieldset)와 aria-labelledby.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'
import Panel from '@/components/v9/Panel'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/Panel.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('Panel', () => {
  it('기본 div · pad all', () => {
    render(<Panel testId="p">Body</Panel>)
    const p = screen.getByTestId('p')
    expect(p.tagName).toBe('DIV')
    expect(p).toHaveAttribute('data-v9-panel')
    expect(p.className).toContain('all')
  })

  it('section + aria-labelledby — 이름 있는 영역', () => {
    render(
      <Panel as="section" labelledBy="h" pad="top">
        <h2 id="h">Your chart</h2>
      </Panel>
    )
    const region = screen.getByRole('region', { name: 'Your chart' })
    expect(region.className).toContain('top')
  })

  it.each(['article', 'fieldset'] as const)('as=%s', (as) => {
    render(
      <Panel as={as} pad="none" testId="p">
        x
      </Panel>
    )
    const p = screen.getByTestId('p')
    expect(p.tagName).toBe(as.toUpperCase())
    expect(p.className).toContain('none')
  })

  it('CSS — --surface · 1px --line · 반경 16 · 안쪽 18', () => {
    expect(CSS).toMatch(/\.panel\s*\{[^}]*background:\s*var\(--surface\)/)
    expect(CSS).toMatch(/\.panel\s*\{[^}]*border:\s*1px solid var\(--line\)/)
    expect(CSS).toMatch(/\.panel\s*\{[^}]*border-radius:\s*16px/)
    expect(CSS).toMatch(/\.all\s*\{[^}]*padding:\s*18px/)
    expect(CSS).toMatch(/\.top\s*\{[^}]*padding:\s*18px 18px 0/)
  })
})
