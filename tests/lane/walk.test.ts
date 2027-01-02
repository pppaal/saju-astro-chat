import { EventEmitter } from 'node:events'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { changedShare } from '../../scripts/lane/pictures.mjs'
import { KINDS, PAGES, readKinds, readPages, kindNumber } from '../../scripts/lane/rules.mjs'
import {
  CouldNotLook,
  judgeWalks,
  MOST_CHANGED,
  SAME_CHANCE,
  seenTwice,
  steady,
  watchTraffic,
} from '../../scripts/lane/walk.mjs'
import { judgeWays, waysDiffer } from '../../scripts/lane/ways.mjs'

const SCREENS = [{ width: 360 }, { width: 1366 }]
const PLACES = ['/calendar', '/pricing', '/about']

const dead = { page: '/calendar', width: 360, kind: 'button', where: 'button "Next month"' }
const named = (names: string[], page = '/calendar', width = 360) =>
  names.map((name) => ({ page, width, name }))

const walkOf = (faults: object[] = [], more: object = {}) => ({
  faults,
  texts: named(['January', 'Tap a day to see why.']),
  links: named(['/calendar/how', '/tarot']),
  buttons: named(['button "Next month"']),
  ways: [way()],
  ...more,
})

const way = (more: object = {}) => ({
  page: '/calendar',
  screen: 360,
  name: 'a "Ask about this day"',
  words: 'Ask about this day',
  target: '/destiny-counselor',
  next: '200 Ask the counselor',
  seen: true,
  covered: false,
  x: 20,
  y: 640,
  width: 320,
  height: 48,
  contrast: 12.4,
  look: 'rgb(255, 255, 255) | rgb(20, 20, 20) | none | 16px | 600 | 1 | none | auto',
  ...more,
})

const judge = (
  before: object[],
  after: object[],
  shareOf: (page: string, width: number) => number | null = () => 0
) => judgeWalks({ before, after, shareOf, screens: SCREENS, pages: PLACES } as never)

