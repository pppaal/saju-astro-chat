/**
 * 'What do you need a day for?' — the closed line under the month, and the answer under it.
 *
 *  - closed until it is tapped, after the month, never on the example month, on a month that is over, or on an
 *    old saved month without the list;
 *  - the date still to come that fits best first, the others in the order of the calendar; the same reason a second time
 *    says what is different about that date, or the date is left out;
 *  - a date opens the window of that day, which says first what it was picked for; the pick can be sent;
 *  - no pick: it says so, and names the first pick of the next month or offers that month;
 *  - its words claim neither the best day nor the whole list: the yearly report may name other days.
 */
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { PURPOSE_DATES, purposeAnswer } from '@/components/calendar/fortune/calendarView'
import { DATES } from '@/lib/calendar-engine/plain/dayPurpose'
import type { DayPurpose, PlainMonth, PurposeDay } from '@/lib/calendar-engine/plain/plainTypes'
import { monthName, say, ui } from '@/lib/calendar-engine/plain/plainWords'
import { makeModel, makeMonth } from './fixture'

vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}))

const TODAY = '2026-12-11'
const day = (d: number, why = `Reason ${d}.`, more: Partial<PurposeDay> = {}): PurposeDay => ({
  d,
  why,
  ...more,
})
const date = (days: PurposeDay[], not: PurposeDay[] = []): DayPurpose => ({
  id: 'date',
  kind: 'date',
  label: 'A first date',
  days,
  not,
})
const talk = (days: PurposeDay[]): DayPurpose => ({
  id: 'talk',
  kind: 'talk',
  label: 'A hard talk',
  days,
  not: [],
})
const month = (ym: string, purposes?: DayPurpose[]): PlainMonth => ({
  ...makeMonth(ym, { acts: true }),
  ...(purposes ? { purposes } : {}),
})
/** In the order of how well they fit: 26 (a Saturday, good) best, then 9 (over), 14 (a Monday), 18, 30. */
const FOUND = date(
  [
    day(26, 'Same.', { again: 'Also a Rat day', more: 'The sky agrees.' }),
    day(9),
    day(14, 'Same.', { again: 'Also a Rat day' }),
    day(18, 'Other.', { more: 'Kept back.' }),
    day(30),
  ],
  [day(4), day(21, 'Bad.')]
)

beforeEach(() => {
  window.history.replaceState(null, '')
  ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
    status: 'unauthenticated',
    data: null,
    update: vi.fn(),
  })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
})

const row = () => screen.queryByTestId('purpose')
const pick = (name: string) => fireEvent.click(within(row()!).getByRole('button', { name }))
const answers = () =>
  [...row()!.querySelectorAll<HTMLElement>('[data-purpose-day]')].map((b) => [
    b.dataset.purposeDay,
    b.querySelector('b')!.textContent,
    b.querySelector('[data-engine-text]')!.textContent,
  ])
const flush = (ms = 30) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })

