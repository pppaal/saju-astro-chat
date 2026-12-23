/** Birth date, time, gender and city on paper: what the form around them gets to hear, and when. */
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BirthFields, EMPTY_BIRTH, type BirthDraft } from '@/components/birth/paper/BirthFields'
import type { SiteLocale } from '@/components/site/links'
import { axe } from '../../../a11y/axe-helper'

const searchCities = vi.hoisted(() => vi.fn())
vi.mock('@/lib/cities', () => ({ searchCities }))

const SPRINGFIELDS = [
  ['Illinois', 39.8, -89.64],
  ['Missouri', 37.21, -93.29],
].map(([region, lat, lon]) => ({
  name: 'Springfield',
  country: 'US',
  region,
  lat,
  lon,
  displayEn: `Springfield, ${region}, United States`,
}))

let draft: BirthDraft
function Form({ locale, start }: { locale: SiteLocale; start: Partial<BirthDraft> }) {
  const [value, setValue] = useState({ ...EMPTY_BIRTH, ...start })
  useEffect(() => {
    draft = value
  }, [value])
  return (
    <BirthFields
      locale={locale}
      value={value}
      onChange={(patch) => setValue((before) => ({ ...before, ...patch }))}
      own
      required
    />
  )
}
const show = (start: Partial<BirthDraft> = {}, locale: SiteLocale = 'en') =>
  render(<Form locale={locale} start={start} />)
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const city = () => screen.getByRole('combobox', { name: 'City of birth' })
const typeCity = (value: string) => {
  fireEvent.focus(city())
  fireEvent.change(city(), { target: { value } })
}

// A busy machine needs longer than a second to draw the list.
configure({ asyncUtilTimeout: 5000 })

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
  searchCities.mockReset().mockResolvedValue(SPRINGFIELDS)
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the date', () => {
  it('is month, day, year in English, and counts once all three are there', () => {
    const { container } = show()
    expect([...container.querySelectorAll('label')].slice(0, 3).map((l) => l.textContent)).toEqual([
      'Birth month',
      'Day',
      'Year',
    ])
    choose('Birth month', '4')
    choose('Day', '8')
    expect(draft.birthDate).toBe('')
    expect(screen.getByLabelText('Birth month')).toHaveValue('4')
    choose('Year', '1992')
    expect(draft.birthDate).toBe('1992-04-08')
  })

  it('is year, month, day in Korean', () => {
    const { container } = show({}, 'ko')
    expect([...container.querySelectorAll('label')].slice(0, 3).map((l) => l.textContent)).toEqual([
      '태어난 해',
      '월',
      '일',
    ])
  })

  it('has no February 30: the last day of the month takes its place', () => {
    show({ birthDate: '1999-03-31' })
    choose('Birth month', '2')
    expect(draft.birthDate).toBe('1999-02-28')
    expect(within(screen.getByLabelText('Day')).queryByRole('option', { name: '29' })).toBeNull()
    choose('Year', '2000')
    expect(within(screen.getByLabelText('Day')).getByRole('option', { name: '29' })).toBeTruthy()
  })

  it.each(['someday', '1992-4-8', '19920408'])('starts empty for a stored date like %s', (date) => {
    show({ birthDate: date })
    expect(screen.getByLabelText('Year')).toHaveValue('')
  })
})

