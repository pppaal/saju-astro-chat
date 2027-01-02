// Making the comics of a day: starter week, Threads two days later, the owner's answer, the repeat guard,
// nothing half done, the alarm codes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/toon/pipeline/seams', async () => {
  const f = await import('./fixture')
  return { loadStage: async () => f.stage, loadStarter: async () => f.starter }
})
vi.mock('@/lib/social/toon/pipeline/writerSeam', async () => {
  const f = await import('./fixture')
  return { loadWriter: async () => f.writer, loadProduct: async () => f.product }
})
vi.mock('@/lib/social/toon/pipeline/look', async () => (await import('./fixture')).look)
vi.mock('@/lib/sales/store', async () => (await import('./fixture')).sales)
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: 'full', reason: 'ok' })),
}))
// Was the look proven? config.ts has the answer; here both are tried.
const proven = vi.hoisted(() => ({ yes: true }))
vi.mock('@/lib/social/toon/pipeline/config', async (load) => ({
  ...(await load<typeof import('@/lib/social/toon/pipeline/config')>()),
  lookReleases: () => proven.yes,
}))

import { getSocialBudget } from '@/lib/social/spend'
import { shiftDate } from '@/lib/social/toon/pipeline/config'
import { chooseToon } from '@/lib/social/toon/pipeline/day'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { fillToonDay, toonAlarm, toonPostProblems } from '@/lib/social/toon/pipeline/make'
import { pickNextToonDraft, toonPlaces } from '@/lib/social/toon/pipeline/pick'
import { TOON_SERIES, type ToonSeries } from '@/lib/social/toon/types'
import type { SocialPostDraft } from '@/lib/social/types'
import {
  bad,
  cacheMock,
  cardDraft,
  comic,
  drafts,
  good,
  jpeg,
  look,
  playSocialDay,
  product,
  putDrafts,
  resetFixture,
  sales,
  stage,
  starter,
  writer,
} from './fixture'

const START = '2027-01-04'
const on = (day: number) => shiftDate(START, day - 1)
const fill = (date: string, more: Partial<Parameters<typeof fillToonDay>[1]> = {}) =>
  fillToonDay(date, { deadlineMs: Date.now() + 200_000, ...more })
const toon = (date: string, platform: 'instagram' | 'threads', series: ToonSeries) =>
  drafts(date).find((d) => d.toon?.on === platform && d.toon.series === series)
const comics = (date: string) => drafts(date).filter((d) => d.toon)
const card = (date: string, platform: 'instagram' | 'threads') =>
  drafts(date).find((d) => d.extra?.kind === 'product' && d.extra.on === platform)

function fullStarter() {
  starter.STARTER = [1, 2, 3, 4, 5, 6, 7].flatMap((day) =>
    TOON_SERIES.map((series, i) => ({ day, series, post: comic(series, 100 + day * 3 + i) }))
  )
}
const starterTitle = (day: number, series: ToonSeries) =>
  starter.STARTER.find((s) => s.day === day && s.series === series)?.post.script.title

beforeEach(() => {
  resetFixture()
  proven.yes = true
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', START)
  vi.mocked(getSocialBudget).mockResolvedValue({ mode: 'full', reason: 'ok' } as never)
})
afterEach(() => vi.unstubAllEnvs())

describe('one day of comics', () => {
  it('is exactly three for Instagram and three for Threads, one per series', async () => {
    const report = await fill(on(20))
    expect(report).toMatchObject({ total: 6, missing: [], platformDrafts: { threads: 3 } })
    const slots = comics(on(20)).map((d) => `${d.toon?.on}/${d.toon?.series}`)
    expect(slots.sort()).toEqual(
      ['instagram', 'threads'].flatMap((p) => TOON_SERIES.map((s) => `${p}/${s}`)).sort()
    )
    // every draft belongs to one platform only
    for (const d of comics(on(20))) expect(d.variants.map((v) => v.platform)).toEqual([d.toon?.on])
  })

  it('is complete after one run: the next run writes and draws nothing', async () => {
    await fill(on(20))
    writer.writeToonPost.mockClear()
    stage.renderToonPicture.mockClear()
    expect((await fill(on(20))).created).toBe(0)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(stage.renderToonPicture).not.toHaveBeenCalled()
  })

  it('no answer of the owner is made up: nothing is approved by itself', async () => {
    await fill(on(20))
    expect(drafts(on(20)).every((d) => d.status === 'pending' && !d.toon?.choice)).toBe(true)
  })

  it('refuses a day that is no comics day', async () => {
    await expect(fill('2027-01-03')).rejects.toThrow('not a comics day')
  })
})