describe('the walk before and after', () => {
  const broken = walkOf([dead])
  const sound = walkOf()

  it('a fault that is gone, and nothing else, is the proof', () => {
    expect(judge([broken, broken], [sound, sound])).toEqual({
      ok: true,
      reasons: [],
      pages: [PAGES.findIndex((page: { path: string }) => page.path === '/calendar')],
      kinds: ['button'],
    })
  })

  const other = { ...dead, kind: 'covered', where: '"January"' }
  const no: [string, object[], object[], RegExp][] = [
    ['nothing was broken', [sound, sound], [sound, sound], /^no fault is gone$/],
    ['the fault is still there', [broken, broken], [broken, broken], /^no fault is gone$/],
    ['it was seen only once on main', [broken, sound], [sound, sound], /^no fault is gone$/],
    ['it is gone only once', [broken, broken], [sound, broken], /^no fault is gone$/],
    [
      'a new fault',
      [broken, broken],
      [walkOf([other]), walkOf([other])],
      /new, something that was/,
    ],
    [
      'a new fault seen once',
      [broken, broken],
      [sound, walkOf([other])],
      /new, something that was/,
    ],
    [
      'the button itself is gone',
      [broken, broken],
      [walkOf([], { buttons: [] }), walkOf([], { buttons: [] })],
      /missing, button "Next month"/,
    ],
    [
      'a text is gone',
      [broken, broken],
      [sound, walkOf([], { texts: named(['January']) })],
      /missing, Tap a day/,
    ],
    [
      'a link is gone',
      [broken, broken],
      [walkOf([], { links: named(['/tarot']) }), sound],
      /missing, \/calendar\/how/,
    ],
  ]
  it.each(no)('no: %s', (_name, before, after, reason) => {
    const verdict = judge(before, after)
    expect(verdict.ok).toBe(false)
    expect(verdict.reasons.join('\n')).toMatch(reason)
  })

  it('a fault that main shows only sometimes is not blamed on the repair', () => {
    expect(judge([walkOf([dead, other]), broken], [sound, walkOf([other])]).ok).toBe(true)
  })

  it('a broken link may go, and only that one', () => {
    const link = { page: '/calendar', width: 0, kind: 'link', where: '/calendar/how' }
    const without = walkOf([], { links: named(['/tarot']) })
    expect(judge([walkOf([link]), walkOf([link])], [without, without]).ok).toBe(true)
    const none = walkOf([], { links: [] })
    expect(judge([walkOf([link]), walkOf([link])], [none, none]).reasons).toEqual([
      '/calendar at 360: missing, /tarot',
    ])
  })

  it('the repaired page may look a little different, every other page not at all', () => {
    const share = (page: string, many: number) => (one: string) => (one === page ? many : 0)
    const both = (shareOf: (page: string) => number) =>
      judge([broken, broken], [sound, sound], shareOf).ok
    expect(both(share('/calendar', MOST_CHANGED))).toBe(true)
    expect(both(share('/calendar', MOST_CHANGED + 0.001))).toBe(false)
    expect(both(share('/about', 0.000001))).toBe(false)
    expect(both(share('/pricing', 0.000001))).toBe(false)
  })

  it.each([null, undefined, Number.NaN, '0'])('a picture that says %s proves nothing', (share) => {
    expect(judge([broken, broken], [sound, sound], () => share as never).ok).toBe(false)
  })

  it('the price page and the sign-in page are only looked at', () => {
    const there = { ...dead, page: '/pricing' }
    expect(judge([walkOf([there]), walkOf([there])], [sound, sound]).reasons).toEqual([
      '/pricing: this page is only looked at',
    ])
  })

  it('pages and kinds come out as numbers that the next room can read', () => {
    const { pages, kinds } = judge([broken, broken], [sound, sound])
    expect(readPages(pages.join(','))).toEqual(pages)
    expect(readKinds(kinds.map(kindNumber).join(','))).toEqual(kinds)
    expect(kinds.every((kind: string) => kind in KINDS)).toBe(true)
  })

  it('only what was seen twice is named', () => {
    expect(seenTwice(walkOf([dead, other]), walkOf([other]))).toEqual([other])
  })
})

describe('chance on a page', () => {
  const nextTask = () => new Promise((done) => setTimeout(done))
  const page = () => {
    const world = { Math: Object.create(Math) as Math, setTimeout }
    runInNewContext(SAME_CHANCE, world)
    return (count: number) => Array.from({ length: count }, () => world.Math.random())
  }

  it('gives every walk the same numbers, whatever asked for some before', async () => {
    const one = page()
    const other = page()
    other(5)
    await nextTask()
    expect(other(20)).toEqual(one(20))
  })

  it('still gives different numbers between 0 and 1', () => {
    const numbers = page()(200)
    expect(new Set(numbers).size).toBe(200)
    expect(numbers.every((one) => one >= 0 && one < 1)).toBe(true)
  })
})

