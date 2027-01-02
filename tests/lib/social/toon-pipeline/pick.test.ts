// What goes out when on a comics day: the places, the daily limits, one rule in hold and auto, never the same picture
// on both platforms on one day, never one that was dropped, that is out already or that may be out.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

const aiMayAct = vi.hoisted(() => vi.fn(async (_now?: Date) => true))
vi.mock('@/lib/sales/store', () => ({ aiMayAct }))
// Was the look proven? config.ts has the answer; here both are tried.
const proven = vi.hoisted(() => ({ yes: true }))
vi.mock('@/lib/social/toon/pipeline/config', async (load) => {
  const real = await load<typeof import('@/lib/social/toon/pipeline/config')>()
  return { ...real, lookReleases: () => proven.yes && process.env.SOCIAL_TOON_LOOK !== 'off' }
})

import { publishMarkerKey } from '@/lib/social/draftStore'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import { lookReleases, type ToonMode } from '@/lib/social/toon/pipeline/config'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import {
  extraAllowed,
  pickNextToonDraft,
  releases,
  toonAllowed,
  toonPlaces,
} from '@/lib/social/toon/pipeline/pick'
import { TOON_SERIES, type ToonSeries } from '@/lib/social/toon/types'
import {
  draftSlotKey,
  postLabel,
  type DraftExtra,
  type SocialPostDraft,
  type SocialToon,
} from '@/lib/social/types'
import {
  bad,
  cardDraft,
  comic,
  good,
  out,
  playSocialDay,
  PUBLISH_RUNS,
  putDrafts,
  resetFixture,
  store,
} from './fixture'

const DATE = '2027-01-20'

function mk(
  on: SocialToon['on'],
  series: ToonSeries,
  over: Partial<Pick<SocialToon, 'choice' | 'comic' | 'source' | 'look'>> = {}
): SocialPostDraft {
  return buildToonDraft({
    date: DATE,
    on,
    series,
    post: comic(series),
    pictures: 3,
    source: 'writer',
    now: new Date(0),
    ...over,
  })
}
const day = (choice?: 'ok' | 'drop') =>
  (['instagram', 'threads'] as const).flatMap((on) =>
    TOON_SERIES.map((s) => mk(on, s, choice ? { choice } : {}))
  )
const LATE = new Date('2027-01-21T03:05:00Z')
const pick = (platform: 'instagram' | 'threads', mode: ToonMode, dayNo = 5, now = LATE) =>
  pickNextToonDraft(DATE, platform, { mode, day: dayNo }, now)
const MODES = ['hold', 'auto'] as const
const both = ['instagram', 'threads'] as const

/** The written post of a day (made by reach/written.ts). */
function textDraft(over: Partial<DraftExtra> = {}): SocialPostDraft {
  const { toon: _toon, ...draft } = mk('threads', 'sky')
  const extra: DraftExtra = { kind: 'text', on: 'threads', label: 'text_moon', ...over }
  return {
    ...draft,
    id: crypto.randomUUID(),
    variants: [{ platform: 'threads', caption: 'The moon is full tonight.', hashtags: [] }],
    extra,
  }
}
const withChoice = (d: SocialPostDraft, choice: 'ok' | 'drop'): SocialPostDraft => ({
  ...d,
  extra: { ...d.extra!, choice },
})
const failedOnce = (d: SocialPostDraft): SocialPostDraft => ({
  ...d,
  variants: d.variants.map((v) => ({ ...v, publishError: 'no' })),
})

beforeEach(() => {
  resetFixture()
  proven.yes = true
  aiMayAct.mockReset().mockResolvedValue(true)
})
afterEach(() => vi.unstubAllEnvs())

const at = (hour: number) => new Date(Date.UTC(2027, 0, hour < 8 ? 21 : 20, hour, 5))
const playDay = (mode: ToonMode = 'hold') =>
  playSocialDay(DATE, { toonPlaces, pickNextToonDraft }, { mode, day: 5 })
const hoursOf = (list: string[]): number[] => list.map((x) => Number(x.split(' ')[0]))