describe('the starter week', () => {
  beforeEach(fullStarter)

  it.each([1, 4, 7])(
    'Instagram shows the starter comic of day %i, without the writer',
    async (d) => {
      // the Instagram day before last exists, as it does in real life
      if (d > 2) await fill(on(d - 2))
      writer.writeToonPost.mockClear()
      await fill(on(d))
      for (const s of TOON_SERIES) {
        expect(toon(on(d), 'instagram', s)?.toon).toMatchObject({
          source: 'starter',
          comic: `starter-${d}-${s}`,
        })
        expect(toon(on(d), 'instagram', s)?.toon?.post.script.title).toBe(starterTitle(d, s))
      }
      expect(writer.writeToonPost).not.toHaveBeenCalled()
    }
  )

  it.each([
    [1, 6],
    [2, 7],
  ])('Threads on day %i shows the starter comics of day %i', async (d, from) => {
    await fill(on(d))
    for (const s of TOON_SERIES) {
      expect(toon(on(d), 'threads', s)?.toon?.post.script.title).toBe(starterTitle(from, s))
    }
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })

  it('runs seven days without the writer and never shows one comic twice on a platform or day', async () => {
    const seen = { instagram: new Set<string>(), threads: new Set<string>() }
    for (let d = 1; d <= 7; d++) {
      expect((await fill(on(d))).missing).toEqual([])
      const today = comics(on(d)).map((x) => x.toon!)
      expect(new Set(today.map((t) => t.comic)).size).toBe(6)
      for (const t of today) {
        expect(seen[t.on].has(t.comic)).toBe(false)
        seen[t.on].add(t.comic)
      }
    }
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })

  it('on days 8 and 9 the writer makes new ones for Threads (days 6 and 7 were there already)', async () => {
    for (let d = 1; d <= 9; d++) await fill(on(d))
    for (const d of [8, 9]) {
      for (const s of TOON_SERIES) {
        expect(toon(on(d), 'threads', s)?.toon?.source).toBe('writer')
        expect(toon(on(d), 'threads', s)?.toon?.comic).not.toBe(
          toon(on(d), 'instagram', s)?.toon?.comic
        )
      }
    }
  })

  it('a missing day falls back to the writer', async () => {
    starter.STARTER = starter.STARTER.filter((s) => !(s.day === 3 && s.series === 'sky'))
    await fill(on(3))
    expect(toon(on(3), 'instagram', 'sky')?.toon?.source).toBe('writer')
    expect(toon(on(3), 'instagram', 'tarot')?.toon?.source).toBe('starter')
  })

  it('an empty pack means: the writer for everything', async () => {
    starter.STARTER = []
    expect((await fill(on(1))).total).toBe(6)
    expect(writer.writeToonPost).toHaveBeenCalledTimes(6)
  })

  it('a starter comic that fails the checks is not used', async () => {
    writer.toonProblems.mockImplementation((p) =>
      p.script.title === starterTitle(1, 'animals') ? ['em_dash'] : []
    )
    await fill(on(1))
    expect(toon(on(1), 'instagram', 'animals')?.toon?.source).toBe('writer')
  })
})

describe('Threads two days later', () => {
  it('shows the same comic, never on the same day', async () => {
    await fill(on(20))
    await fill(on(22))
    for (const s of TOON_SERIES) {
      const ig = toon(on(20), 'instagram', s)!.toon!
      const th = toon(on(22), 'threads', s)!.toon!
      expect(th.comic).toBe(ig.comic)
      expect(th.post).toEqual(ig.post)
      expect(toon(on(20), 'threads', s)!.toon!.comic).not.toBe(ig.comic)
    }
  })

  it('takes over the yes of the owner', async () => {
    await fill(on(20))
    const id = toon(on(20), 'instagram', 'sky')!.id
    expect(await chooseToon(on(20), id, 'ok')).toBe('saved')
    await fill(on(22))
    expect(toon(on(22), 'threads', 'sky')).toMatchObject({
      status: 'approved',
      toon: { choice: 'ok' },
    })
    expect(toon(on(22), 'threads', 'tarot')).toMatchObject({ status: 'pending' })
  })

  it('does not show a comic the owner took out: a new one waits for him', async () => {
    await fill(on(20))
    const ig = toon(on(20), 'instagram', 'sky')!
    await chooseToon(on(20), ig.id, 'drop')
    await fill(on(22))
    const th = toon(on(22), 'threads', 'sky')!
    expect(th.toon!.comic).not.toBe(ig.toon!.comic)
    expect(th.status).toBe('pending')
  })
})

