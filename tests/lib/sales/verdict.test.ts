// Did a change bring more or fewer? Made-up counts against the table of the plan: what counts as a difference, and when
// nobody can tell.
import { describe, expect, it } from 'vitest'
import { chanceOfSplit, dueForVerdict, judge } from '@/lib/sales/verdict'
import {
  PLACES,
  REST_DAYS,
  type CardChange,
  type Place,
  type SalesState,
  type Side,
} from '@/lib/sales/types'

const NOW = new Date('2027-03-15T06:10:00Z')
const DAY = 86_400_000
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()
const change = (over: Partial<CardChange> = {}): CardChange => ({
  id: 'c1',
  at: ago(7),
  place: 'calendar',
  from: 'calendar_today',
  to: 'calendar_ask',
  why: '',
  ...over,
})
type Kept = Pick<SalesState, 'changes' | 'fixed' | 'pauses'>
const kept = (one: CardChange, over: Partial<Kept> = {}): Kept => ({
  changes: [one],
  fixed: [],
  pauses: [],
  ...over,
})
const nowhere = new Set<Place>()

describe('which changes are due', () => {
  it('once the rest of the place is over, and not a day earlier', () => {
    const values = {
      calendar: ['calendar_today', 'calendar_ask'],
      couple: ['couple_today', 'couple_ask'],
      daily: ['daily_today', 'daily_ask'],
      post_goal: ['goal_own', 'goal_calendar'],
      post_example: ['ex_calendar', 'ex_couple'],
      year_top: ['year_none', 'year_price'],
    } as const
    for (const place of PLACES) {
      const [from, to] = values[place]
      const due = (days: number) =>
        dueForVerdict(kept(change({ place, from, to, at: ago(days) })), NOW, nowhere).length
      expect(due(REST_DAYS[place] - 1), place).toBe(0)
      expect(due(REST_DAYS[place]), place).toBe(1)
    }
  })

  it('compares as many days before as after, and never more when the run was late', () => {
    const [due] = dueForVerdict(kept(change({ at: ago(10) })), NOW, nowhere)
    expect(due.before).toEqual({
      of: { kind: 'card', id: 'calendar_today' },
      spans: [{ from: ago(17), to: ago(10) }],
    })
    expect(due.after).toEqual({
      of: { kind: 'card', id: 'calendar_ask' },
      spans: [{ from: ago(10), to: ago(3) }],
    })
    expect(due.overlap).toBe(false)
  })

  it('leaves out the hours in which no button worked', () => {
    const now = new Date('2027-01-10T06:10:00Z')
    const [due] = dueForVerdict(kept(change({ at: '2027-01-03T06:10:00Z' })), now, nowhere)
    expect(due.before.spans).toEqual([
      { from: '2026-12-27T06:10:00.000Z', to: '2027-01-01T02:02:00.000Z' },
      { from: '2027-01-01T10:04:00.000Z', to: '2027-01-03T06:10:00.000Z' },
    ])
  })

  it('what is judged or taken back is done, and a protected place waits', () => {
    const judged = {
      verdict: {
        at: ago(1),
        is: 'more',
        because: 'numbers',
        before: { seen: 1, pressed: 1 },
        after: { seen: 1, pressed: 1 },
      },
    } as const
    expect(dueForVerdict(kept(change(judged)), NOW, nowhere)).toEqual([])
    expect(dueForVerdict(kept(change({ undoneAt: ago(2) })), NOW, nowhere)).toEqual([])
    expect(dueForVerdict(kept(change()), NOW, new Set(['calendar']))).toEqual([])
  })

  it('posts are counted by their links, the 2027 page by its free result', () => {
    const of = (over: Partial<CardChange>) =>
      dueForVerdict(kept(change({ at: ago(30), ...over })), NOW, nowhere)[0].after.of
    expect(of({ place: 'year_top', from: 'year_none', to: 'year_price' })).toEqual({ kind: 'year' })
    expect(of({ place: 'post_goal', from: 'goal_own', to: 'goal_calendar' })).toEqual({
      kind: 'labels',
      labels: ['toon_tarot', 'toon_animals', 'toon_sky'],
    })
    expect(of({ place: 'post_example', from: 'ex_calendar', to: 'ex_card' })).toMatchObject({
      labels: ['product_year', 'product_calendar', 'product_couple', 'product_card'],
    })
  })
})

