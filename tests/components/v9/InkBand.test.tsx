/**
 * InkBand — 먹 띠(S1b): section + aria-labelledby, 까치 한 줄(byline)과 COMPUTED 算 도장은 넘길 때만,
 * compact(요금제 히어로). CSS 는 화면 모듈 `.band` 와 같은 치수(반경 28 · 가장자리 12px).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'
import InkBand from '@/components/v9/InkBand'
import CornerLabel from '@/components/v9/CornerLabel'
import { PROVENANCE } from '@/components/v9/v9Copy'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/InkBand.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('InkBand', () => {
  it('기본 — section, 제목 id 로 이름, 까치 · 도장 없음(요금제 히어로)', () => {
    const { container } = render(
      <InkBand locale="en" labelledBy="h" compact>
        <CornerLabel theme="dark" left="Pricing" right="One-time · Nothing renews" />
        <h1 id="h">Pay for answers, not a subscription.</h1>
      </InkBand>
    )
    const band = screen.getByRole('region', { name: 'Pay for answers, not a subscription.' })
    expect(band).toHaveAttribute('data-v9-inkband')
    expect(band.className).toContain('compact')
    expect(container.querySelector('[data-kkachi]')).toBeNull()
    expect(screen.queryByRole('img', { name: PROVENANCE.seal.en })).toBeNull()
    expect(band).not.toHaveTextContent(PROVENANCE.computed.en)
  })

  it('byline + computed — 까치(장식) · COMPUTED · 算 도장(이름 있음)', () => {
    const { container } = render(
      <InkBand locale="en" byline="Kkachi brought this" computed as="div">
        <p>Body</p>
      </InkBand>
    )
    expect(screen.getByText('Kkachi brought this')).toBeInTheDocument()
    expect(container.querySelector('[data-kkachi]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(PROVENANCE.computed.en, { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: PROVENANCE.seal.en })).toHaveTextContent('算')
    expect(container.firstElementChild!.tagName).toBe('DIV')
  })

  it('ko — 도장 이름도 한국어', () => {
    render(
      <InkBand locale="ko" computed>
        <p>본문</p>
      </InkBand>
    )
    expect(screen.getByRole('img', { name: PROVENANCE.seal.ko })).toBeInTheDocument()
  })

  it('CSS — 먹 바탕 · 종이 글자 · 반경 28 · 가장자리 12px, 도장만 --seal', () => {
    expect(CSS).toMatch(/\.band\s*\{[^}]*background:\s*var\(--ink\)/)
    expect(CSS).toMatch(/\.band\s*\{[^}]*color:\s*var\(--on-dark\)/)
    expect(CSS).toMatch(/\.band\s*\{[^}]*border-radius:\s*28px/)
    expect(CSS).toMatch(/\.band\s*\{[^}]*margin-left:\s*12px/)
    const sealUses = CSS.match(/var\(--seal\)/g) ?? []
    expect(sealUses).toHaveLength(1)
    expect(CSS).toMatch(/\.seal\s*\{[^}]*background:\s*var\(--seal\)/)
  })
})
