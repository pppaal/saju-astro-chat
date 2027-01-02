// What the sales AI may pick: one change a day, two in seven days, seven days of rest for a place, never a card that was
// taken back, and no 2027 card while the report is closed. Days are US Eastern calendar days.
import { describe, expect, it } from 'vitest'
import { allowedCards } from '@/lib/sales/allowed'
import { CARDS_AT, FIRST_CARDS, type CardChange, type SalesState } from '@/lib/sales/types'

const NOW = new Date('2027-01-11T06:10:00Z') // Monday, 01:10 in New York
const state = (changes: CardChange[] = [], cards = {}): SalesState => ({
  v: 1,
  cards: { ...FIRST_CARDS, ...cards },
  changes,
  plan: null,
  lastRun: null,
})
let n = 0
const change = (over: Partial<CardChange>): CardChange => ({
  id: `made-up-${++n}`,
  at: '2026-12-01T06:10:00Z',
  place: 'calendar',
  from: 'calendar_today',
  to: 'calendar_ask',
  why: '',
  ...over,
})
const ids = (s: SalesState, now = NOW, yearOnSale = true) =>
  allowedCards(s, now, yearOnSale).map((a) => a.card)

describe('allowedCards', () => {
  it('offers every other card of every place, numbered from 1', () => {
    const list = allowedCards(state(), NOW, true)
    expect(list.map((a) => a.n)).toEqual(list.map((_, i) => i + 1))
    expect(list.map((a) => a.card)).toEqual([
      'calendar_year',
      'calendar_ask',
      'couple_ask',
      'couple_start',
      'couple_year',
      'daily_ask',
      'daily_three',
      'daily_year',
    ])
    for (const a of list) expect(CARDS_AT[a.place] as readonly string[]).toContain(a.card)
  })

  it('leaves out the card that stands there and offers the first one again', () => {
    const s = state([change({})], { calendar: 'calendar_ask' })
    expect(ids(s)).toContain('calendar_today')
    expect(ids(s)).not.toContain('calendar_ask')
  })

  it('leaves the 2027 cards out while the report is not on sale', () => {
    expect(ids(state(), NOW, false).filter((id) => id.endsWith('_year'))).toEqual([])
    expect(ids(state(), NOW, false)).toHaveLength(5)
  })

  it('a place rests seven days after a change: from Monday to Monday, a few seconds do not matter', () => {
    const made = (at: string) =>
      ids(state([change({ at })], { calendar: 'calendar_ask' })).filter((id) =>
        id.startsWith('calendar')
      )
    expect(made('2027-01-04T06:10:40Z')).toEqual(['calendar_today', 'calendar_year'])
    expect(made('2027-01-05T06:10:00Z')).toEqual([])
  })

  it('a place rests seven days after an undo as well', () => {
    const undone = (undoneAt: string) => ids(state([change({ undoneAt })]))
    expect(undone('2027-01-08T12:00:00Z').some((id) => id.startsWith('calendar'))).toBe(false)
    expect(undone('2027-01-08T12:00:00Z').some((id) => id.startsWith('couple'))).toBe(true)
    expect(undone('2027-01-04T12:00:00Z').some((id) => id.startsWith('calendar'))).toBe(true)
  })

  it('never offers a card again that was taken back', () => {
    expect(ids(state([change({ undoneAt: '2026-12-02T12:00:00Z' })]))).not.toContain('calendar_ask')
  })

  it('one change a day, by the Eastern day', () => {
    const at = (iso: string) => ids(state([change({ at: iso })], { calendar: 'calendar_ask' }))
    // 23:30 the evening before in New York is another day.
    expect(at('2027-01-11T05:01:00Z')).toEqual([])
    expect(at('2027-01-11T04:30:00Z').length).toBeGreaterThan(0)
  })

  it('two changes in seven days, and an undone one counts too', () => {
    const two = [
      change({ at: '2027-01-05T06:10:00Z' }),
      change({
        at: '2027-01-08T06:10:00Z',
        place: 'couple',
        from: 'couple_today',
        to: 'couple_ask',
        undoneAt: '2027-01-08T20:00:00Z',
      }),
    ]
    expect(ids(state(two, { calendar: 'calendar_ask' }))).toEqual([])
    two[0] = change({ at: '2027-01-04T06:10:00Z' })
    expect(ids(state(two, { calendar: 'calendar_ask' })).length).toBeGreaterThan(0)
  })
})