describe('no comic twice within 30 days', () => {
  const old = (date: string, series: ToonSeries, seed: number): SocialPostDraft =>
    buildToonDraft({
      date,
      on: 'instagram',
      series,
      post: comic(series, seed),
      pictures: 3,
      source: 'writer',
      now: new Date(0),
    })

  it.each([
    [1, false],
    [30, false],
    [31, true],
  ])('the comic of %i days ago: allowed again = %s', async (ago, allowed) => {
    putDrafts(shiftDate(on(60), -ago), [old(shiftDate(on(60), -ago), 'sky', 777)])
    writer.writeToonPost.mockImplementation(async (i) =>
      i.series === 'sky' ? comic('sky', 777) : comic(i.series)
    )
    const report = await fill(on(60))
    if (allowed) {
      expect(report.reasons['toon:instagram:sky']).toBeUndefined()
      return
    }
    expect(report.reasons['toon:instagram:sky']).toBe('same_hook')
    expect(report.missing).toEqual(['toon:instagram:sky', 'toon:threads:sky'])
  })

  it('tells the writer about the last 30 days', async () => {
    putDrafts(on(59), [old(on(59), 'sky', 777)])
    await fill(on(60))
    const { recent } = writer.writeToonPost.mock.calls[0][0]
    expect(recent.map((p) => p.script.title)).toContain(comic('sky', 777).script.title)
  })
})

describe('nothing half done', () => {
  const failOnce = async () => {
    const report = await fill(on(20))
    expect(report.missing).toContain('toon:instagram:tarot')
    expect(toon(on(20), 'instagram', 'tarot')).toBeUndefined()
    return report
  }

  it('the writer gives nothing', async () => {
    writer.writeToonPost.mockImplementation(async (i) =>
      i.series === 'tarot' ? null : comic(i.series)
    )
    expect((await failOnce()).reasons['toon:instagram:tarot']).toBe('writer')
  })

  it('the writer throws: the other series are made', async () => {
    writer.writeToonPost.mockImplementation(async (i) => {
      if (i.series === 'tarot') throw new Error('boom')
      return comic(i.series)
    })
    expect(await failOnce()).toMatchObject({ total: 4 })
  })

  it('a text check fails', async () => {
    writer.toonProblems.mockImplementation((p) => (p.script.series === 'tarot' ? ['bait'] : []))
    expect((await failOnce()).reasons['toon:instagram:tarot']).toBe('bait')
  })

  it('a text does not fit into its bubble', async () => {
    stage.toonLayoutProblems.mockImplementation((s) => (s.series === 'tarot' ? ['overflow'] : []))
    expect((await failOnce()).reasons['toon:instagram:tarot']).toBe('overflow')
  })

  it.each([
    ['throws', () => Promise.reject(new Error('no'))],
    ['is empty', async () => Buffer.alloc(0)],
    ['is no JPEG', async () => Buffer.alloc(5000, 1)],
    ['is too large', async () => jpeg(9 * 1024 * 1024)],
  ])('one single picture %s', async (_name, bad) => {
    stage.renderToonPicture.mockImplementation(async (s, i) =>
      s.series === 'tarot' && i === 2 ? bad() : jpeg()
    )
    await failOnce()
  })

  it('no time left for the writer: no call, the next run tries again', async () => {
    const report = await fill(on(20), { deadlineMs: Date.now() + 30_000 })
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(report.reasons['toon:instagram:sky']).toBe('no_time')
    expect((await fill(on(20))).total).toBe(6)
  })
})

describe('the writer hears at once what is not possible', () => {
  it('no room in a bubble, or seen in the last 30 days', async () => {
    const seen = comic('sky', 77)
    let asked = 0
    writer.writeToonPost.mockImplementation(async (i, opts) => {
      if (i.series !== 'sky' || asked++ > 0) return comic(i.series)
      stage.toonLayoutProblems.mockReturnValueOnce(['picture 1: too long'])
      expect(opts?.extraProblems?.(comic('sky', 78).script)).toEqual(['picture 1: too long'])
      expect(opts?.extraProblems?.(seen.script)).toEqual(['repeat:same_hook'])
      expect(opts?.extraProblems?.(comic('sky', 79).script)).toEqual([])
      return comic('sky', 79)
    })
    putDrafts(on(10), [
      buildToonDraft({
        date: on(10),
        on: 'instagram',
        series: 'sky',
        post: seen,
        pictures: 3,
        source: 'writer',
        now: new Date(0),
      }),
    ])
    expect((await fill(on(20))).total).toBe(6)
  })
})

