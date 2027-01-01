// The day as the owner sees it, and his two buttons.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { chooseToon, readToonDay } from '@/lib/social/toon/pipeline/day'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import type { SocialPostDraft, SocialToon } from '@/lib/social/types'
import { publishMarkerKey } from '@/lib/social/draftStore'
import { cacheMock, comic, drafts, putDrafts, resetFixture, store } from './fixture'

const DATE = '2027-01-20'
const NOW = new Date('2027-01-20T14:00:00Z')
const mk = (on: SocialToon['on'], over: Partial<Parameters<typeof buildToonDraft>[0]> = {}) =>
  buildToonDraft({
    date: DATE,
    on,
    series: 'sky',
    post: comic('sky', 9),
    pictures: 3,
    source: 'writer',
    now: new Date(0),
    ...over,
  })
const patch = (d: SocialPostDraft, v: object): SocialPostDraft => ({
  ...d,
  variants: d.variants.map((x) => ({ ...x, ...v })),
})
const stateOf = async (d: SocialPostDraft, now = NOW) => {
  putDrafts(DATE, [d])
  return (await readToonDay(DATE, now)).comics[0].state
}

beforeEach(() => {
  resetFixture()
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
  vi.stubEnv('SOCIAL_AUTO_PUBLISH', 'en')
})
afterEach(() => vi.unstubAllEnvs())

describe('states', () => {
  it('waiting, planned, dropped, posted, check', async () => {
    expect(await stateOf(mk('instagram'))).toBe('waiting')
    expect(await stateOf(mk('instagram', { choice: 'ok' }))).toBe('planned')
    expect(await stateOf(mk('instagram', { choice: 'drop' }))).toBe('dropped')
    expect(await stateOf(patch(mk('instagram'), { externalId: '1' }))).toBe('posted')
    expect(await stateOf(patch(mk('instagram'), { publishUncertain: true }))).toBe('check')
  })
  it('asked for and no answer yet: look it up, nobody posts it again', async () => {
    const d = mk('instagram')
    store.set(publishMarkerKey(d.id, 'instagram'), { at: '2027-01-20T15:05:00Z', pending: true })
    expect(await stateOf(d)).toBe('check')
  })
  it('hold: a starter comic he has seen goes without a tap, an edited one waits', async () => {
    const d = mk('instagram', { source: 'starter' })
    expect(await stateOf(d)).toBe('planned')
    expect(await stateOf(patch(d, { caption: 'Something else.' }))).toBe('waiting')
    expect(await stateOf(mk('instagram', { source: 'starter', choice: 'drop' }))).toBe('dropped')
    expect(await stateOf(mk('threads', { source: 'starter' }))).toBe('planned')
  })
  it('auto: planned without a tap', async () => {
    vi.stubEnv('SOCIAL_TOONS', 'auto')
    expect(await stateOf(mk('instagram'))).toBe('planned')
  })
  it('nothing is promised when the day is over or the switch is off', async () => {
    expect(await stateOf(mk('instagram'), new Date('2027-01-21T14:00:00Z'))).toBe('no')
    vi.stubEnv('SOCIAL_TOONS', 'off')
    expect(await stateOf(mk('instagram'))).toBe('no')
  })
  it('shows the pictures, the text and where the day stands', async () => {
    putDrafts(DATE, [mk('threads'), mk('instagram')])
    const v = await readToonDay(DATE, NOW)
    expect(v).toMatchObject({ mode: 'hold', start: '2027-01-04', day: 17, autoPublish: true })
    expect(v.comics.map((c) => c.on)).toEqual(['instagram', 'threads'])
    expect(v.comics[0].pictures).toEqual(
      [0, 1, 2].map((i) => `/api/social/toon/${DATE}/${v.comics[0].id}/${i}`)
    )
    expect(v.comics[0].caption).toContain('A small story')
  })
  it('leaves the old posts of the day out', async () => {
    const { toon: _toon, ...old } = mk('instagram')
    putDrafts(DATE, [old])
    expect((await readToonDay(DATE, NOW)).comics).toEqual([])
  })
})

describe('the two buttons', () => {
  it('yes and out change the draft, and can be changed again', async () => {
    const d = mk('instagram')
    putDrafts(DATE, [d])
    expect(await chooseToon(DATE, d.id, 'ok')).toBe('saved')
    expect(drafts(DATE)[0]).toMatchObject({ status: 'approved', toon: { choice: 'ok' } })
    expect(await chooseToon(DATE, d.id, 'drop')).toBe('saved')
    expect(drafts(DATE)[0]).toMatchObject({ status: 'rejected', toon: { choice: 'drop' } })
  })

  it('on Instagram it counts for the Threads post two days later that exists already', async () => {
    const ig = mk('instagram')
    const twin = mk('threads', { date: '2027-01-22', comic: ig.toon!.comic })
    const other = mk('threads', { date: '2027-01-22', series: 'tarot' })
    putDrafts(DATE, [ig])
    putDrafts('2027-01-22', [twin, other])
    await chooseToon(DATE, ig.id, 'drop')
    expect(drafts('2027-01-22').map((d) => d.status)).toEqual(['rejected', 'pending'])
  })

  it('a post that is out keeps its record; only the answer for Threads is stored', async () => {
    const d: SocialPostDraft = {
      ...patch(mk('instagram'), { externalId: '1' }),
      status: 'published',
    }
    putDrafts(DATE, [d])
    await chooseToon(DATE, d.id, 'drop')
    expect(drafts(DATE)[0]).toMatchObject({ status: 'published', toon: { choice: 'drop' } })
    expect(drafts(DATE)[0].variants[0].externalId).toBe('1')
  })

  it('never says "saved" when the store refused to write', async () => {
    const d = mk('instagram')
    putDrafts(DATE, [d])
    cacheMock.cacheSet.mockResolvedValueOnce(false)
    expect(await chooseToon(DATE, d.id, 'drop')).toBe('not_saved')
    // the same for the Threads post that exists already
    putDrafts('2027-01-22', [mk('threads', { date: '2027-01-22', comic: d.toon!.comic })])
    const write = cacheMock.cacheSet.getMockImplementation()!
    cacheMock.cacheSet.mockImplementation(async (k, v) =>
      k === 'social:drafts:2027-01-22' ? false : write(k, v)
    )
    expect(await chooseToon(DATE, d.id, 'drop')).toBe('not_saved')
    cacheMock.cacheSet.mockImplementation(write)
    expect(await chooseToon(DATE, d.id, 'drop')).toBe('saved')
  })

  it('knows only comics', async () => {
    const { toon: _toon, ...old } = mk('instagram')
    putDrafts(DATE, [old])
    expect(await chooseToon(DATE, old.id, 'ok')).toBe('not_found')
    expect(await chooseToon(DATE, 'nobody', 'ok')).toBe('not_found')
    expect(drafts(DATE)[0].status).toBe('pending')
  })
})
