// The ways in: what leaves the file. The SQL itself was proved with made-up rows on a local Postgres.
import { describe, expect, it } from 'vitest'
import { browserTotals, labelDays, labelTotals, pageOnly, type WayRow } from '@/lib/sales/labels'
import { labelCounts } from '@/lib/sales/unread'

const born = new Date('2026-01-01T00:00:00Z')
const SPAN = { from: '2027-01-18T05:00:00.000Z', to: '2027-02-15T11:10:00.000Z' }
const old = { births: { table: born, cards: born, calendar: born, year: born }, sales: true }
const row = (day: string, over: Partial<WayRow> = {}): WayRow => ({
  day,
  label: 'toon_sky',
  app: false,
  appUnknown: 0,
  steps: { came: 3, got: 2, pressed: 1, signin: 1, checkout: 1, sold: 1 },
  ...over,
})

describe('pageOnly', () => {
  it.each([
    ['/', '/'],
    ['/2027', '/2027'],
    ['/tarot/history', '/tarot/history'],
    ['/r/made-up-key', '/r'],
    ['/shared/made-up-key', '/shared'],
    ['/year-report/made-up-key', '/year-report'],
    ['/fortune/Ab3dEf9', '/fortune'],
    ['/tarot/ckmadeup123', '/tarot'],
    ['/Somebody@example.test', '/'],
    ['/2027/rabbit?name=somebody', '/2027'],
  ])('%s → %s', (path, page) => expect(pageOnly(path)).toBe(page))
})

describe('from rows to the report', () => {
  it('no row at all is a known 0 people, and no step is made up', () => {
    const none = labelTotals([], SPAN, old)
    expect(none.toon_sky).toEqual(labelCounts(0))
    const young = labelTotals([], SPAN, { births: {}, sales: true })
    expect(young.toon_sky).toEqual({ ...labelCounts('new'), came: 0, sold: 0 })
  })

  it('without the events only who came is known, without the sales only the packs are missing', () => {
    const rows = [row('2027-02-01')]
    expect(labelTotals(rows, SPAN, { sales: true }).toon_sky).toEqual({
      ...labelCounts('unread'),
      came: 3,
    })
    expect(labelTotals(rows, SPAN, { ...old, sales: false }).toon_sky).toMatchObject({
      came: 3,
      checkout: 1,
      sold: 'unread',
    })
  })

  it('a day is new while one of its events began on that day', () => {
    const births = { ...old.births, calendar: new Date('2027-02-01T12:00:00Z') }
    const rows = [row('2027-02-01'), row('2027-02-02')]
    const days = labelDays(rows, SPAN, { births, sales: true })
    expect(days.map((day) => day.counts.toon_sky?.got)).toEqual([2, 'new'])
  })

  it('has at most 28 whole days', () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      row(new Date(Date.parse('2027-01-18T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10))
    )
    const days = labelDays(rows, SPAN, old).map((day) => day.day)
    expect([days[0], days.at(-1)]).toEqual(['2027-02-14', '2027-01-19'])
    expect(days).toHaveLength(27)
  })

  it('the two kinds of browser together are everybody', () => {
    const both = browserTotals([row('2027-02-01', { app: true }), row('2027-02-02')], SPAN, old)
    expect([both.app.came, both.browser.came]).toEqual([3, 3])
  })
})
