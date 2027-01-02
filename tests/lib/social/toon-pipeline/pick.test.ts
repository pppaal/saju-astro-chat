// Which comic goes out when: the slots, the daily limits, hold and auto, never the same picture on both
// platforms on one day, never one that was dropped, that is out already or that may be out.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

const aiMayAct = vi.hoisted(() => vi.fn(async (_now?: Date) => true))
vi.mock('@/lib/sales/store', () => ({ aiMayAct }))

import { publishMarkerKey } from '@/lib/social/draftStore'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import { lookReleases } from '@/lib/social/toon/pipeline/config'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import {
  extraAllowed,
  pickNextToonDraft,
  releases,
  toonAllowed,
  toonDueCount,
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
import { comic, putDrafts, resetFixture, store } from './fixture'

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
const out = (d: SocialPostDraft): SocialPostDraft => ({
  ...d,
  variants: d.variants.map((v) => ({ ...v, externalId: 'x', publishedAt: '2027-01-20T15:05:00Z' })),
})
const pick = (platform: 'instagram' | 'threads', mode: 'hold' | 'auto', dayNo = 5) =>
  pickNextToonDraft(DATE, platform, { mode, day: dayNo })

beforeEach(resetFixture)
afterEach(() => vi.unstubAllEnvs())

describe('the slots', () => {
  const at = (hour: number, minute = 5) => new Date(Date.UTC(2027, 0, 20, hour, minute))

  it('Instagram: one more at 15, 19 and 23 UTC', () => {
    expect([12, 13, 15, 17, 19, 21, 23, 1, 3].map((h) => toonDueCount('instagram', at(h)))).toEqual(
      [0, 0, 1, 1, 2, 2, 3, 3, 3]
    )
  })
  it('Threads: one more at 13, 17 and 1 UTC', () => {
    expect([12, 13, 15, 17, 19, 21, 23, 1, 3].map((h) => toonDueCount('threads', at(h)))).toEqual([
      0, 1, 1, 2, 2, 2, 2, 3, 3,
    ])
  })
  it('a lower daily limit of the owner wins, a higher one never makes more than three', () => {
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '1')
    expect(toonDueCount('threads', at(3))).toBe(1)
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '10')
    vi.stubEnv('SOCIAL_IG_DAILY_LIMIT', '9')
    expect(toonDueCount('threads', at(3))).toBe(3)
    expect(toonDueCount('instagram', at(3))).toBe(3)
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

describe('hold and auto', () => {
  it('hold: nothing without the tap of the owner', async () => {
    putDrafts(DATE, day())
    expect(await pick('instagram', 'hold')).toEqual({ draft: null, reason: 'waiting_for_owner' })
    expect(await pick('threads', 'hold')).toEqual({ draft: null, reason: 'waiting_for_owner' })
  })

  it('hold: the starter comics he has seen go out, those of the writer wait', async () => {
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

  it('hold: exactly the one he said yes to', async () => {
    const list = day()
    const yes = mk('instagram', 'animals', { choice: 'ok' })
    putDrafts(DATE, [...list.filter((d) => d.toon?.series !== 'animals'), yes])
    expect((await pick('instagram', 'hold')).draft?.id).toBe(yes.id)
  })

  it('auto: goes without a tap, but never one he took out', async () => {
    putDrafts(DATE, [mk('instagram', 'tarot', { choice: 'drop' }), mk('instagram', 'sky')])
    expect((await pick('instagram', 'auto')).draft?.toon?.series).toBe('sky')
    putDrafts(DATE, [mk('instagram', 'tarot', { choice: 'drop' })])
    expect(await pick('instagram', 'auto')).toEqual({ draft: null, reason: 'none_pending' })
  })

  it('rejected in the old list or by the assistant counts as taken out', async () => {
    putDrafts(DATE, [{ ...mk('instagram', 'tarot'), status: 'rejected' }])
    expect((await pick('instagram', 'auto')).draft).toBeNull()
    expect((await pick('instagram', 'hold')).draft).toBeNull()
  })

  it('no comics today', async () => {
    expect(await pick('threads', 'auto')).toEqual({ draft: null, reason: 'no_drafts_today' })
  })
})

describe('never twice', () => {
  it('goes through all three and then stops', async () => {
    let list = day()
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
    const d = mk('instagram', 'sky')
    putDrafts(DATE, [d])
    store.set(publishMarkerKey(d.id, 'instagram'), { externalId: 'x', at: '2027-01-20T15:05:00Z' })
    expect((await pick('instagram', 'auto')).draft).toBeNull()
  })

  it('a post that may be out is not tried again', async () => {
    const d = mk('threads', 'sky')
    putDrafts(DATE, [{ ...d, variants: d.variants.map((v) => ({ ...v, publishUncertain: true })) }])
    expect((await pick('threads', 'auto')).draft).toBeNull()
  })

  it('the same comic is never on both platforms on one day', async () => {
    const ig = mk('instagram', 'sky')
    const twin = mk('threads', 'sky', { comic: ig.toon!.comic })
    putDrafts(DATE, [out(ig), twin])
    expect((await pick('threads', 'auto')).draft).toBeNull()
  })

  it('a comic that failed comes after the others', async () => {
    const list = day()
    putDrafts(DATE, list)
    const first = (await pick('instagram', 'auto')).draft!
    putDrafts(
      DATE,
      list.map((d) =>
        d.id === first.id
          ? { ...d, variants: d.variants.map((v) => ({ ...v, publishError: 'no' })) }
          : d
      )
    )
    expect((await pick('instagram', 'auto')).draft!.id).not.toBe(first.id)
  })

  it('banned copy is held back', async () => {
    const d = mk('threads', 'sky')
    putDrafts(DATE, [
      { ...d, variants: d.variants.map((v) => ({ ...v, caption: 'Comment YES and follow us!' })) },
    ])
    expect((await pick('threads', 'auto')).draft).toBeNull()
  })

  it('the series that starts the day changes every day', async () => {
    putDrafts(DATE, day())
    const first = new Set<string>()
    for (const n of [1, 2, 3]) {
      const { draft } = await pick('instagram', 'auto', n)
      first.add(draft!.toon!.series)
    }
    expect(first.size).toBe(3)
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
