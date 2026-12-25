import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CoupleElements } from '@/app/compatibility/counselor/CoupleElements'
import { deriveCounts } from '@/app/compatibility/counselor/elementCounts'

const WOOD = { fiveElements: { wood: 5, fire: 0, earth: 1, metal: 1, water: 1 } }
const FIRE = { fiveElements: { wood: 1, fire: 3, earth: 1, metal: 2, water: 1 } }
const ZERO = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 }
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)

describe('counting the elements of a chart', () => {
  it('is all zeros for something that is no chart', () => {
    for (const nothing of [undefined, null, 42, {}, { pillars: {} }])
      expect(deriveCounts(nothing)).toEqual(ZERO)
  })

  it('takes the counted elements, by their English and by their Korean names', () => {
    expect(deriveCounts(WOOD)).toEqual(WOOD.fiveElements)
    expect(deriveCounts({ fiveElements: { 목: 1, 화: 2, 토: 1, 금: 1, 수: 1 } })).toEqual({
      wood: 1,
      fire: 2,
      earth: 1,
      metal: 1,
      water: 1,
    })
    expect(deriveCounts({ fiveElements: { wood: 2, junk: 9, fire: 'x' } })).toEqual({
      ...ZERO,
      wood: 2,
    })
  })

  it('counts the pillars when nothing is counted yet', () => {
    expect(
      deriveCounts({
        pillars: {
          year: { heavenlyStem: { element: 'wood' }, earthlyBranch: { element: 'water' } },
          day: { heavenlyStem: { element: '화' }, earthlyBranch: { element: '토' } },
        },
      })
    ).toEqual({ ...ZERO, wood: 1, fire: 1, earth: 1, water: 1 })
    expect(
      deriveCounts({
        yearPillar: { heavenlyStem: { element: '목' }, earthlyBranch: { element: '목' } },
        monthPillar: { heavenlyStem: { element: 'metal' } },
      })
    ).toEqual({ ...ZERO, wood: 2, metal: 1 })
  })
})

describe('the five elements of a couple', () => {
  it('gives both people a number for every element, in the order of the year', () => {
    render(<CoupleElements sajuA={WOOD} sajuB={FIRE} nameA="Mia" nameB="Theo" locale="en" />)
    expect(rows()).toEqual([
      'Wood creativityMia5Theo1',
      'Fire driveMia0Theo3',
      'Earth stabilityMia1Theo1',
      'Metal decisionMia1Theo2',
      'Water flexibilityMia1Theo1',
    ])
    expect(screen.getByText(/leans toward/)).toHaveTextContent(
      'Mia leans toward Wood, which is creativity. Theo leans toward Fire, which is drive.'
    )
  })

  it('draws both people on one scale and no bar for nothing', () => {
    const { container } = render(
      <CoupleElements sajuA={WOOD} sajuB={FIRE} nameA="Mia" nameB="Theo" locale="en" />
    )
    const bars = [...container.querySelectorAll<HTMLElement>('[data-who] [style]')]
    expect(bars.map((bar) => bar.style.width)).toEqual([
      '100%',
      '20%',
      '60%',
      '20%',
      '20%',
      '20%',
      '40%',
      '20%',
      '20%',
    ])
  })

  it('uses the right Korean particle after each name', () => {
    render(<CoupleElements sajuA={WOOD} sajuB={FIRE} nameA="준영" nameB="민지" locale="ko" />)
    expect(screen.getByText(/기운이 커요/)).toHaveTextContent(
      '준영은 목(창의력) 기운이 커요. 민지는 화(추진력) 기운이 커요.'
    )
  })

  it('shows one person alone, and says so when nobody has a chart', () => {
    const { rerender } = render(
      <CoupleElements sajuA={WOOD} sajuB={undefined} nameA="Mia" nameB="Theo" locale="en" />
    )
    expect(rows()[0]).toBe('Wood creativityMia5')
    rerender(<CoupleElements sajuA={null} sajuB={{}} nameA="Mia" nameB="Theo" locale="en" />)
    expect(screen.getByText('The elements aren’t counted yet.')).toBeInTheDocument()
  })
})
