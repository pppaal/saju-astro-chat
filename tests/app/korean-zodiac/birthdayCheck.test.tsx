/** "Which animal are you?" on the hub, the way somebody uses it. All birthdays are made up. */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/korean-zodiac',
  useSearchParams: () => new URLSearchParams(),
}))

import { BirthdayCheck } from '@/components/zodiacYear/BirthdayCheck'
import { zodiacYearHubPage } from '@/lib/zodiacYear/page'
import { YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'

const { facts, lines } = zodiacYearHubPage(2027)
const check = (
  <BirthdayCheck
    borders={facts.borders}
    lines={
      Object.fromEntries(YEAR_ANIMALS.map((one) => [one, lines[one].en])) as Record<
        YearAnimal,
        string
      >
    }
    pageYear={2027}
    locale="en"
  />
)

const field = (name: string) => screen.getByLabelText(name)
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const answer = () => screen.getByRole('status')
const links = () =>
  within(answer())
    .queryAllByRole('link')
    .map((link) => link.getAttribute('href'))

describe('the birthday check', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('says nothing before somebody types', () => {
    render(check)
    expect(answer()).toBeEmptyDOMElement()
    expect(screen.queryByLabelText('Day')).toBeNull()
  })

  it('answers a year at once, and says that January and February can change it', () => {
    render(check)
    type('Birth year', '1992')
    expect(answer()).toHaveTextContent('Most likely a Monkey')
    expect(answer()).toHaveTextContent('because you may be a Goat.')
    expect(links()).toEqual(['/korean-zodiac/monkey', '/korean-zodiac/table/monkey#me'])
  })

  it('is sure once the month is neither January nor February', () => {
    render(check)
    type('Birth year', '1992')
    fireEvent.change(field('Month'), {
      target: { value: within(field('Month')).getByText<HTMLOptionElement>('Any other').value },
    })
    expect(answer()).toHaveTextContent('You’re a Monkey')
    expect(answer()).toHaveTextContent('Every calendar agrees.')
    expect(answer()).toHaveTextContent(lines.monkey.en)
    expect(answer()).not.toHaveTextContent('plain list')
  })

  it('finds the animal that a plain list gets wrong', () => {
    render(check)
    type('Birth year', '1992')
    type('Month', '01')
    expect(answer()).toHaveTextContent('Most likely')
    type('Day', '20')
    expect(answer()).toHaveTextContent('You’re a Goat')
    expect(answer()).toHaveTextContent('A plain list of years would tell you Monkey.')
    expect(links()).toEqual(['/korean-zodiac/goat', '/korean-zodiac/table/goat#me'])
  })

  it('shows all three calendars when they don’t agree', () => {
    render(check)
    type('Birth year', '1988')
    type('Month', '02')
    type('Day', '17')
    expect(answer()).toHaveTextContent('It depends on the calendar')
    expect(answer()).toHaveTextContent('SajuDragon, the year began on February 4')
    expect(answer()).toHaveTextContent('US and ChinaDragon, the year began on February 17')
    expect(answer()).toHaveTextContent('KoreaRabbit, the year began on February 18')
    expect(links()).toEqual(['/korean-zodiac/dragon', '/korean-zodiac/rabbit'])
  })

  it('leaves the hour open on the very day the saju year begins', () => {
    render(check)
    type('Birth year', '1992')
    type('Month', '02')
    type('Day', '04')
    expect(answer()).toHaveTextContent('Before that moment you’re a Goat, after it a Monkey.')
    expect(links()).toEqual(['/korean-zodiac/goat', '/korean-zodiac/monkey'])
  })

  it.each([
    ['02', '02', false],
    ['02', '03', true],
    ['02', '05', true],
    ['02', '06', false],
  ])('%s-%s: says that other clocks count abroad: %s', (month, day, says) => {
    render(check)
    type('Birth year', '1992')
    type('Month', month)
    type('Day', day)
    expect(within(answer()).queryByText(/^This is for births in the US\./) !== null).toBe(says)
  })

  it('offers only days that exist, and forgets the day when the month changes', () => {
    render(check)
    const days = () => within(field('Day')).getAllByRole('option').length - 1
    type('Birth year', '1992')
    type('Month', '01')
    expect(days()).toBe(31)
    type('Day', '31')
    type('Month', '02')
    expect(days()).toBe(29)
    expect(field('Day')).toHaveValue('')
    type('Birth year', '1993')
    expect(days()).toBe(28)
  })

  it('says kindly what is wrong with a year', () => {
    render(check)
    type('Birth year', '1890')
    expect(screen.getByRole('alert')).toHaveTextContent('Type a year from 1920 to 2028.')
    type('Birth year', '87')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(field('Birth year'))
    expect(screen.getByRole('alert')).toHaveTextContent('Type all four digits, like 1992.')
    type('Birth year', '1987')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(answer()).toHaveTextContent('Most likely a Rabbit')
  })

  it('hears what was filled in before our scripts arrived', () => {
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(check)
    container.querySelector('input')!.value = '1992'
    container.querySelector('select')!.value = '01'
    render(check, { container, hydrate: true })
    expect(field('Birth year')).toHaveValue('1992')
    expect(field('Month')).toHaveValue('01')
    expect(answer()).toHaveTextContent('Most likely a Monkey')
    type('Day', '20')
    expect(answer()).toHaveTextContent('You’re a Goat')
  })

  it('keeps the birthday on the phone: it is not sent, not kept and not in the address', () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    const before = window.location.href
    render(check)
    type('Birth year', '1992')
    type('Month', '01')
    type('Day', '20')
    expect(fetched).not.toHaveBeenCalled()
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.cookie).not.toMatch(/1992/)
    expect(window.location.href).toBe(before)
    fetched.mockRestore()
  })
})