describe('the places', () => {
  const due = async (on: 'instagram' | 'threads') => {
    const list: number[] = []
    for (const h of PUBLISH_RUNS) list.push((await toonPlaces(DATE, on, at(h))).due)
    return list
  }

  it('Instagram: one more at 15, 19 and 23 UTC', async () => {
    putDrafts(DATE, [...day('ok'), cardDraft(DATE, 'instagram')])
    expect(await due('instagram')).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 3])
  })

  it('Threads: 13, 17 and 1 UTC while there is neither a card nor a text', async () => {
    putDrafts(DATE, day('ok'))
    expect(await due('threads')).toEqual([0, 1, 1, 2, 2, 2, 2, 3, 3])
  })

  it('Threads: card 13, comics 15, 17 and 1, text 21, and without one of them its place is gone', async () => {
    const hours = async (...extra: SocialPostDraft[]) => {
      putDrafts(DATE, [...day('ok'), ...extra])
      return toonPlaces(DATE, 'threads', at(17))
    }
    const card = cardDraft(DATE, 'threads')
    expect(await hours(card, textDraft())).toEqual({
      hours: [13, 15, 17, 21, 1],
      limit: 5,
      due: 3,
    })
    expect((await hours(card)).hours).toEqual([13, 15, 17, 1])
    expect((await hours(textDraft())).hours).toEqual([13, 17, 21, 1])
    // what he took out has no place either
    expect((await hours(withChoice(card, 'drop'), textDraft({ choice: 'drop' }))).hours).toEqual([
      13, 17, 1,
    ])
    // a card that is out keeps its place, otherwise the next comic would count as done
    expect((await hours(out(card))).hours).toEqual([13, 15, 17, 1])
  })

  it('a lower daily limit of the owner wins, a higher one never makes more places', async () => {
    putDrafts(DATE, [...day('ok'), cardDraft(DATE, 'threads'), textDraft()])
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '2')
    expect(await toonPlaces(DATE, 'threads', at(3))).toMatchObject({ limit: 2, due: 2 })
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '10')
    vi.stubEnv('SOCIAL_IG_DAILY_LIMIT', '9')
    expect(await toonPlaces(DATE, 'threads', at(3))).toMatchObject({ limit: 5, due: 5 })
    expect(await toonPlaces(DATE, 'instagram', at(3))).toMatchObject({ limit: 3, due: 3 })
  })
})

it('the places of a day without a card and a text are those of the comics', async () => {
  const at = new Date('2027-01-20T17:05:00Z')
  expect(await toonPlaces(DATE, 'threads', at)).toEqual({ hours: [13, 17, 1], limit: 3, due: 2 })
  expect(await toonPlaces(DATE, 'instagram', at)).toEqual({
    hours: [15, 19, 23],
    limit: 3,
    due: 1,
  })
})

describe('a whole day', () => {
  it('everything allowed: five on Threads, three comics on Instagram, each at its own place', async () => {
    putDrafts(DATE, [
      ...day('ok'),
      cardDraft(DATE, 'threads'),
      cardDraft(DATE, 'instagram'),
      textDraft(),
    ])
    const said = await playDay()
    expect(hoursOf(said.threads)).toEqual([13, 15, 17, 21, 1])
    expect(said.threads[0]).toBe('13 product')
    expect(said.threads[3]).toBe('21 text')
    expect(hoursOf(said.instagram)).toEqual([15, 19, 23])
    expect(said.instagram.join()).not.toContain('product')
    // never two posts for one place
    for (const on of both) expect(new Set(said[on]).size).toBe(said[on].length)
  })

  it.each([0, 1, 2, 3])(
    'Instagram with %i comics that may go out: the card takes the first empty place, from 19 on',
    async (n) => {
      const comics = TOON_SERIES.map((s, i) => mk('instagram', s, i < n ? { look: good } : {}))
      putDrafts(DATE, [...comics, cardDraft(DATE, 'instagram')])
      const { instagram } = await playDay()
      expect(hoursOf(instagram)).toEqual([[19], [15, 19], [15, 19, 23], [15, 19, 23]][n])
      expect(instagram.findIndex((x) => x.includes('product'))).toBe([0, 1, 2, -1][n])
    }
  )

  it('every look refused: one card on each network, never zero', async () => {
    putDrafts(DATE, [
      ...both.flatMap((on) => TOON_SERIES.map((s) => mk(on, s, { look: bad }))),
      cardDraft(DATE, 'instagram'),
      cardDraft(DATE, 'threads'),
    ])
    expect(await playDay()).toEqual({ instagram: ['19 product'], threads: ['13 product'] })
  })

  it('a late tap is caught up one by one', async () => {
    putDrafts(DATE, day())
    expect(await playDay()).toEqual({ instagram: [], threads: [] })
    putDrafts(DATE, day('ok'))
    expect((await toonPlaces(DATE, 'instagram', at(19))).due).toBe(2)
    expect((await pick('instagram', 'hold', 5, at(19))).draft).not.toBeNull()
  })

  it('a card that fails blocks no comic', async () => {
    putDrafts(DATE, [...day('ok'), failedOnce(cardDraft(DATE, 'threads'))])
    expect((await pick('threads', 'hold', 5, at(15))).draft?.toon).toBeDefined()
    putDrafts(DATE, [
      mk('instagram', 'sky', { look: good }),
      failedOnce(cardDraft(DATE, 'instagram')),
    ])
    expect((await pick('instagram', 'hold', 5, at(19))).draft?.toon?.series).toBe('sky')
  })

  it('a comic that fails does not keep the card of Instagram away', async () => {
    putDrafts(DATE, [
      failedOnce(mk('instagram', 'sky', { look: good })),
      cardDraft(DATE, 'instagram'),
    ])
    expect((await pick('instagram', 'hold', 5, at(15))).draft?.toon).toBeDefined()
    expect((await pick('instagram', 'hold', 5, at(19))).draft?.extra?.kind).toBe('product')
  })

  it('nothing goes before its place: at 15 UTC Instagram has no card yet', async () => {
    putDrafts(DATE, [mk('instagram', 'sky'), cardDraft(DATE, 'instagram')])
    expect(await pick('instagram', 'hold', 5, at(15))).toEqual({
      draft: null,
      reason: 'waiting_for_owner',
    })
  })
})

