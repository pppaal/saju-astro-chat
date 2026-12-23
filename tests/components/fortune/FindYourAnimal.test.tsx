/**
 * "Find your animal" picker (site audit FX-09) — year → animal, the Ipchun line, and the
 * boundary copy naming both dates when the viewer's day and the Korean day differ.
 */
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import FindYourAnimal, { type FindAnimalCard } from '@/components/fortune/FindYourAnimal'
import { ANIMAL_SLUG_ORDER } from '@/lib/fortune/findAnimal'
import { buildIpchunTable } from '@/lib/fortune/ipchunTable'

const NAMES: Record<string, string> = {
  rat: 'Rat',
  ox: 'Ox',
  tiger: 'Tiger',
  rabbit: 'Rabbit',
  dragon: 'Dragon',
  snake: 'Snake',
  horse: 'Horse',
  sheep: 'Goat',
  monkey: 'Monkey',
  rooster: 'Rooster',
  dog: 'Dog',
  pig: 'Pig',
}
const animals: FindAnimalCard[] = ANIMAL_SLUG_ORDER.map((slug) => ({
  slug,
  name: NAMES[slug],
  todayLabel: 'Good',
}))
const table = buildIpchunTable(1985, 1995, 'America/New_York')

function setup() {
  render(
    <FindYourAnimal locale="en" table={table} minYear={1985} maxYear={1995} animals={animals} />
  )
  const pick = (id: string, value: string) =>
    fireEvent.change(document.getElementById(id) as HTMLSelectElement, { target: { value } })
  return { pick }
}

describe('FindYourAnimal', () => {
  it('leads to the reading of the animal found, or of both it can be', () => {
    const { pick } = setup()
    const links = () => screen.queryAllByRole('link').map((a) => a.getAttribute('href'))
    expect(screen.getByRole('status').textContent).toBe('')
    pick('fya-year', '1990')
    expect(links()).toEqual(['/fortune/horse', '/fortune/snake'])
    pick('fya-month', '6')
    expect(links()).toEqual(['/fortune/horse'])
    expect(screen.getByRole('status').textContent).toContain('Today: Good')
  })

  it('explains the Ipchun boundary in one plain line', () => {
    setup()
    expect(screen.getByText(/starts at Ipchun.*not on January 1/)).toBeTruthy()
  })

  it('year only: most likely that year, with the earlier animal for January/early February', () => {
    const { pick } = setup()
    pick('fya-year', '1990')
    const status = screen.getByRole('status')
    expect(status.textContent).toMatch(/Most likely a Horse/)
    expect(status.textContent).toMatch(/Born before Feb 3, 1990.*Snake/)
  })

  it('January birthday counts as the year before', () => {
    const { pick } = setup()
    pick('fya-year', '1990')
    pick('fya-month', '1')
    expect(screen.getByRole('status').textContent).toMatch(/You’re a Snake.*count as 1989/)
  })

  it('a day on the zone-split Ipchun line names both dates, not just the other one', () => {
    const { pick } = setup()
    pick('fya-year', '1990')
    pick('fya-month', '2')
    pick('fya-day', '4')
    const text = screen.getByRole('status').textContent ?? ''
    expect(text).toMatch(/Snake or Horse/)
    expect(text).toMatch(/Ipchun \(Feb 3–4, 1990, depending on time zone\)/)
    expect(text).not.toMatch(/Ipchun day \(Feb 3, 1990\)/)
  })

  it('after the line it is the new year’s animal', () => {
    const { pick } = setup()
    pick('fya-year', '1990')
    pick('fya-month', '2')
    pick('fya-day', '5')
    expect(screen.getByRole('status').textContent).toMatch(/You’re a Horse/)
  })

  it('uses "an" before Ox', () => {
    const { pick } = setup()
    pick('fya-year', '1985')
    pick('fya-month', '6')
    expect(screen.getByRole('status').textContent).toMatch(/You’re an Ox/)
    pick('fya-year', '1986')
    pick('fya-month', '')
    expect(screen.getByRole('status').textContent).toMatch(/Then you’re an Ox\./)
  })
})