describe('purposeAnswer', () => {
  it('keeps as many dates as the server counted on', () => {
    expect(PURPOSE_DATES).toBe(DATES)
  })

  it('drops the days that are over and keeps the one that fits best first', () => {
    const a = purposeAnswer(month('2026-12', [FOUND]), undefined, 'date', TODAY, 'en')!
    expect(a.days.map((x) => [x.day.d, x.word, x.why])).toEqual([
      [26, 'purposeBest', 'Same.'],
      [14, 'purposeAlso', 'Also a Rat day, this time on a weekday, but without a sun.'],
      [18, 'purposeAlso', 'Other.'],
    ])
    // One reason a row: the list stays short. The window of the day gets the whole of it.
    expect(a.days.map((x) => x.full)).toEqual([
      'Same. The sky agrees.',
      'Same.',
      'Other. Kept back.',
    ])
    expect(a.not).toMatchObject({ day: { d: 21 }, word: 'purposeNot', why: 'Bad.' })
    expect(a.next).toBeNull()
  })

  it('says what is different about a second date with the same reason, or leaves it out', () => {
    const rat = (d: number, more: Partial<PurposeDay> = {}) =>
      day(d, 'Same.', { again: 'Also a Rat day', ...more })
    // 15 and 22: Tuesdays, good · 16 and 23: Wednesdays · 26: a Saturday, good.
    const m = (hours: Record<number, string>, ...days: PurposeDay[]) => {
      const base = month('2026-12', [date(days)])
      const at = base.days.map((x) => ({ ...x, hours: hours[x.d] ?? null }))
      return purposeAnswer({ ...base, days: at }, undefined, 'date', TODAY, 'en')!.days.map((x) => [
        x.day.d,
        x.why,
      ])
    }
    const both = { 15: '9:00 am – 3:00 pm', 22: '3:00 pm – 11:00 pm' }
    expect(m(both, rat(15), rat(22))[1]).toEqual([22, 'Also a Rat day. Best hours: 3–11 pm.'])
    expect(m({}, rat(15), rat(26))[1]).toEqual([26, 'Also a Rat day, this time on a weekend.'])
    expect(m({}, rat(16), rat(23, { more: 'The sky agrees.' }))[1]).toEqual([
      23,
      'Also a Rat day. The sky agrees.',
    ])
    // The other system is only told when nothing else tells the two apart.
    expect(m({}, rat(15), rat(26, { more: 'The sky agrees.' }))[1]).toEqual([
      26,
      'Also a Rat day, this time on a weekend.',
    ])
    // Nothing is different: it is no news.
    expect(m({}, rat(15), rat(22))).toEqual([[15, 'Same.']])
    expect(m({ 15: both[15], 22: both[15] }, rat(15), rat(22))).toHaveLength(1)
    // But a day the calendar itself calls by the thing is never missing from the list.
    expect(m({}, rat(15), rat(22, { own: true }))[1]).toEqual([22, 'Also a Rat day.'])
    const ko = purposeAnswer(
      month('2026-12', [
        date([
          day(26, '쥐의 날이에요.'),
          day(14, '쥐의 날이에요.', { again: '이날도 쥐의 날이에요' }),
        ]),
      ]),
      undefined,
      'date',
      TODAY,
      'ko'
    )!
    expect(ko.days[1].why).toBe('이날도 쥐의 날이에요. 이번에는 평일이에요. 좋은 날 표시는 없어요.')
  })

  it('counts today as still to come', () => {
    const a = purposeAnswer(month('2026-12', [date([day(11)])]), undefined, 'date', TODAY, 'en')!
    expect(a.days.map((x) => x.day.iso)).toEqual([TODAY])
  })

  it('looks into the next month only when nothing is left', () => {
    const next = month('2027-01', [date([day(20), day(6), day(9), day(2)])])
    const none = purposeAnswer(month('2026-12', [date([day(3)])]), next, 'date', TODAY, 'en')!
    expect(none.days).toEqual([])
    // The very date that month will put first, not the first by the calendar.
    expect(none.next).toMatchObject({ day: { iso: '2027-01-20' }, word: 'purposeBest' })
    expect(purposeAnswer(month('2026-12', [FOUND]), next, 'date', TODAY, 'en')!.next).toBeNull()
  })

  it('an old saved month has no answer', () => {
    expect(purposeAnswer(month('2026-12'), undefined, 'date', TODAY, 'en')).toBeNull()
  })
})