describe('hold and auto are one rule', () => {
  it.each(MODES)('%s: nothing that nobody has looked at', async (mode) => {
    putDrafts(DATE, day())
    for (const on of both) {
      expect(await pick(on, mode)).toEqual({ draft: null, reason: 'waiting_for_owner' })
    }
    expect(await playDay(mode)).toEqual({ instagram: [], threads: [] })
  })

  it.each(MODES)('%s: what the AI found good goes without a tap', async (mode) => {
    putDrafts(
      DATE,
      both.flatMap((on) => TOON_SERIES.map((s) => mk(on, s, { look: good })))
    )
    const said = await playDay(mode)
    expect([said.instagram.length, said.threads.length]).toEqual([3, 3])
  })

  it.each(MODES)('%s: stop pressed = nothing new, only what the owner has seen', async (mode) => {
    aiMayAct.mockResolvedValue(false)
    const list = [
      ...both.flatMap((on) => TOON_SERIES.map((s) => mk(on, s, { look: good }))),
      cardDraft(DATE, 'instagram'),
      cardDraft(DATE, 'threads'),
      textDraft(),
    ]
    putDrafts(DATE, list)
    expect(await playDay(mode)).toEqual({ instagram: [], threads: [] })
    putDrafts(DATE, [...list.slice(1), mk('instagram', 'tarot', { look: good, choice: 'ok' })])
    expect(await playDay(mode)).toEqual({ instagram: ['15 tarot'], threads: [] })
  })

  it.each(MODES)('%s: until the look is proven every new comic waits', async (mode) => {
    proven.yes = false
    putDrafts(DATE, [mk('instagram', 'sky', { look: good }), cardDraft(DATE, 'instagram')])
    expect(await playDay(mode)).toEqual({ instagram: ['19 product'], threads: [] })
  })

  it.each(MODES)('%s: words that were changed after the look wait', async (mode) => {
    const d = mk('instagram', 'sky', { look: good })
    putDrafts(DATE, [
      { ...d, variants: d.variants.map((v) => ({ ...v, caption: 'Other words.' })) },
    ])
    expect(await pick('instagram', mode)).toEqual({ draft: null, reason: 'waiting_for_owner' })
  })

  it('the starter comics he has seen go out, those of the writer wait', async () => {
    const seen = mk('threads', 'animals', { source: 'starter' })
    putDrafts(DATE, [mk('threads', 'tarot'), seen, mk('threads', 'sky')])
    expect((await pick('threads', 'hold')).draft?.id).toBe(seen.id)
    putDrafts(DATE, [out(seen), mk('threads', 'sky')])
    expect(await pick('threads', 'hold')).toEqual({ draft: null, reason: 'waiting_for_owner' })
    // his "no" wins, and a text somebody changed is a text he has not seen
    putDrafts(DATE, [mk('threads', 'animals', { source: 'starter', choice: 'drop' })])
    expect((await pick('threads', 'hold')).draft).toBeNull()
    putDrafts(DATE, [
      { ...seen, variants: seen.variants.map((v) => ({ ...v, caption: 'New words.' })) },
    ])
    expect(await pick('threads', 'hold')).toEqual({ draft: null, reason: 'waiting_for_owner' })
  })

  it('exactly the one he said yes to', async () => {
    const list = day()
    const yes = mk('instagram', 'animals', { choice: 'ok' })
    putDrafts(DATE, [...list.filter((d) => d.toon?.series !== 'animals'), yes])
    expect((await pick('instagram', 'hold')).draft?.id).toBe(yes.id)
  })

  it('never one he took out, here or in the old list', async () => {
    putDrafts(DATE, [
      mk('instagram', 'tarot', { choice: 'drop', look: good }),
      mk('instagram', 'sky', { look: good }),
    ])
    expect((await pick('instagram', 'auto')).draft?.toon?.series).toBe('sky')
    putDrafts(DATE, [mk('instagram', 'tarot', { choice: 'drop', look: good })])
    expect(await pick('instagram', 'auto')).toEqual({ draft: null, reason: 'none_pending' })
    putDrafts(DATE, [{ ...mk('instagram', 'tarot', { look: good }), status: 'rejected' }])
    for (const mode of MODES) expect((await pick('instagram', mode)).draft).toBeNull()
  })

  it('no comics today', async () => {
    expect(await pick('threads', 'auto')).toEqual({ draft: null, reason: 'no_drafts_today' })
  })
})

