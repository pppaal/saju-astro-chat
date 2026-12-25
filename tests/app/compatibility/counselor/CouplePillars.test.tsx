import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CouplePillars } from '@/app/compatibility/counselor/CouplePillars'

const pillar = (stem: string, branch: string, sibsin?: string) => ({
  heavenlyStem: { name: stem, sibsin },
  earthlyBranch: { name: branch },
})
const YEAR = pillar('甲', '子')
const MONTH = pillar('丙', '寅', '식신')
const DAY = pillar('庚', '午')
const HOUR = pillar('壬', '酉')
const heads = () => screen.queryAllByRole('heading').map((head) => head.textContent)

describe('the eight characters of one person', () => {
  it('names every pillar with its part of life, every character by sound, animal, element and nature', () => {
    const { container } = render(
      <CouplePillars
        saju={{ yearPillar: YEAR, monthPillar: MONTH, dayPillar: DAY, timePillar: HOUR }}
        locale="en"
      />
    )
    expect(heads().sort()).toEqual(
      ['Day the person', 'Hour later years', 'Month work', 'Year early years'].sort()
    )
    expect(container.textContent).toContain('甲子')
    expect(container.textContent).toContain('Gap, Wood. Straightforward')
    expect(container.textContent).toContain('Ja, Rat, Water.')
    expect(container.textContent).toContain('Role: ')
    expect(container.textContent).not.toMatch(/[가-힣]/)
  })

  it('reads the other two shapes of the saju answer', () => {
    for (const saju of [
      { pillars: { year: YEAR, month: MONTH, day: DAY, time: HOUR } },
      { yearPillar: YEAR, monthPillar: MONTH, dayPillar: DAY, hourPillar: HOUR },
    ]) {
      const { unmount } = render(<CouplePillars saju={saju} locale="ko" />)
      expect(heads()).toHaveLength(4)
      unmount()
    }
  })

  it('shows three pillars without a birth time, not an empty fourth one', () => {
    render(
      <CouplePillars
        saju={{ yearPillar: YEAR, monthPillar: MONTH, dayPillar: DAY, timePillar: null }}
        locale="en"
      />
    )
    expect(heads()).toHaveLength(3)
    expect(heads().join()).not.toContain('Hour')
  })

  it('names a role once when both characters play the same one', () => {
    const cell = (name: string) => ({ name, sibsin: '식신' })
    const twice = { heavenlyStem: cell('丙'), earthlyBranch: cell('巳') }
    render(
      <CouplePillars saju={{ yearPillar: YEAR, monthPillar: twice, dayPillar: DAY }} locale="en" />
    )
    expect(screen.getByText(/^Role: /).textContent).toMatch(/^Role: [^,]+$/)
  })

  it('says so when the chart is not there', () => {
    const { rerender } = render(<CouplePillars saju={undefined} locale="en" />)
    expect(screen.getByText('The saju chart isn’t ready yet.')).toBeInTheDocument()
    rerender(<CouplePillars saju={{ yearPillar: YEAR, monthPillar: MONTH }} locale="en" />)
    expect(screen.getByText('The saju chart isn’t ready yet.')).toBeInTheDocument()
  })
})