describe('checks before a comic is stored', () => {
  const problems = (over: Partial<ReturnType<typeof comic>>) =>
    toonPostProblems({ ...comic('sky', 5), ...over }, on(20))

  it('a good comic has none', async () => expect(await problems({})).toEqual([]))
  it('no caption', async () => expect(await problems({ igCaption: ' ' })).toContain('no_caption'))
  it('too long for Threads', async () =>
    expect(await problems({ threadsText: 'word '.repeat(110) })).toContain('threads_too_long'))
  it('not English', async () =>
    expect(await problems({ altText: '안녕' })).toContain('not_english'))
  it('copy the publisher would refuse', async () =>
    expect((await problems({ threadsText: 'Comment YES and follow us!' })).length).toBeGreaterThan(
      0
    ))
  it('more than ten pictures', async () => {
    stage.toonPictureCount.mockReturnValue(11)
    expect(await problems({})).toContain('pictures')
  })
})

describe('a new comic instead of one the owner took out', () => {
  it('only when he asks for it', async () => {
    await fill(on(20))
    const before = toon(on(20), 'instagram', 'animals')!
    await chooseToon(on(20), before.id, 'drop')
    await fill(on(20))
    expect(toon(on(20), 'instagram', 'animals')!.id).toBe(before.id)
    await fill(on(20), { replaceDropped: true })
    const after = toon(on(20), 'instagram', 'animals')!
    expect(after.id).not.toBe(before.id)
    expect(after.status).toBe('pending')
    expect(comics(on(20))).toHaveLength(6)
  })
})

describe('a comic he took out never comes back', () => {
  beforeEach(fullStarter)

  it('taken out and replaced on Threads on day 1, it stays away from Instagram on day 6', async () => {
    await fill(on(1))
    await chooseToon(on(1), toon(on(1), 'threads', 'animals')!.id, 'drop')
    expect((await fill(on(1), { replaceDropped: true })).missing).toEqual([])
    expect(toon(on(1), 'threads', 'animals')!.toon!.comic).not.toBe('starter-6-animals')
    await fill(on(4))
    await fill(on(6))
    expect(toon(on(6), 'instagram', 'animals')!.toon!.source).toBe('writer')
    expect(toon(on(6), 'instagram', 'tarot')!.toon!.comic).toBe('starter-6-tarot')
  })

  it('is not replaced while the "no" cannot be stored; an unreadable "no" is no yes', async () => {
    await fill(on(1))
    const d = toon(on(1), 'threads', 'animals')!
    await chooseToon(on(1), d.id, 'drop')
    const write = cacheMock.cacheSet.getMockImplementation()!
    cacheMock.cacheSet.mockImplementation(async (k, v) =>
      k.startsWith('social:toon:dropped:') ? false : write(k, v)
    )
    const report = await fill(on(1), { replaceDropped: true })
    cacheMock.cacheSet.mockImplementation(write)
    expect(report.reasons['toon:threads:animals']).toBe('not_saved')
    expect(toon(on(1), 'threads', 'animals')!.id).toBe(d.id)

    const read = cacheMock.cacheGetResult.getMockImplementation()!
    cacheMock.cacheGetResult.mockImplementation(async (k) =>
      k === 'social:toon:dropped:starter-6-sky'
        ? { hit: false, data: null, error: new Error('down') }
        : read(k)
    )
    const six = await fill(on(6))
    cacheMock.cacheGetResult.mockImplementation(read)
    expect(six.missing).toContain('toon:instagram:sky')
  })
})

describe('money: a slot is not written again and again', () => {
  const slot = 'toon:instagram:sky'
  const calls = () => writer.writeToonPost.mock.calls.filter(([i]) => i.series === 'sky').length
  beforeEach(() => {
    putDrafts(on(20), [])
    writer.writeToonPost.mockImplementation(async (i) =>
      i.series === 'sky' ? null : comic(i.series)
    )
  })

  it('three paid tries a day for one slot, then it stays empty', async () => {
    for (let run = 0; run < 5; run++) {
      const report = await fill(on(20), { limitTries: true })
      expect(report.reasons[slot]).toBe(run < 3 ? 'writer' : 'tries_used')
    }
    expect(calls()).toBe(6) // Instagram and Threads, three times each
    // the button of the owner still works, and tomorrow starts anew
    await fill(on(20))
    expect(calls()).toBe(8)
    expect((await fill(on(21), { limitTries: true })).reasons[slot]).toBe('writer')
  })

  it('a try that cost nothing (the service was away) does not count', async () => {
    writer.writeToonPost.mockImplementation(async (i, opts) => {
      opts?.onCost?.(0)
      return i.series === 'sky' ? null : comic(i.series)
    })
    for (let run = 0; run < 5; run++) {
      expect((await fill(on(20), { limitTries: true })).reasons[slot]).toBe('writer')
    }
  })
})