describe('never twice', () => {
  it('goes through all three and then stops', async () => {
    let list = day('ok')
    putDrafts(DATE, list)
    const seen: string[] = []
    for (let i = 0; i < 3; i++) {
      const { draft } = await pick('instagram', 'auto')
      seen.push(draft!.toon!.series)
      list = list.map((d) => (d.id === draft!.id ? out(d) : d))
      putDrafts(DATE, list)
    }
    expect([...seen].sort()).toEqual([...TOON_SERIES].sort())
    expect(await pick('instagram', 'auto')).toEqual({ draft: null, reason: 'none_pending' })
  })

  it('a marker alone is enough (the record was lost)', async () => {
    const d = mk('instagram', 'sky', { choice: 'ok' })
    putDrafts(DATE, [d])
    store.set(publishMarkerKey(d.id, 'instagram'), { externalId: 'x', at: '2027-01-20T15:05:00Z' })
    expect((await pick('instagram', 'auto')).draft).toBeNull()
  })

  it('a post that may be out is not tried again', async () => {
    const d = mk('threads', 'sky', { choice: 'ok' })
    putDrafts(DATE, [{ ...d, variants: d.variants.map((v) => ({ ...v, publishUncertain: true })) }])
    expect((await pick('threads', 'auto')).draft).toBeNull()
  })

  it('the same comic is never on both platforms on one day', async () => {
    const ig = mk('instagram', 'sky', { choice: 'ok' })
    const twin = mk('threads', 'sky', { comic: ig.toon!.comic, choice: 'ok' })
    putDrafts(DATE, [out(ig), twin])
    expect((await pick('threads', 'auto')).draft).toBeNull()
  })

  it('a comic that failed comes after the others', async () => {
    const list = day('ok')
    putDrafts(DATE, list)
    const first = (await pick('instagram', 'auto')).draft!
    putDrafts(
      DATE,
      list.map((d) => (d.id === first.id ? failedOnce(d) : d))
    )
    expect((await pick('instagram', 'auto')).draft!.id).not.toBe(first.id)
  })

  it('banned copy is held back, in a comic, in the text and in every word of the card', async () => {
    const d = mk('threads', 'sky', { choice: 'ok' })
    const bait = [
      { platform: 'threads' as const, caption: 'Comment YES and follow us!', hashtags: [] },
    ]
    const card = cardDraft(DATE, 'threads')
    const sayOnCard = (title: string): SocialPostDraft => ({
      ...card,
      extra: { ...card.extra!, card: { ...card.extra!.card!, title } },
    })
    for (const post of [
      { ...d, variants: bait },
      { ...textDraft(), variants: bait },
      { ...card, variants: bait },
      sayOnCard('Comment YES and follow us!'),
      sayOnCard('Only $5 today'),
    ]) {
      putDrafts(DATE, [post])
      expect((await pick('threads', 'auto')).draft).toBeNull()
    }
    putDrafts(DATE, [card])
    expect((await pick('threads', 'auto')).draft?.id).toBe(card.id)
  })

  it('a card that speaks of 2027 stays in after 6 February', async () => {
    for (const [date, goes] of [
      ['2027-02-06', true],
      ['2027-02-07', false],
    ] as const) {
      const card = cardDraft(date, 'threads')
      card.extra!.card!.title = 'My big week of 2027'
      putDrafts(date, [card])
      const now = new Date(`${date}T20:05:00Z`)
      const { draft } = await pickNextToonDraft(date, 'threads', { mode: 'hold', day: 1 }, now)
      expect(Boolean(draft)).toBe(goes)
    }
  })

  it('the series that starts the day changes every day', async () => {
    putDrafts(DATE, day('ok'))
    const first = new Set<string>()
    for (const n of [1, 2, 3]) {
      const { draft } = await pick('instagram', 'auto', n)
      first.add(draft!.toon!.series)
    }
    expect(first.size).toBe(3)
  })

  it('the agent sees what comes next before its time', async () => {
    putDrafts(DATE, [...day('ok'), cardDraft(DATE, 'threads')])
    const { draft } = await pick('threads', 'hold', 5, at(12))
    expect(draft?.extra?.kind).toBe('product')
  })

  it('the picker of the old posts never takes a comic', async () => {
    putDrafts(DATE, day('ok'))
    for (const p of ['instagram', 'threads'] as const) {
      expect(await pickNextPlatformDraft(DATE, ['en'], p, new Date('2027-01-20T23:05:00Z'))).toBe(
        null
      )
    }
  })
})

