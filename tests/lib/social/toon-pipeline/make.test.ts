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
  return { loadWriter: async () => f.writer }
})
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: 'full', reason: 'ok' })),
}))

import { getSocialBudget } from '@/lib/social/spend'
import { shiftDate } from '@/lib/social/toon/pipeline/config'
import { chooseToon } from '@/lib/social/toon/pipeline/day'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { fillToonDay, toonAlarm, toonPostProblems } from '@/lib/social/toon/pipeline/make'
import { TOON_SERIES, type ToonSeries } from '@/lib/social/toon/types'
import type { SocialPostDraft } from '@/lib/social/types'
import {
  cacheMock,
  comic,
  drafts,
  jpeg,
  putDrafts,
  resetFixture,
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

function fullStarter() {
  starter.STARTER = [1, 2, 3, 4, 5, 6, 7].flatMap((day) =>
    TOON_SERIES.map((series, i) => ({ day, series, post: comic(series, 100 + day * 3 + i) }))
  )
}
const starterTitle = (day: number, series: ToonSeries) =>
  starter.STARTER.find((s) => s.day === day && s.series === series)?.post.script.title

beforeEach(() => {
  resetFixture()
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', START)
  vi.mocked(getSocialBudget).mockResolvedValue({ mode: 'full', reason: 'ok' } as never)
})
afterEach(() => vi.unstubAllEnvs())

describe('one day of comics', () => {
  it('is exactly three for Instagram and three for Threads, one per series', async () => {
    const report = await fill(on(20))
    expect(report).toMatchObject({ total: 6, missing: [], platformDrafts: { threads: 3 } })
    const slots = drafts(on(20)).map((d) => `${d.toon?.on}/${d.toon?.series}`)
    expect(slots.sort()).toEqual(
      ['instagram', 'threads'].flatMap((p) => TOON_SERIES.map((s) => `${p}/${s}`)).sort()
    )
    // every draft belongs to one platform only
    for (const d of drafts(on(20))) expect(d.variants.map((v) => v.platform)).toEqual([d.toon?.on])
  })

  it('is complete after one run: the next run writes and draws nothing', async () => {
    await fill(on(20))
    writer.writeToonPost.mockClear()
    stage.renderToonPicture.mockClear()
    expect((await fill(on(20))).created).toBe(0)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(stage.renderToonPicture).not.toHaveBeenCalled()
  })

  it('waits for the owner in hold: nothing is approved by itself', async () => {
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
      const today = drafts(on(d)).map((x) => x.toon!)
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
    expect(drafts(on(20))).toHaveLength(6)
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