describe('something else changed in those days', () => {
  const overlap = (over: Partial<Kept>, one: Partial<CardChange> = {}) =>
    dueForVerdict(kept(change(one), over), NOW, nowhere)[0].overlap
  const fixed = (days: number, undone?: number) => ({
    fixed: [
      {
        id: 'f',
        at: ago(days),
        what: 'threads_places' as const,
        ...(undone === undefined ? {} : { undoneAt: ago(undone) }),
      },
    ],
  })

  it('a fixed change before, after, or taken back in those days', () => {
    expect(overlap(fixed(13))).toBe(true)
    expect(overlap(fixed(3))).toBe(true)
    expect(overlap(fixed(15))).toBe(false)
    expect(overlap(fixed(20, 5))).toBe(true)
  })

  it('a time in which it was stopped', () => {
    expect(overlap({ pauses: [{ from: ago(20), to: ago(13) }] })).toBe(true)
    expect(overlap({ pauses: [{ from: ago(20), to: ago(15) }] })).toBe(false)
  })

  it('the day on which the posts leave the 2027 page by themselves', () => {
    const now = new Date('2027-02-15T06:10:00Z')
    const due = (place: Place, from: CardChange['from'], to: CardChange['to']) =>
      dueForVerdict(kept(change({ place, from, to, at: '2027-02-01T06:10:00Z' })), now, nowhere)[0]
        ?.overlap
    expect(due('post_example', 'ex_year', 'ex_card')).toBe(true)
    expect(due('post_example', 'ex_couple', 'ex_card')).toBe(false)
    expect(due('year_top', 'year_price', 'year_none')).toBe(false)
  })
})

describe('the verdict about presses', () => {
  const say = (b: [number, number], a: [number, number], overlap = false) => {
    const side = ([pressed, seen]: [number, number]): Side => ({ seen, pressed })
    const v = judge({ change: change(), overlap }, side(b), side(a), NOW)
    return v && `${v.is} ${v.because}`
  }

  it.each([
    [[3, 100], [12, 100], 'more numbers'],
    [[12, 100], [3, 100], 'fewer numbers'],
    [[5, 150], [10, 150], 'cannot_tell numbers'],
    [[0, 30], [0, 30], 'cannot_tell numbers'],
    [[0, 30], [6, 30], 'more numbers'],
    [[0, 30], [5, 30], 'cannot_tell numbers'],
    [[30, 30], [30, 29], 'too_few numbers'],
    [[29, 29], [0, 500], 'too_few numbers'],
    // More presses than readers can happen and breaks nothing.
    [[40, 30], [0, 40], 'fewer numbers'],
  ] as [[number, number], [number, number], string][])('%j before, %j after: %s', (b, a, said) =>
    expect(say(b, a)).toBe(said)
  )

  it('a clear difference says nothing when something else changed, too', () => {
    expect(say([3, 100], [12, 100], true)).toBe('cannot_tell overlap')
    expect(say([3, 20], [12, 100], true)).toBe('too_few numbers')
  })

  it('the exact test agrees with values worked out by hand', () => {
    // All 3 of 3 against 0 of 3: 2 of the 20 ways.
    expect(chanceOfSplit(3, 3, 0, 3)).toBeCloseTo(0.1, 10)
    expect(chanceOfSplit(4, 4, 0, 4)).toBeCloseTo(2 / 70, 10)
    expect(chanceOfSplit(5, 10, 5, 10)).toBeCloseTo(1, 10)
    expect(chanceOfSplit(0, 5_000, 0, 5_000)).toBe(1)
    expect(chanceOfSplit(100, 5_000, 200, 5_000)).toBeLessThan(1e-6)
  })
})

describe('the verdict about posts', () => {
  const say = (before: number, after: number, over: Partial<CardChange> = {}, overlap = false) => {
    const post = change({ place: 'post_goal', from: 'goal_own', to: 'goal_calendar', ...over })
    const v = judge(
      { change: post, overlap },
      { seen: before, pressed: 'none' },
      { seen: after, pressed: 'none' },
      NOW
    )
    return v && `${v.is} ${v.because}`
  }

  it.each([
    [15, 30, 'more numbers'],
    [30, 15, 'fewer numbers'],
    [10, 20, 'too_few numbers'],
    [20, 39, 'cannot_tell numbers'],
    [0, 45, 'more numbers'],
  ])('%i came before, %i after: %s', (before, after, said) => expect(say(before, after)).toBe(said))

  it('something else changed', () => expect(say(15, 30, {}, true)).toBe('cannot_tell overlap'))

  it('without an example card on one side there is nothing to compare', () => {
    const example = { place: 'post_example', from: 'ex_none', to: 'ex_year' } as const
    expect(say(0, 90, example)).toBe('cannot_tell nothing_before')
    expect(say(90, 0, { ...example, from: 'ex_year', to: 'ex_none' })).toBe(
      'cannot_tell nothing_before'
    )
  })
})

describe('numbers that are missing', () => {
  const ok: Side = { seen: 100, pressed: 10 }
  it('a count that could not be read waits for tomorrow', () => {
    for (const side of [
      { seen: 'unread', pressed: 1 },
      { seen: 100, pressed: 'unread' },
    ] as Side[]) {
      expect(judge({ change: change(), overlap: false }, side, ok, NOW)).toBeNull()
      expect(judge({ change: change(), overlap: true }, ok, side, NOW)).toBeNull()
    }
  })
  it('an event younger than the change leaves nothing to compare', () =>
    expect(
      judge({ change: change(), overlap: false }, { seen: 'new', pressed: 'new' }, ok, NOW)
    ).toMatchObject({ is: 'cannot_tell', because: 'nothing_before', at: NOW.toISOString() }))
})