describe('a page that reloads itself while it is looked at', () => {
  const torn = new Error('page.evaluate: Execution context was destroyed, most likely because of')
  const room = () => {
    const tabs: { closed: boolean; emit: (name: string) => boolean }[] = []
    const newTab = async () => {
      const tab = Object.assign(new EventEmitter(), {
        closed: false,
        close: async () => {
          tab.closed = true
        },
      })
      tabs.push(tab)
      return tab
    }
    return { tabs, newTab }
  }

  it('is tried once more in another tab', async () => {
    const { tabs, newTab } = room()
    let tries = 0
    const seen = await steady(
      newTab,
      async () => {
        if (tries++ === 0) throw torn
        return 'seen'
      },
      '/about'
    )
    expect(seen).toBe('seen')
    expect(tabs).toHaveLength(2)
    expect(tabs.every((tab) => tab.closed)).toBe(true)
  })

  it('could not be looked at when it never stays still', async () => {
    const { tabs, newTab } = room()
    const never = steady(newTab, () => Promise.reject(torn), '/about')
    await expect(never).rejects.toBeInstanceOf(CouldNotLook)
    expect(tabs).toHaveLength(2)
    expect(tabs.every((tab) => tab.closed)).toBe(true)
  })

  it('the same when it dies or never comes to an end', async () => {
    const dies = room()
    const dead = steady(
      dies.newTab,
      () => {
        setTimeout(() => dies.tabs.at(-1)?.emit('crash'))
        return new Promise(() => undefined)
      },
      '/about'
    )
    await expect(dead).rejects.toBeInstanceOf(CouldNotLook)
    expect(dies.tabs).toHaveLength(2)

    const sticks = room()
    const stuck = steady(sticks.newTab, () => new Promise(() => undefined), '/about', 20)
    await expect(stuck).rejects.toBeInstanceOf(CouldNotLook)
    expect(sticks.tabs.every((tab) => tab.closed)).toBe(true)
  })

  it('any other error is not tried again', async () => {
    const { tabs, newTab } = room()
    const broken = steady(newTab, () => Promise.reject(new Error('browser has been closed')), '/')
    await expect(broken).rejects.toThrow('browser has been closed')
    expect(tabs).toHaveLength(1)
  })
})