describe('the alarm', () => {
  const base = {
    date: on(20),
    mode: 'auto' as const,
    day: 20,
    created: 0,
    reasons: {},
    platformDrafts: { threads: 0, instagram: 0 },
  }
  const all = (p: string) => TOON_SERIES.map((s) => `toon:${p}:${s}`)

  it.each([
    [[], 6, null],
    [[...all('instagram'), ...all('threads')], 0, 'no_drafts'],
    [all('instagram'), 3, 'platform_starved:ig'],
    [all('threads'), 3, 'platform_starved:threads'],
    [['toon:instagram:sky'], 5, 'toon_missing:instagram:sky'],
  ])('%j with %i stored → %s', (missing, total, code) => {
    expect(toonAlarm({ ...base, missing: missing as string[], total: total as number })).toBe(code)
  })

  it('knows when the owner switched the AI off', async () => {
    vi.mocked(getSocialBudget).mockResolvedValue({ mode: 'off', reason: 'kill_switch' } as never)
    writer.writeToonPost.mockResolvedValue(null)
    expect(await fill(on(20))).toMatchObject({ total: 0, budgetReason: 'kill_switch' })
  })
})

describe('the look at the pictures', () => {
  const lookedAt = () => look.lookAtToon.mock.calls.map(([d]) => d.toon!)

  it('every new comic is looked at once before it is stored, and keeps what was said', async () => {
    const report = await fill(on(20))
    expect(lookedAt()).toHaveLength(6)
    expect(comics(on(20)).every((d) => d.toon?.look?.ok)).toBe(true)
    expect(report.waiting).toEqual({})
    look.lookAtToon.mockClear()
    await fill(on(20))
    expect(look.lookAtToon).not.toHaveBeenCalled()
  })

  it('a starter comic needs none: the owner has seen it', async () => {
    fullStarter()
    await fill(on(1))
    expect(look.lookAtToon).not.toHaveBeenCalled()
    expect(comics(on(1)).some((d) => d.toon?.look)).toBe(false)
  })

  it('one look per comic: the Threads post two days later keeps it', async () => {
    await fill(on(20))
    await fill(on(22))
    for (const s of TOON_SERIES) expect(toon(on(22), 'threads', s)?.toon?.look).toEqual(good)
    const ids = lookedAt().map((t) => t.comic)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('no answer: stored without a look, and the next run asks again', async () => {
    look.lookAtToon.mockResolvedValue(null)
    const first = await fill(on(20))
    expect(first).toMatchObject({ total: 6, missing: [] })
    expect(Object.keys(first.waiting ?? {})).toHaveLength(6)
    const ids = comics(on(20)).map((d) => d.id)
    look.lookAtToon.mockResolvedValue(good)
    writer.writeToonPost.mockClear()
    expect((await fill(on(20))).waiting).toEqual({})
    expect(comics(on(20)).map((d) => d.id)).toEqual(ids)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })

  it('no time left for it: the next run looks', async () => {
    writer.writeToonPost.mockImplementation(async (i) => comic(i.series))
    await fill(on(20), { deadlineMs: Date.now() + 85_000 })
    expect(comics(on(20)).every((d) => d.toon?.look)).toBe(true)
    putDrafts(
      on(20),
      comics(on(20)).map((d) => ({ ...d, toon: { ...d.toon!, look: undefined } }))
    )
    look.lookAtToon.mockClear()
    await fill(on(20), { deadlineMs: Date.now() + 10_000 })
    expect(look.lookAtToon).not.toHaveBeenCalled()
  })

  it('refused once: written once more, booked as a look, and looked at again', async () => {
    const answers = [bad, good]
    look.lookAtToon.mockImplementation(async (d) =>
      d.toon?.on === 'instagram' && d.toon.series === 'sky' ? answers.shift()! : good
    )
    await fill(on(20))
    const sky = writer.writeToonPost.mock.calls.map(([i]) => i).filter((i) => i.series === 'sky')
    expect(sky.map((i) => i.bookAs)).toEqual(['look', undefined].reverse().concat(undefined))
    // the refused one counts as seen: the same idea does not come back
    const first = lookedAt().find((t) => t.on === 'instagram' && t.series === 'sky')!
    expect(sky[1].recent[0].script.title).toBe(first.post.script.title)
    const kept = toon(on(20), 'instagram', 'sky')!.toon!
    expect(kept.look).toEqual(good)
    expect(kept.comic).not.toBe(first.comic)
    expect(comics(on(20))).toHaveLength(6)
  })

  it('refused twice: it waits for the owner, never a third time, and the place gets the card', async () => {
    look.lookAtToon.mockResolvedValue(bad)
    const report = await fill(on(20))
    expect(writer.writeToonPost).toHaveBeenCalledTimes(12)
    expect(report.waiting?.['toon:instagram:sky']).toEqual(['cut_off'])
    expect(report.cards).toEqual(['instagram', 'threads'])
    writer.writeToonPost.mockClear()
    for (let run = 0; run < 3; run++) await fill(on(20))
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(drafts(on(20)).filter((d) => d.extra)).toHaveLength(2)
  })

  it('no money for a second one: the refused comic stays, a later run may write', async () => {
    look.lookAtToon.mockResolvedValue(bad)
    look.mayWriteAgain.mockResolvedValue(false)
    await fill(on(20))
    expect(writer.writeToonPost).toHaveBeenCalledTimes(6)
    expect(card(on(20), 'instagram')).toBeDefined()
    look.mayWriteAgain.mockResolvedValue(true)
    look.lookAtToon.mockResolvedValue(good)
    const before = toon(on(20), 'instagram', 'sky')!.id
    await fill(on(20))
    expect(writer.writeToonPost).toHaveBeenCalledTimes(12)
    expect(toon(on(20), 'instagram', 'sky')!.id).not.toBe(before)
    expect(comics(on(20)).every((d) => d.toon?.look?.ok)).toBe(true)
  })

  it('the answer of the owner comes before any look, also while it is being asked', async () => {
    look.lookAtToon.mockResolvedValue(null)
    await fill(on(20))
    const sky = toon(on(20), 'instagram', 'sky')!
    const cat = toon(on(20), 'instagram', 'animals')!
    await chooseToon(on(20), sky.id, 'ok')
    look.lookAtToon.mockImplementation(async (d) => {
      if (d.id === cat.id) await chooseToon(on(20), cat.id, 'ok')
      return bad
    })
    await fill(on(20))
    expect(lookedAt().filter((t) => t.comic === sky.toon!.comic)).toHaveLength(1)
    expect(toon(on(20), 'instagram', 'sky')).toMatchObject({ id: sky.id, status: 'approved' })
    expect(toon(on(20), 'instagram', 'animals')).toMatchObject({
      id: cat.id,
      status: 'approved',
      toon: { choice: 'ok' },
    })
  })

  it('a look that breaks stops nothing', async () => {
    look.lookAtToon.mockRejectedValue(new Error('down'))
    expect(await fill(on(20))).toMatchObject({ total: 6, missing: [] })
  })

  it('refused on Instagram is refused on Threads: the writer makes another one', async () => {
    look.lookAtToon.mockResolvedValue(bad)
    await fill(on(20))
    const ig = toon(on(20), 'instagram', 'sky')!.toon!
    look.lookAtToon.mockResolvedValue(good)
    await fill(on(22))
    const th = toon(on(22), 'threads', 'sky')!.toon!
    expect(th.comic).not.toBe(ig.comic)
    expect(th.look).toEqual(good)
  })

  it('only the yes of the owner brings a refused one to Threads', async () => {
    look.lookAtToon.mockResolvedValue(bad)
    await fill(on(20))
    const ig = toon(on(20), 'instagram', 'sky')!
    await chooseToon(on(20), ig.id, 'ok')
    await fill(on(22))
    expect(toon(on(22), 'threads', 'sky')).toMatchObject({
      status: 'approved',
      toon: { comic: ig.toon!.comic, choice: 'ok' },
    })
  })
})

describe('the example card of a day', () => {
  const asked = () => product.productPostDrafts.mock.calls.map(([i]) => i)

  it('Threads gets it every day, Instagram only when a comic may not go out', async () => {
    const report = await fill(on(20))
    expect(asked()).toHaveLength(1)
    expect(asked()[0]).toMatchObject({ date: on(20), on: ['threads'], example: 'ex_year' })
    expect(card(on(20), 'threads')?.extra?.label).toBe('product_year')
    expect(card(on(20), 'instagram')).toBeUndefined()
    expect(report.cards).toEqual(['threads'])
    await fill(on(20))
    expect(asked()).toHaveLength(1)
  })

  it('a comic is missing: both get the same card', async () => {
    writer.writeToonPost.mockImplementation(async (i) =>
      i.series === 'sky' ? null : comic(i.series)
    )
    await fill(on(20))
    expect(asked()[0].on).toEqual(['instagram', 'threads'])
  })

  it('while the look is not proven every new comic waits, so Instagram has its card', async () => {
    proven.yes = false
    const report = await fill(on(20))
    expect(Object.keys(report.waiting ?? {})).toHaveLength(6)
    expect(report.cards).toEqual(['instagram', 'threads'])
  })

  it('the lever says none: no card on a full day, the calendar card where a comic may not go out', async () => {
    sales.postExample.mockResolvedValue('ex_none')
    await fill(on(20))
    expect(asked()).toHaveLength(0)
    look.lookAtToon.mockResolvedValue(bad)
    await fill(on(21))
    expect(asked()).toEqual([expect.objectContaining({ example: 'ex_calendar' })])
  })

  it('the starter week has every place filled: no card on Instagram', async () => {
    fullStarter()
    await fill(on(1))
    expect(card(on(1), 'instagram')).toBeUndefined()
    expect(card(on(1), 'threads')).toBeDefined()
  })

  it('knows the cards of the last 28 days, oldest first, one per day', async () => {
    const old = shiftDate(on(40), -29)
    putDrafts(old, [cardDraft(old, 'threads')])
    for (const ago of [28, 3, 2]) {
      const date = shiftDate(on(40), -ago)
      putDrafts(date, [cardDraft(date, 'instagram'), cardDraft(date, 'threads')])
    }
    await fill(on(40))
    expect(asked()[0].recent?.map((c) => c.title)).toEqual(
      [28, 3, 2].map((ago) => cardDraft(shiftDate(on(40), -ago), 'threads').extra!.card!.title)
    )
  })

  it('he took the card out: no card that day, also no other one he has not seen', async () => {
    await fill(on(20))
    const no = card(on(20), 'threads')!
    await chooseToon(on(20), no.id, 'drop')
    putDrafts(
      on(20),
      drafts(on(20)).filter((d) => d.toon?.on !== 'instagram' || d.toon.series !== 'sky')
    )
    writer.writeToonPost.mockResolvedValue(null)
    const report = await fill(on(20), { replaceDropped: true })
    expect(card(on(20), 'threads')!.id).toBe(no.id)
    expect(card(on(20), 'instagram')).toBeUndefined()
    expect(asked()).toHaveLength(1)
    expect(report.cards).toEqual([])
    // the next day has its card again
    writer.writeToonPost.mockImplementation(async (i) => comic(i.series))
    expect((await fill(on(21))).cards).toEqual(['threads'])
  })

  it('a card that cannot be made stops no comic', async () => {
    product.productPostDrafts.mockRejectedValue(new Error('no'))
    expect(await fill(on(20))).toMatchObject({ total: 6, missing: [], cards: [] })
  })
})

describe('the page all posts of the day lead to', () => {
  it('is read once per day and told to the writer', async () => {
    sales.postGoal.mockResolvedValue('goal_calendar')
    await fill(on(20))
    expect(sales.postGoal.mock.calls).toEqual([[on(20)]])
    expect(sales.postExample.mock.calls).toEqual([[on(20)]])
    expect(writer.writeToonPost.mock.calls.every(([i]) => i.goal === 'goal_calendar')).toBe(true)
  })

  it('the new words are noted when a new comic was written, not in the starter week', async () => {
    fullStarter()
    await fill(on(1))
    expect(sales.noteFixedChange).not.toHaveBeenCalled()
    const now = new Date('2027-01-22T08:40:00Z')
    await fill(on(20), { now })
    expect(sales.noteFixedChange.mock.calls).toEqual([['follow_reason', now]])
  })
})

describe('nothing speaks of 2027 after 6 February', () => {
  const late = (series: ToonSeries) => {
    const c = comic(series)
    return { ...c, threadsText: `My 2027 is a ${c.threadsText}` }
  }

  it('the writer hears it, and a comic that says it is not stored', async () => {
    writer.writeToonPost.mockImplementation(async (i, opts) => {
      const c = comic(i.series)
      const script = { ...c.script, hook: 'The best of 2027' }
      expect(opts?.extraProblems?.(script)).toEqual(['year_over'])
      return i.series === 'sky' ? late('sky') : c
    })
    expect((await fill('2027-02-07')).reasons['toon:instagram:sky']).toBe('year_over')
  })

  it('a comic of 5 February that says it does not come to Threads on the 7th', async () => {
    writer.writeToonPost.mockImplementation(async (i) => late(i.series))
    await fill('2027-02-04')
    await fill('2027-02-05')
    const [four, five] = ['2027-02-04', '2027-02-05'].map((d) => toon(d, 'instagram', 'sky')!)
    writer.writeToonPost.mockImplementation(async (i) => comic(i.series))
    await fill('2027-02-06')
    expect(toon('2027-02-06', 'threads', 'sky')!.toon!.comic).toBe(four.toon!.comic)
    await fill('2027-02-07')
    expect(toon('2027-02-07', 'threads', 'sky')!.toon!.comic).not.toBe(five.toon!.comic)
  })
})

describe('two weeks from an empty store: the 9th to the 22nd of January, after the starter comics', () => {
  const plan = { mode: 'hold' as const, day: 1 }
  const first = '2027-01-09'
  const days = Array.from({ length: 14 }, (_, i) => shiftDate(first, i))
  /** The drafts job as it runs every morning: today, then tomorrow. Three runs, as in vercel.json. */
  const morning = async (date: string) => {
    for (let run = 0; run < 3; run++) {
      const now = new Date(`${date}T08:40:00Z`)
      await fillToonDay(date, { now, deadlineMs: Date.now() + 260_000 })
      await fillToonDay(shiftDate(date, 1), { now, deadlineMs: Date.now() + 260_000 })
    }
  }
  const play = (date: string) => playSocialDay(date, { toonPlaces, pickNextToonDraft }, plan)
  const gone = (date: string) =>
    drafts(date).filter((d) => d.variants.some((v) => v.externalId) && d.toon)

  it('three comics a day on each network, and one card on Threads', async () => {
    for (const date of days) {
      await morning(date)
      const said = await play(date)
      expect(said.instagram.map((x) => x.split(' ')[0])).toEqual(['15', '19', '23'])
      expect(said.threads.map((x) => x.split(' ')[0])).toEqual(['13', '15', '17', '1'])
      expect(said.instagram.concat(said.threads).filter((x) => x.includes('product'))).toEqual([
        '13 product',
      ])
      const comicIds = gone(date).map((d) => d.toon!.comic)
      expect(new Set(comicIds).size).toBe(6)
    }
    // One comic, at most once per network.
    for (const on of ['instagram', 'threads'] as const) {
      const ids = days.flatMap((d) => gone(d).filter((x) => x.toon!.on === on))
      expect(new Set(ids.map((x) => x.toon!.comic)).size).toBe(42)
    }
  })

  it('every look refused: one card on each network every day, never zero, and no refused comic', async () => {
    look.lookAtToon.mockResolvedValue(bad)
    for (const date of days) {
      await morning(date)
      expect(await play(date)).toEqual({ instagram: ['19 product'], threads: ['13 product'] })
    }
    // Two comics per place at most, however often the job runs.
    const places = days.length * 6 + 6
    expect(writer.writeToonPost.mock.calls.length).toBeLessThanOrEqual(2 * places)
  })

  it('the money of the day is used up: a card on each network', async () => {
    writer.writeToonPost.mockResolvedValue(null)
    look.lookAtToon.mockResolvedValue(null)
    look.mayWriteAgain.mockResolvedValue(false)
    for (const date of days.slice(0, 4)) {
      await morning(date)
      expect(await play(date)).toEqual({ instagram: ['19 product'], threads: ['13 product'] })
    }
  })

  it('sixty days, good and bad ones mixed: one post for one place, and each post once', async () => {
    let n = 0
    look.lookAtToon.mockImplementation(async () => (n++ % 3 === 0 ? bad : good))
    writer.writeToonPost.mockImplementation(async (i) => (n++ % 7 === 0 ? null : comic(i.series)))
    const ids = { instagram: [] as string[], threads: [] as string[] }
    for (let i = 0; i < 60; i++) {
      const date = shiftDate(first, i)
      await morning(date)
      const said = await play(date)
      for (const on of ['instagram', 'threads'] as const) {
        expect(said[on].length, `${date} ${on}`).toBeGreaterThan(0)
        expect(said[on].length).toBeLessThanOrEqual(on === 'instagram' ? 3 : 4)
        expect(new Set(said[on]).size).toBe(said[on].length)
        const posted = drafts(date).filter(
          (d) => d.variants[0].platform === on && d.variants[0].externalId
        )
        expect(posted).toHaveLength(said[on].length)
        // nothing refused and nothing unseen among them
        expect(posted.every((d) => !d.toon || d.toon.look?.ok)).toBe(true)
        ids[on].push(...posted.flatMap((d) => (d.toon ? [d.toon.comic] : [])))
      }
      // never the same comic on both on one day
      const today = gone(date).map((d) => d.toon!.comic)
      expect(new Set(today).size).toBe(today.length)
    }
    for (const list of Object.values(ids)) expect(new Set(list).size).toBe(list.length)
  })

  it('stop pressed: nothing new goes out', async () => {
    sales.aiMayAct.mockResolvedValue(false)
    await morning(first)
    expect(await play(first)).toEqual({ instagram: [], threads: [] })
  })
})