describe('the time', () => {
  it('is wiped and switched off for somebody who does not know it', () => {
    show({ birthTime: '09:30' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(draft).toMatchObject({ birthTime: '', timeUnknown: true })
    expect(screen.getByLabelText('Birth time')).toBeDisabled()
    expect(screen.getByLabelText('Birth time')).not.toBeRequired()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(draft.timeUnknown).toBe(false)
    expect(screen.getByLabelText('Birth time')).toBeRequired()
  })
})

describe('the gender', () => {
  it('is asked for, never guessed', () => {
    show()
    expect(screen.getByLabelText('Gender')).toHaveValue('')
    expect(screen.getByLabelText('Gender')).toBeRequired()
    choose('Gender', 'female')
    expect(draft.gender).toBe('female')
  })
})

describe('the city', () => {
  it('can stay empty', () => {
    show()
    expect(city()).not.toBeRequired()
  })

  it('takes the place on the map only from the list, and says which one it took', async () => {
    show()
    typeCity('Springf')
    expect(draft).toMatchObject({ city: 'Springf', latitude: null, timeZone: null })
    fireEvent.click(await screen.findByRole('option', { name: /Missouri/ }))

    expect(draft).toMatchObject({ latitude: 37.21, longitude: -93.29, timeZone: 'America/Chicago' })
    expect(draft.city).toContain('Springfield')
    expect(city()).toHaveAccessibleDescription(
      'Springfield, Missouri, United States · Central Time'
    )
    expect(screen.queryByRole('listbox')).toBeNull()

    typeCity('Springfield x')
    expect(draft).toMatchObject({ latitude: null, longitude: null, timeZone: null })
  })

  it('works with the arrow keys and Enter', async () => {
    show()
    typeCity('Springf')
    const list = await screen.findByRole('listbox')
    expect(city()).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(city(), { key: 'ArrowUp' })
    const [, last] = within(list).getAllByRole('option')
    expect(city()).toHaveAttribute('aria-activedescendant', last.id)
    fireEvent.keyDown(city(), { key: 'ArrowDown' })
    fireEvent.keyDown(city(), { key: 'Enter' })
    expect(draft.latitude).toBe(39.8)
  })

  it('leaves the window open when Escape puts the list away', async () => {
    const heard = vi.fn()
    document.addEventListener('keydown', heard)
    show()
    typeCity('Springf')
    await screen.findByRole('listbox')
    fireEvent.keyDown(city(), { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(heard).not.toHaveBeenCalled()

    fireEvent.keyDown(city(), { key: 'Escape' })
    expect(heard).toHaveBeenCalledOnce()
    document.removeEventListener('keydown', heard)
  })

  it('says so when there is no such city', async () => {
    searchCities.mockResolvedValue([])
    show()
    typeCity('Qwertz')
    expect(await screen.findByRole('alert')).toHaveTextContent('We don’t have that city')
  })

  it('says so when the list did not come, and tries again with the next letter', async () => {
    show()
    searchCities.mockRejectedValue(new Error('offline'))
    typeCity('Springf')
    expect(await screen.findByRole('alert')).toHaveTextContent('didn’t load')
    searchCities.mockResolvedValue(SPRINGFIELDS)
    typeCity('Springfi')
    await screen.findByRole('listbox')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not show the answer to letters that are not there any more', async () => {
    let late: (cities: unknown[]) => void = () => {}
    show()
    searchCities.mockReturnValue(new Promise((done) => (late = done)))
    typeCity('Aust')
    await waitFor(() => expect(searchCities).toHaveBeenCalledWith('Aust', { limit: 20 }))
    typeCity('')
    await act(async () => late(SPRINGFIELDS))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('never looks for a stored city by itself', async () => {
    show({ city: 'Austin, United States', latitude: 30.27, longitude: -97.74 })
    fireEvent.focus(city())
    await act(async () => new Promise((done) => setTimeout(done, 150)))
    expect(searchCities.mock.calls).toEqual([['a', { limit: 1 }]])
  })

  it('has its Korean name on a Korean page', async () => {
    // Loaded on demand. A busy machine needs seconds for the big table, so it comes before the clock runs.
    await import('@/lib/cities/formatter')
    show({ city: 'Seoul, South Korea', latitude: 37.57, longitude: 126.98 }, 'ko')
    await waitFor(() => expect(draft.city).toBe('서울'))
    expect(draft.latitude).toBe(37.57)
  })
})

it('has no accessibility faults, with the list open too', async () => {
  const { container } = show({ birthDate: '1992-04-08' })
  typeCity('Springf')
  await screen.findByRole('listbox')
  expect((await axe(container)).violations).toEqual([])
})
