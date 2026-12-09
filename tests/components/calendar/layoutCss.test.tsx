/**
 * 감사 ui-run-11 — 레이아웃 결함: 근거 사다리 라벨 겹침(54px 고정 칸), 폰에서 위계 칩 넘침,
 * 리듬 축 양 끝 라벨 잘림, 상단바가 바로 투명해져 본문이 비침, 레일이 열린 메뉴 서랍 위.
 */
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import type { DestinyDay } from '@/types/calendar'

const css = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')
/** `.sel { ... }` 첫 블록 본문. */
function block(src: string, sel: string): string {
  const i = src.indexOf(`${sel} {`)
  if (i < 0) throw new Error(`no ${sel}`)
  return src.slice(i, src.indexOf('}', i))
}
const prop = (b: string, name: string) =>
  b.match(new RegExp(`(?:^|\\n)\\s*${name}:\\s*([^;]+);`))?.[1]?.trim() ?? ''

describe('calendar layout CSS (ui-run-11)', () => {
  const shell = css('src/components/calendar/styles/shell.module.css')

  it('the depth rail sits below the topbar stacking context (menu drawer above it)', () => {
    const rail = Number(prop(block(shell, '.rail'), 'z-index'))
    const top = Number(prop(block(shell, '.topbar'), 'z-index'))
    expect(rail).toBeLessThan(top)
  })

  it('the topbar is opaque behind the birth line, fading only at its bottom edge', () => {
    const bg = block(shell, '.topbar')
    // 불투명(≥0.9) 색이 70% 이상까지 이어져야 한다.
    const stops = [...bg.matchAll(/rgba\([^)]*,\s*([\d.]+)\)\s*(\d+)%/g)].map((m) => ({
      a: Number(m[1]),
      at: Number(m[2]),
    }))
    expect(stops.some((s) => s.a >= 0.9 && s.at >= 70)).toBe(true)
  })

  it.each(['MonthTier', 'DayTier'])('%s ladder: label column fits its label; chips wrap', (t) => {
    const src = css(`src/components/calendar/tiers/${t}.module.css`)
    expect(prop(block(src, '.rung'), 'grid-template-columns')).not.toMatch(/^54px\b/)
    const chip = block(src, '.rungChip')
    expect(prop(chip, 'white-space')).not.toBe('nowrap')
    expect(prop(chip, 'max-width')).toBe('100%')
  })
})

describe('rhythm chart end labels stay inside the viewBox (ui-run-11)', () => {
  it('first label anchors start, last anchors end', () => {
    const base = JSON.parse(
      fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
    ) as DestinyDay
    const { container } = render(<DayTier day={base} onRise={() => {}} sex="남" />)
    const graph = container.querySelector('svg[role="img"][aria-label*="rhythm"]')
    expect(graph).not.toBeNull()
    const labels = Array.from(graph!.querySelectorAll('text'))
    expect(labels.length).toBeGreaterThan(1)
    expect(labels[0].getAttribute('text-anchor')).toBe('start')
    expect(labels[labels.length - 1].getAttribute('text-anchor')).toBe('end')
    for (const l of labels.slice(1, -1)) expect(l.getAttribute('text-anchor')).toBe('middle')
  })
})
