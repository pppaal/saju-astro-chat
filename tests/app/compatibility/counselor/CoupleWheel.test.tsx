import { render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import { CoupleWheel } from '@/app/compatibility/counselor/CoupleWheel'

const MIA = {
  ascendant: { longitude: 100 },
  planets: [
    { name: 'Sun', longitude: 45 },
    { name: 'Moon', longitude: 120 },
    { name: 'Venus', longitude: 200 },
  ],
}
const THEO = {
  ascendant: { longitude: 250 },
  planets: [
    { name: 'Sun', longitude: 300 },
    { name: 'Mars', longitude: 85 },
    { name: 'True Node', longitude: 10 },
  ],
}
const show = (props: Partial<ComponentProps<typeof CoupleWheel>> = {}) =>
  render(<CoupleWheel astroA={MIA} astroB={THEO} nameA="Mia" nameB="Theo" locale="en" {...props} />)
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      [...row.children].map((cell) => (cell.textContent ?? '').replace(/^\S\S? (?=\S)/, ''))
    )

describe('two birth charts on one wheel', () => {
  it('says in a table below the drawing which sign each planet stands in', () => {
    show()
    expect(
      screen.getByRole('img', { name: 'The birth charts of Mia and Theo on one wheel' })
    ).toBeInTheDocument()
    expect(rows().map((row) => row.slice(1))).toEqual([
      ['Taurus 15°', 'Aquarius 0°'],
      ['Leo 0°', ''],
      ['Libra 20°', ''],
      ['', 'Gemini 25°'],
      ['', 'Aries 10°'],
    ])
    expect(screen.getByRole('rowheader', { name: 'North Node' })).toBeInTheDocument()
  })

  it('tells the two people apart in the legend, the wheel and the table', () => {
    const { container } = show()
    expect(screen.getByText('Mia, inside')).toHaveAttribute('data-who', 'a')
    expect(screen.getByText('Theo, outside')).toHaveAttribute('data-who', 'b')
    expect(container.querySelectorAll('svg g[data-who="a"] text')).toHaveLength(3)
    expect(container.querySelectorAll('svg g[data-who="b"] text')).toHaveLength(3)
    expect(screen.getByRole('columnheader', { name: 'Theo' })).toHaveAttribute('data-who', 'b')
  })

  it('draws a line only where two planets really touch, a different one for friction', () => {
    const lines = (container: HTMLElement) =>
      [...container.querySelectorAll('svg > line')].map((line) => line.getAttribute('class'))
    const { container, rerender } = show({
      aspects: [
        { aKey: 'Sun', bKey: 'Mars', tone: 'harmony' },
        { aKey: 'Venus', bKey: 'Sun', tone: 'tension' },
        { aKey: 'Moon', bKey: 'Sun', tone: 'neutral' },
        { aKey: 'Pluto', bKey: 'Sun', tone: 'harmony' },
      ],
    })
    const [soft, hard, ...more] = lines(container)
    expect(more).toEqual([])
    expect(soft).not.toBe(hard)
    rerender(<CoupleWheel astroA={MIA} astroB={THEO} nameA="Mia" nameB="Theo" locale="en" />)
    expect(lines(container)).toEqual([])
  })

  it('marks a rising sign only when the birth time and the town are known', () => {
    const marks = (container: HTMLElement) =>
      [...container.querySelectorAll('svg > circle[data-who]')].map((mark) =>
        mark.getAttribute('data-who')
      )
    const all = show()
    expect(marks(all.container)).toEqual(['a', 'b'])
    all.unmount()
    const noTime = show({ timeUnknownA: true })
    expect(marks(noTime.container)).toEqual(['b'])
    noTime.unmount()
    const nothing = show({ cityUnknownA: true, timeUnknownB: true })
    expect(marks(nothing.container)).toEqual([])
    expect(nothing.container.textContent).not.toContain('rising')
  })

  it('names both possible signs when a planet changed its sign on a day without a birth time', () => {
    const onTheEdge = { planets: [{ name: 'Sun', longitude: 30.1, speed: 0.97 }] }
    const { unmount } = show({ astroA: onTheEdge, timeUnknownA: true })
    expect(rows()[0][1]).toBe('Aries or Taurus')
    unmount()
    show({ astroA: onTheEdge })
    expect(rows()[0][1]).toBe('Taurus 0°')
  })

  it('shows one chart alone, and says so when there is none', () => {
    const { container, unmount } = show({ astroB: undefined })
    expect(container.querySelector('svg')).not.toBeNull()
    unmount()
    const none = show({
      astroA: { planets: [{ name: 'Sun', longitude: Number.NaN }] },
      astroB: undefined,
    })
    expect(none.container.querySelector('svg')).toBeNull()
    expect(screen.getByText('The birth charts aren’t ready yet.')).toBeInTheDocument()
  })

  it('has no English left in Korean', () => {
    const { container } = show({ nameA: '준영', nameB: '민지', locale: 'ko' })
    expect(container.textContent).not.toMatch(/[A-Za-z]/)
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      '준영과 민지의 출생 차트를 겹친 그림'
    )
  })
})