describe('what is still on its way to a page', () => {
  const ask = (type: string, url = 'http://localhost:3000/calendar') => ({
    resourceType: () => type,
    url: () => url,
    failure: () => ({ errorText: 'net::ERR_CONNECTION_RESET' }),
  })
  const answer = (one: object, status = 200) => ({ request: () => one, status: () => status })
  const open = () => {
    const page = new EventEmitter()
    return { page, traffic: watchTraffic(page, 'localhost:3000') }
  }

  it('an answer that is still being written is not there yet', () => {
    const { page, traffic } = open()
    const one = ask('fetch')
    page.emit('request', one)
    page.emit('response', answer(one))
    expect(traffic.coming.size).toBe(1)
    page.emit('requestfinished', one)
    expect(traffic.coming.size).toBe(0)
  })
  it('a no, a line that stays open and a text nobody reads do not hold the walk up', () => {
    vi.useFakeTimers()
    try {
      const { page, traffic } = open()
      const [no, line, unread] = [ask('fetch'), ask('eventsource'), ask('xhr')]
      for (const one of [no, line, unread]) page.emit('request', one)
      page.emit('response', answer(no, 401))
      page.emit('response', answer(line))
      page.emit('response', answer(unread))
      expect(traffic.coming.size).toBe(1)
      vi.advanceTimersByTime(4_000)
      expect(traffic.coming.size).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
  it('only a file of our own that broke off makes the page incomplete', () => {
    const { page, traffic } = open()
    page.emit('requestfailed', ask('image', 'https://elsewhere.example/a.png'))
    expect(traffic.broke).toBe(false)
    page.emit('requestfailed', ask('image'))
    expect(traffic.broke).toBe(true)
  })
})

describe('the ways to asking, sign-in and payment', () => {
  const walks = (one: object[], two = one) => [{ ways: one }, { ways: two }]
  const same = walks([way()])
  const judgeThem = (before: object[], after: object[]) => judgeWays({ before, after } as never)

  it('the same is the same', () => {
    expect(judgeThem(same, same)).toEqual({ ok: true, reasons: [] })
  })
  it('higher on the page is allowed, one point is rounding', () => {
    expect(judgeThem(same, walks([way({ y: 400 })])).ok).toBe(true)
    expect(judgeThem(same, walks([way({ y: 641, width: 319 })])).ok).toBe(true)
  })

  const damaged: [string, object][] = [
    ['paler letters', { contrast: 2.1 }],
    ['other colours', { look: 'rgb(200, 200, 200) | none' }],
    ['smaller', { height: 20 }],
    ['narrower', { width: 200 }],
    ['moved down', { y: 1400 }],
    ['moved aside', { x: -400 }],
    ['hidden', { seen: false }],
    ['covered', { covered: true }],
    ['other words', { words: 'Ask', name: 'a "Ask"' }],
    ['other target', { target: '/tarot' }],
    ['next step does not open', { next: '404 Not found' }],
    ['opens another window', { opens: 'Sorry' }],
    ['a measure is missing', { y: undefined }],
    ['a measure is no number', { height: Number.NaN }],
  ]
  it.each(damaged)('no: %s', (_name, change) => {
    expect(judgeThem(same, walks([way(change)])).ok).toBe(false)
  })
  it('no: one way less, one way more, other order', () => {
    const two = [way(), way({ name: 'a "Sign in"', target: '/auth/signin' })]
    expect(judgeThem(walks(two), walks([two[0]])).ok).toBe(false)
    expect(judgeThem(walks([two[0]]), walks(two)).ok).toBe(false)
    expect(judgeThem(walks(two), walks([two[1], two[0]])).ok).toBe(false)
  })
  it('no: the same difference on another screen or page', () => {
    expect(judgeThem(same, walks([way({ screen: 390 })])).ok).toBe(false)
    expect(judgeThem(same, walks([way({ page: '/tarot' })])).ok).toBe(false)
  })
  it('no: two walks of the same build that differ, or nothing found at all', () => {
    expect(judgeThem(walks([way()], [way({ y: 700 })]), same).reasons[0]).toMatch(/not the same/)
    expect(judgeThem(same, walks([way()], [way({ y: 600 })])).reasons[0]).toMatch(/not the same/)
    expect(judgeThem(walks([]), walks([])).ok).toBe(false)
    expect(waysDiffer(undefined as never, [] as never)).toHaveLength(1)
  })
  it('no: a next step that was broken before and still is', () => {
    const broken = walks([way({ next: '500 ' })])
    expect(judgeThem(broken, broken).ok).toBe(false)
  })
})

describe('the pictures before and after', () => {
  const picture = async (boxes: [number, number, number, number, string][], height = 160) =>
    sharp({ create: { width: 160, height, channels: 3, background: '#f2ece0' } })
      .composite(
        boxes.map(([left, top, width, tall, background]) => ({
          input: { create: { width, height: tall, channels: 3, background } },
          left,
          top,
        }))
      )
      .png()
      .toBuffer()

  it('counts the points that changed', async () => {
    const plain = await picture([])
    const marked = await picture([[0, 0, 16, 16, '#000000']])
    expect(await changedShare({ before: [plain, plain], after: [plain, plain] })).toBe(0)
    expect(await changedShare({ before: [plain, plain], after: [marked, marked] })).toBeCloseTo(
      (16 * 16) / (160 * 160)
    )
  })
  it('one single point is enough', async () => {
    const plain = await picture([])
    const dot = await picture([[80, 80, 1, 1, '#000000']])
    expect(await changedShare({ before: [plain, plain], after: [dot, dot] })).toBeGreaterThan(0)
  })
  it('a longer page counts as changed', async () => {
    const plain = await picture([])
    const longer = await picture([], 200)
    expect(await changedShare({ before: [plain, plain], after: [longer, longer] })).toBeCloseTo(0.2)
  })
  it('what moves by itself is left out, a page full of it cannot be judged', async () => {
    const [one, two] = [await picture([]), await picture([[0, 0, 16, 16, '#000000']])]
    expect(await changedShare({ before: [one, two], after: [one, one] })).toBe(0)
    const wild = await picture([[0, 0, 160, 80, '#000000']])
    expect(await changedShare({ before: [one, wild], after: [one, one] })).toBeNull()
  })
  it('a picture less, another width or an unsteady height cannot be judged', async () => {
    const [plain, longer] = [await picture([]), await picture([], 168)]
    expect(await changedShare({ before: [plain], after: [plain, plain] })).toBeNull()
    expect(await changedShare({ before: [plain, longer], after: [plain, plain] })).toBeNull()
  })
})