describe('without a tap of the owner', () => {
  const looked = (ok: boolean, choice?: 'ok' | 'drop') =>
    mk('instagram', 'sky', {
      ...(choice ? { choice } : {}),
      look: { ok, faults: ok ? [] : ['cut_off'], at: '2027-01-19T08:40:00Z' },
    })
  it('hold: what the AI found good goes out, but only while it may act', () => {
    expect(toonAllowed(looked(true), 'hold', true)).toBe(true)
    expect(toonAllowed(looked(true), 'hold', false)).toBe(false)
    expect(toonAllowed(looked(true), 'hold')).toBe(false)
    expect(toonAllowed(looked(false), 'hold', true)).toBe(false)
    expect(toonAllowed(mk('instagram', 'sky'), 'hold', true)).toBe(false)
  })
  it('the word of the owner always wins', () => {
    expect(toonAllowed(looked(true, 'drop'), 'hold', true)).toBe(false)
    expect(toonAllowed(looked(false, 'ok'), 'hold', false)).toBe(true)
  })

  it('comics wait until the look is proven; stopped or not known, everything waits', async () => {
    const now = new Date('2027-01-20T13:05:00Z')
    expect(await releases(now)).toEqual({ comics: lookReleases(), extras: true })
    vi.stubEnv('SOCIAL_TOON_LOOK', 'off')
    expect(await releases(now)).toEqual({ comics: false, extras: true })
    aiMayAct.mockResolvedValueOnce(false)
    expect(await releases(now)).toEqual({ comics: false, extras: false })
    expect(aiMayAct).toHaveBeenLastCalledWith(now)
  })

  const extra = (over: Partial<DraftExtra> = {}): SocialPostDraft => {
    const { toon: _toon, ...draft } = mk('threads', 'sky')
    return { ...draft, extra: { kind: 'product', on: 'threads', label: 'product_year', ...over } }
  }
  it('the example card and the written post follow the same two rules', () => {
    expect(extraAllowed(extra(), true)).toBe(true)
    expect(extraAllowed(extra(), false)).toBe(false)
    expect(extraAllowed(extra({ choice: 'ok' }), false)).toBe(true)
    expect(extraAllowed(extra({ choice: 'drop' }), true)).toBe(false)
    expect(extraAllowed({ ...extra(), status: 'rejected' }, true)).toBe(false)
    expect(extraAllowed(mk('threads', 'sky'), true)).toBe(false)
  })

  it('each has its own place in the store and its own label', () => {
    expect(draftSlotKey(extra())).toBe('extra:threads:product')
    expect(draftSlotKey(extra({ kind: 'text', label: 'text_moon' }))).toBe('extra:threads:text')
    expect(draftSlotKey(mk('threads', 'sky'))).toBe('toon:threads:sky')
    expect(postLabel(extra())).toBe('product_year')
    expect(postLabel(mk('threads', 'animals'))).toBe('toon_animals')
    expect(postLabel({})).toBeNull()
  })
})