describe('the row under the month', () => {
  const show = (months: PlainMonth[], over = {}) =>
    render(<FortuneCalendar model={makeModel({ todayIso: TODAY, months, ...over })} />)

  it('every thing has its small picture, without a sign: a thing is not a day', () => {
    const sport: DayPurpose = {
      id: 'sport',
      kind: 'sport',
      label: 'Exercise',
      hint: 'golf · gym · hiking',
      days: [],
      not: [],
    }
    const school: DayPurpose = { ...talk([]), id: 'school', kind: 'work', label: 'A big day' }
    const { kind: _, ...stored } = talk([])
    show([month('2026-12', [FOUND, sport, school, stored as DayPurpose])])
    const tile = (id: string) => row()!.querySelector<HTMLElement>(`[data-purpose="${id}"]`)!
    // The dots stay with the word before them, so no row begins with one.
    expect(tile('sport').textContent).toBe('Exercisegolf\u00a0· gym\u00a0· hiking')
    expect(tile('sport').querySelector('img')!.getAttribute('src')).toMatch(/sport-small\.webp$/)
    expect(tile('school').querySelector('img')!.getAttribute('src')).toMatch(
      /work-under19-small\.webp$/
    )
    expect(row()!.querySelector('[data-sign]')).toBeNull()
    // A list stored before the pictures: the words alone.
    expect(tile('talk').querySelector('img')).toBeNull()
    expect(tile('talk').textContent).toBe('A hard talk')
  })

  it('no date and an unknown birth time: it says what would help', () => {
    const empty = 'Add your birth time and we can look for this one.'
    show([month('2026-12', [{ ...talk([]), empty }])])
    pick('A hard talk')
    expect(row()!.textContent).toContain(empty)
  })

  it('is closed, stands under the month, and shows nothing but its question', () => {
    show([month('2026-12', [FOUND, talk([])])])
    const fold = row()!.querySelector('details')!
    expect(fold.open).toBe(false)
    expect(fold.querySelector('summary')!.textContent).toBe('What do you need a day for?')
    expect(answers()).toEqual([])
    const grid = document.querySelector('[data-iso="2026-12-31"]')!
    expect(grid.compareDocumentPosition(row()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('answers in the same place: dates, reasons, and one day to stay away from', () => {
    show([month('2026-12', [FOUND, talk([])])])
    pick('A first date')
    expect(answers()).toEqual([
      ['2026-12-26', 'Sat, Dec 26, Good day, Good pick', 'Same.'],
      [
        '2026-12-14',
        'Mon, Dec 14Also works',
        'Also a Rat day, this time on a weekday, but without a sun.',
      ],
      ['2026-12-18', 'Fri, Dec 18, Take it easy, Also works', 'Other.'],
      ['2026-12-21', 'Mon, Dec 21Better not', 'Bad.'],
    ])
    // The mark is a drawing: only a screen reader gets its name.
    expect(row()!.querySelector('[data-purpose-day="2026-12-26"] b > span')!.className).toBe(
      styles.vh
    )
    const chip = within(row()!).getByRole('button', { name: 'A first date' })
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    // The same thing again closes the answer.
    pick('A first date')
    expect(answers()).toEqual([])
    expect(chip.getAttribute('aria-pressed')).toBe('false')
  })

  it('moves the page until the answer can be read, once for every thing that is picked', () => {
    const moved = vi.fn()
    Element.prototype.scrollIntoView = moved
    const calm = (matches: boolean) =>
      (window.matchMedia as ReturnType<typeof vi.fn>).mockImplementation((q: string) => ({
        matches: matches && q.includes('reduced-motion'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    try {
      show([month('2026-12', [FOUND, talk([day(20)])])])
      expect(moved).not.toHaveBeenCalled()
      pick('A first date')
      expect(moved.mock.contexts[0]).toHaveClass(styles.found)
      expect(moved).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'smooth' })
      calm(true)
      pick('A hard talk')
      expect(moved).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'auto' })
      // Closing the answer moves nothing.
      pick('A hard talk')
      expect(moved).toHaveBeenCalledTimes(2)
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
  })

  it('opens the window of the date, and gives the focus back', async () => {
    show([month('2026-12', [FOUND])])
    pick('A first date')
    const button = row()!.querySelector<HTMLElement>('[data-purpose-day="2026-12-18"]')!
    button.focus()
    fireEvent.click(button)
    await flush()
    const win = document.querySelector<HTMLElement>('[role="dialog"]')!
    // First what the day was picked for, with the whole reason the list has for it.
    const first = within(win).getByTestId('day-pick')
    expect(first.textContent).toBe('A first date: Also works Other. Kept back.')
    const why = win.querySelector(`.${styles.why}`)!
    expect(first.compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The next day was not picked for anything; back on the day, the line is there again.
    fireEvent.click(within(win).getByRole('button', { name: 'Next day' }))
    expect(within(win).queryByTestId('day-pick')).toBeNull()
    fireEvent.click(within(win).getByRole('button', { name: 'Previous day' }))
    expect(within(win).getByTestId('day-pick')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement).toBe(button)
    // The same day from the grid was opened for nothing in particular.
    await flush(300)
    fireEvent.click(document.querySelector('[data-iso="2026-12-18"]')!)
    await flush()
    expect(screen.queryByTestId('day-pick')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    await flush()
  })

  it('leaves the day and the month behind the window as they were, so the list keeps its place', async () => {
    show([month('2026-12', [FOUND])])
    const chosen = () => document.querySelector(`.${styles.isSel}`)?.getAttribute('data-iso')
    fireEvent.click(document.querySelector('[data-iso="2026-12-18"]')!)
    await flush()
    fireEvent.keyDown(document, { key: 'Escape' })
    await flush(300)
    const card = screen.getByTestId('day-card').textContent
    const [before, title] = [chosen(), document.querySelector('#fc-mtitle')!.textContent]
    pick('A first date')
    fireEvent.click(row()!.querySelector('[data-purpose-day="2026-12-18"]')!)
    await flush()
    const win = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(within(win).getByTestId('day-pick')).toBeTruthy()
    // Even when the day stands under the month already: what it was picked for is said in the window only.
    expect(screen.getByTestId('day-card').textContent).toBe(card)
    // Walking on inside the window does not move the page either.
    fireEvent.click(within(win).getByRole('button', { name: 'Next day' }))
    await flush()
    fireEvent.keyDown(document, { key: 'Escape' })
    await flush(300)
    expect(chosen()).toBe(before)
    expect(document.querySelector('#fc-mtitle')!.textContent).toBe(title)
    expect(screen.getByTestId('day-card').textContent).toBe(card)
    expect(document.activeElement).toBe(row()!.querySelector('[data-purpose-day="2026-12-18"]'))
  })

  it('sends the pick, and never a day to stay away from', async () => {
    const share = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ data: { url: 'https://x.test/r/1' } }) }))
    )
    show([month('2026-12', [FOUND])])
    pick('A first date')
    const open = async (iso: string) => {
      fireEvent.click(row()!.querySelector(`[data-purpose-day="${iso}"]`)!)
      await flush()
      return document.querySelector<HTMLElement>('[role="dialog"] [data-share="day"]')!
    }
    const button = await open('2026-12-26')
    expect(button.textContent).toBe('Share this pick')
    fireEvent.click(button)
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(JSON.stringify(share.mock.calls)).toContain(
      'Saturday, December 26 is my pick for a first date. When is yours?'
    )
    // What goes to our own server says nothing about what somebody needs the day for.
    expect(JSON.stringify((fetch as ReturnType<typeof vi.fn>).mock.calls)).not.toMatch(/first date/)
    fireEvent.keyDown(document, { key: 'Escape' })
    await flush(300)
    expect((await open('2026-12-21')).textContent).toBe('Share this day')
    fireEvent.keyDown(document, { key: 'Escape' })
    await flush()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'share')
  })

  it('says when nothing fits, and names a date of the next month when it is here', () => {
    show([
      month('2026-12', [date([day(3)], [day(21, 'Bad.')])]),
      month('2027-01', [date([day(6, 'January reason.')])]),
    ])
    pick('A first date')
    expect(row()!.textContent).toMatch(
      /No pick left for this in December\.Mon, Dec 21Better not.+In January, try this one\./
    )
    // In the order of the calendar: first this month's day to stay away from, then January.
    expect(answers()).toEqual([
      ['2026-12-21', 'Mon, Dec 21Better not', 'Bad.'],
      ['2027-01-06', 'Wed, Jan 6', 'January reason.'],
    ])
    expect(within(row()!).queryByRole('button', { name: /^Look in/ })).toBeNull()
  })

  it('offers the next month when it is not here yet, and keeps what was picked', async () => {
    const january = month('2027-01', [date([day(6, 'January reason.')])])
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ data: { month: january } }) }))
    )
    show([month('2026-12', [date([])])], { maxYm: '2027-12' })
    pick('A first date')
    // Nothing found is a sentence, not an empty list.
    expect(row()!.querySelector('ul')).toBeNull()
    expect(row()!.textContent).toContain('No pick left for this in December.')
    fireEvent.click(within(row()!).getByRole('button', { name: 'Look in January' }))
    await waitFor(() => expect(answers()).toHaveLength(1))
    expect(answers()[0]).toEqual(['2027-01-06', 'Wed, Jan 6Good pick', 'January reason.'])
    expect(document.activeElement?.textContent).toBe('A first date')
    vi.unstubAllGlobals()
  })

  it('claims neither the best day nor the whole list', () => {
    const at = '2027-02-02'
    for (const L of ['en', 'ko'] as const) {
      const words = [
        ...(['purposeTitle', 'purposeBest', 'purposeAlso', 'purposeNot'] as const).map((k) =>
          ui(k, L)
        ),
        ...[true, false].map((x) => say.purposeNone(monthName(2, L), x, L)),
        ...[true, false].map((x) =>
          say.purposeShare(at, L === 'ko' ? '면접' : 'A job interview', x, L)
        ),
        say.purposeNext(monthName(3, L), L),
      ]
      // 'No day fits' and 'the best day' speak of days the list does not know (the yearly report may).
      expect(words.join('\n')).not.toMatch(
        /\bbest\b|\bonly\b|\bno day\b|가장|제일|맞는 날이 (더 )?없/i
      )
      expect(words.filter((w) => w.length > 90)).toEqual([])
    }
  })

  it('is not there on the example month, on an old saved month, or on a month that is over', () => {
    const { unmount } = show([month('2026-12', [FOUND])], { sample: true })
    expect(row()).toBeNull()
    unmount()
    const old = show([month('2026-12')])
    expect(row()).toBeNull()
    old.unmount()
    show([month('2026-11', [FOUND]), month('2026-12', [FOUND])])
    expect(row()).not.toBeNull()
    const fold = () => row()!.querySelector('details')!
    // As a tap on the line does it: the browser opens it, then says so.
    const tap = (open: boolean) => {
      fold().open = open
      fireEvent(fold(), new Event('toggle'))
    }
    tap(true)
    pick('A first date')
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(row()).toBeNull()
    // Back again: open as it was, with the thing that was picked.
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(fold().open).toBe(true)
    expect(answers()).toHaveLength(4)
    tap(false)
    expect(fold().open).toBe(false)
  })
})
