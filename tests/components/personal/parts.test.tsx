// The parts for a person's own results: a month on a sheet, one pen line, the drawing of a type.
import { render, screen, within } from '@testing-library/react'
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Curve } from '@/components/personal/Curve'
import { MonthSheet } from '@/components/personal/MonthSheet'
import { artOfEmoji, artOfStem } from '@/components/personal/typeArt'
import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'
import { axe } from '../../a11y/axe-helper'

const KINDS: DayKind[] = ['ordinary', 'good', 'mixed', 'best', 'easy', 'good', 'ordinary', 'easy']

describe('MonthSheet', () => {
  it('is a table with weekday heads, the first day under its weekday and only three marks', async () => {
    const { container } = render(
      <MonthSheet locale="en" title="December 2026" kinds={KINDS} firstDow={2} />
    )
    const table = screen.getByRole('table', { name: 'December 2026' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(7)
    const [, first] = within(table).getAllByRole('row')
    expect(
      within(first)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['', '', '1', '2', '3', '4', '5'])
    // Uneven and ordinary days have no mark, as in the calendar.
    const named = within(table)
      .getAllByRole('img')
      .map((mark) => mark.getAttribute('aria-label'))
    expect(named).toEqual(['Good day', 'Best day', 'Take it easy', 'Good day', 'Take it easy'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('has Korean words too', () => {
    render(<MonthSheet locale="ko" title="2026년 12월" kinds={KINDS} firstDow={2} />)
    expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent('일')
  })
})

describe('Curve', () => {
  it('says in one sentence what it shows, and names only the places that matter', async () => {
    const { container } = render(
      <Curve
        values={[10, 40, 90, 30, 60]}
        alt="A line from birth to old age."
        axis={['Birth', 'Age 90']}
        high={{ at: 0.5, label: 'Highest around 45' }}
        now={{ at: 0.25, label: 'Now' }}
      />
    )
    const picture = screen.getByRole('img', { name: 'A line from birth to old age.' })
    expect(picture).toHaveTextContent('NowHighest around 45BirthAge 90')
    expect(container.querySelector('path[d^="M0.00 90.0L25.00 60.0L50.00 10.0"]')).not.toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it.each([
    [0.05, 'start'],
    [0.5, 'middle'],
    [0.97, 'end'],
  ])('keeps the words of a point at %s on the sheet', (at, side) => {
    render(<Curve values={[10, 40, 90]} alt="x" high={{ at, label: 'High' }} />)
    expect(screen.getByText('High').parentElement).toHaveAttribute('data-anchor', side)
  })

  it('keeps its looks in a saved picture, which takes no CSS along for the paths', () => {
    const { container } = render(<Curve values={[10, 40, 90]} alt="x" />)
    const [ground, line] = container.querySelectorAll('path')
    expect(ground).toHaveAttribute('fill-opacity', '0.08')
    expect(line).toHaveAttribute('fill', 'none')
    expect(line).toHaveAttribute('stroke', 'currentColor')
  })

  it('draws nothing without a line to draw', () => {
    const { container } = render(<Curve values={[50]} alt="x" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('the drawing of a type', () => {
  it('every day stem has its own, and it is there', () => {
    const drawings = [...'甲乙丙丁戊己庚辛壬癸'].map(artOfStem)
    expect(new Set(drawings).size).toBe(10)
    for (const name of drawings) expect(existsSync(`public/ink/v1/${name}.svg`), name).toBe(true)
  })

  it('links that were shared before hold an emoji for the same image', () => {
    expect(artOfEmoji('\u{2600}\u{FE0F}')).toBe('sun')
    expect(artOfEmoji('\u{1F333}')).toBe(artOfStem('甲'))
    expect(artOfEmoji('\u{1F52E}')).toBeUndefined()
  })
})
