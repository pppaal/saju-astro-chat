/**
 * The two social crons on comics days, from the drafts run to the platforms: one switch, three comics per platform
 * instead of the old posts, on Threads also the example card and the written post, nothing that neither the owner nor
 * the AI has seen, Threads two days later, pause and dropped comics, one post per place and never twice. Only the
 * network, the writer, the look, the maker of the card and the stage are fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn(async () => ({ allowed: true })) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../lib/social/toon-pipeline/fixture')).cacheMock
)
vi.mock('@/lib/social/toon/pipeline/seams', async () => {
  const f = await import('../../../lib/social/toon-pipeline/fixture')
  return { loadStage: async () => f.stage, loadStarter: async () => f.starter }
})
vi.mock('@/lib/social/toon/pipeline/writerSeam', async () => {
  const f = await import('../../../lib/social/toon-pipeline/fixture')
  return { loadWriter: async () => f.writer, loadProduct: async () => f.product }
})
vi.mock('@/lib/social/toon/pipeline/look', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/toon/pipeline/look')>()),
  ...(await import('../../../lib/social/toon-pipeline/fixture')).look,
}))
vi.mock('@/lib/social/generateDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/generateDrafts')>()),
  fillDailyDrafts: vi.fn(async () => ({
    created: 1,
    total: 1,
    missingSlots: [],
    platformDrafts: { threads: 1, instagram: 1 },
  })),
}))
vi.mock('@/lib/social/visuals', () => ({ renderDailyVisuals: vi.fn(async () => ({})) }))
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: 'full', reason: 'ok' })),
}))
vi.mock('@/lib/sales/store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/sales/store')>()),
  ...(await import('../../../lib/social/toon-pipeline/fixture')).sales,
  fixedChange: vi.fn(async () => null),
}))
vi.mock('@/lib/social/toon/pipeline/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/toon/pipeline/config')>()),
  lookReleases: vi.fn(() => true),
}))
vi.mock('@/lib/social/toon/pipeline/pick', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/social/toon/pipeline/pick')>()
  return { ...real, pickNextToonDraft: vi.fn(real.pickNextToonDraft) }
})
vi.mock('@/lib/social/direction', () => ({ getDirection: vi.fn(async () => null) }))
vi.mock('@/lib/social/selfLinkReply', () => ({
  runSelfLinkReply: vi.fn(async () => ({ status: 'disabled' })),
}))
vi.mock('@/lib/social/stories', () => ({
  runIgStories: vi.fn(async () => ({ status: 'no_slot', published: 0, frames: [] })),
}))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/social/pause', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/pause')>()),
  isPaused: vi.fn(async () => ({ paused: false, by: null, until: null, since: null })),
}))

import { GET as draftsCron } from '@/app/api/cron/social-drafts/route'
import { GET as publishCron } from '@/app/api/cron/social-publish/route'
import { getSocialBudget } from '@/lib/social/spend'
import { isPaused } from '@/lib/social/pause'
import { fillDailyDrafts } from '@/lib/social/generateDrafts'
import { runIgStories } from '@/lib/social/stories'
import { renderDailyVisuals } from '@/lib/social/visuals'
import { aiMayAct, noteFixedChange } from '@/lib/sales/store'
import { reachText } from '@/lib/social/reach/texts'
import { lookReleases } from '@/lib/social/toon/pipeline/config'
import { pickNextToonDraft } from '@/lib/social/toon/pipeline/pick'
import { chooseToon } from '@/lib/social/toon/pipeline/day'
import { logger } from '@/lib/logger'
import { TOON_SERIES } from '@/lib/social/toon/types'
import {
  comic,
  drafts,
  resetFixture,
  starter,
  store,
  writer,
} from '../../../lib/social/toon-pipeline/fixture'

const D = '2027-01-20'
const D2 = '2027-01-22'
/** what reached the platforms */
let posted: Array<{ on: 'instagram' | 'threads'; picture: string; pictures: number }> = []
let refuse = false
/** the platform takes the post and the answer never comes: the function is killed */
let hang = false

const errors = (about: RegExp) =>
  vi.mocked(logger.error).mock.calls.filter(([m]) => about.test(String(m)))

function call(handler: typeof draftsCron, iso: string) {
  vi.setSystemTime(new Date(iso))
  return handler(
    new Request('http://localhost/api/cron', { headers: { authorization: 'Bearer s' } }) as never
  )
}
const make = async (day = D, at = '08:35') => {
  const res = await call(draftsCron, `${day}T${at}:00Z`)
  return { status: res.status, body: await res.json() }
}
const publish = async (iso: string) => {
  const res = await call(publishCron, iso)
  return { status: res.status, body: await res.json() }
}
const outcome = (r: { body: { outcomes: Array<{ platform: string }> } }, on: string) =>
  r.body.outcomes.find((o) => o.platform === on)

/** every slot of one social day */
const wholeDay = async (day: string) => {
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  for (const t of ['12', '13', '15', '17', '19', '21', '23']) await publish(`${day}T${t}:05:00Z`)
  for (const t of ['01', '03']) await publish(`${next}T${t}:05:00Z`)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.clearAllMocks()
  resetFixture()
  vi.mocked(lookReleases).mockReturnValue(true)
  posted = []
  refuse = false
  hang = false
  vi.mocked(getSocialBudget).mockResolvedValue({ mode: 'full', reason: 'ok' } as never)
  vi.mocked(isPaused).mockResolvedValue({ paused: false, by: null, until: null } as never)
  for (const [k, v] of Object.entries({
    CRON_SECRET: 's',
    SOCIAL_TOONS: 'auto',
    SOCIAL_TOONS_FIRST_DAY: '2027-01-04',
    SOCIAL_AUTO_PUBLISH: 'en',
    THREADS_USER_ID: '1',
    THREADS_ACCESS_TOKEN: 'x',
    IG_USER_ID: '2',
    IG_ACCESS_TOKEN: 'x',
  }))
    vi.stubEnv(k, v)
  let n = 0
  const pictures = new Map<string, string[]>()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const p = Object.fromEntries(new URLSearchParams(init?.body ? String(init.body) : ''))
      const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
      if (!init?.method || init.method === 'GET') {
        return ok({ status: 'FINISHED', status_code: 'FINISHED' })
      }
      if (/(media|threads)_publish$/.test(url)) {
        if (refuse) return ok({ error: { code: 100 } }, 400)
        const of = pictures.get(p.creation_id) ?? []
        posted.push({
          on: url.includes('threads') ? 'threads' : 'instagram',
          picture: of[0],
          pictures: of.length,
        })
        if (hang) return new Promise<never>(() => {})
        return ok({ id: `P${posted.length}` })
      }
      const id = `C${++n}`
      pictures.set(
        id,
        p.children ? p.children.split(',').flatMap((c) => pictures.get(c) ?? []) : [p.image_url]
      )
      return ok({ id })
    })
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the drafts cron', () => {
  it.each([
    ['', 'hold'],
    ['hold', 'hold'],
    ['auto', 'auto'],
  ])('%j: comics only, the old generator is not called', async (set, mode) => {
    vi.stubEnv('SOCIAL_TOONS', set)
    const r = await make()
    expect(r).toMatchObject({ status: 200, body: { success: true, toons: { mode, total: 6 } } })
    expect(fillDailyDrafts).not.toHaveBeenCalled()
    expect(renderDailyVisuals).not.toHaveBeenCalled()
  })

  it.each([
    ['off', '2027-01-04'],
    ['off', ''],
    ['', '2027-01-21'],
    ['auto', '2027-01-21'],
  ])('SOCIAL_TOONS=%j from %j: the old posts, no comic', async (mode, start) => {
    vi.stubEnv('SOCIAL_TOONS', mode)
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', start)
    const r = await make()
    expect(r.status).toBe(200)
    expect(r.body).not.toHaveProperty('toons')
    expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(drafts(D)).toEqual([])
  })

  it('a missing comic: quiet while another run comes, an alarm after the last one', async () => {
    writer.writeToonPost.mockResolvedValue(null)
    expect((await make(D, '09:05')).status).toBe(200)
    expect(await make(D, '10:35')).toMatchObject({
      status: 500,
      body: { success: false, error: 'no_drafts' },
    })
  })

  it('no alarm when the owner switched the AI off', async () => {
    writer.writeToonPost.mockResolvedValue(null)
    vi.mocked(getSocialBudget).mockResolvedValue({ mode: 'off', reason: 'kill_switch' } as never)
    expect(await make(D, '10:35')).toMatchObject({ status: 200, body: { skipped: 'llm_off' } })
  })

  it('paused: nothing is made', async () => {
    vi.mocked(isPaused).mockResolvedValue({ paused: true, by: 'owner', until: null } as never)
    await make()
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })
})

describe('the written post and the next day', () => {
  const NEXT = '2027-01-21'
  const texts = (day: string) => drafts(day).filter((d) => d.extra?.kind === 'text')

  it('stores the written post of today and tomorrow once, and makes the comics of tomorrow', async () => {
    const r = await make()
    expect(r.body.toons).toMatchObject({ date: D, total: 6 })
    expect(r.body.tomorrow).toMatchObject({ date: NEXT, total: 6 })
    for (const day of [D, NEXT]) {
      expect(drafts(day).filter((d) => d.toon)).toHaveLength(6)
      expect(texts(day).map((d) => d.variants[0].caption)).toEqual([reachText(day)?.text])
    }
    const written = writer.writeToonPost.mock.calls.length
    await make(D, '09:35')
    expect(texts(D)).toHaveLength(1)
    expect(texts(NEXT)).toHaveLength(1)
    expect(writer.writeToonPost).toHaveBeenCalledTimes(written)
  })

  it('a solemn day has no text, and its comics are made', async () => {
    await make('2027-01-18')
    expect(texts('2027-01-18')).toEqual([])
    expect(drafts('2027-01-18').filter((d) => d.toon)).toHaveLength(6)
  })

  it('tomorrow waits for the next run when today took long', async () => {
    writer.writeToonPost.mockImplementation(async (i) => {
      vi.setSystemTime(new Date(`${D}T08:37:15Z`))
      return comic(i.series)
    })
    const r = await make()
    expect(r.body).not.toHaveProperty('tomorrow')
    expect(drafts(D).filter((d) => d.toon)).toHaveLength(6)
    expect(drafts(NEXT).filter((d) => d.toon)).toEqual([])
  })

  it('a missing comic of tomorrow is no alarm', async () => {
    const real = writer.writeToonPost.getMockImplementation()!
    writer.writeToonPost.mockImplementation(async (i, o) => (i.date === NEXT ? null : real(i, o)))
    expect(await make(D, '10:35')).toMatchObject({ status: 200, body: { success: true } })
  })
})

describe('what is written down when it begins', () => {
  /** The words of a new comic are noted by make.ts while it is made; here only what begins with a post. */
  const noted = () =>
    vi
      .mocked(noteFixedChange)
      .mock.calls.map(([what]) => what)
      .filter((what) => what === 'look_release' || what === 'threads_places')
  /** One comic on Threads, `over` put on top of it, and the run that posts it. */
  const post = async (over: object) => {
    await make()
    const d = drafts(D).find((x) => x.toon?.on === 'threads')!
    const look = { ok: true, at: D, faults: [] }
    const draft = { ...d, toon: { ...d.toon!, look, ...over } } as never
    vi.mocked(pickNextToonDraft).mockResolvedValueOnce({ draft })
    await publish(`${D}T13:05:00Z`)
    expect(posted).toHaveLength(1)
  }

  it('the first comic that the AI let out', async () => {
    await post({})
    expect(noted()).toEqual(['look_release'])
  })
  it('not for the starter pack, a comic the owner said yes to, or while the look decides nothing', async () => {
    await post({ choice: 'ok' })
    posted = []
    resetFixture()
    await post({ source: 'starter' })
    posted = []
    resetFixture()
    vi.mocked(lookReleases).mockReturnValue(false)
    await post({})
    expect(noted()).toEqual([])
  })
  it('the first written post on Threads', async () => {
    await make()
    const draft = drafts(D).find((d) => d.extra?.kind === 'text')!
    vi.mocked(pickNextToonDraft).mockResolvedValueOnce({ draft })
    await publish(`${D}T13:05:00Z`)
    expect(posted).toEqual([{ on: 'threads', picture: undefined, pictures: 1 }])
    expect(noted()).toEqual(['threads_places'])
  })
})

describe('the publish cron', () => {
  const comicsOf = (on: 'instagram' | 'threads') =>
    posted.filter((p) => p.on === on && p.pictures === 3)
  const choose = async (kind: 'product' | 'text', choice: 'drop') => {
    for (const d of drafts(D).filter((x) => x.extra?.kind === kind))
      await chooseToon(D, d.id, choice)
  }

  it.each(['hold', 'auto'])(
    '%s: three comics on both, on Threads also the card and the text, one per place',
    async (mode) => {
      vi.stubEnv('SOCIAL_TOONS', mode)
      await make()
      const at: string[] = []
      for (const t of ['12', '13', '15', '17', '19', '21', '23']) {
        const before = posted.length
        await publish(`${D}T${t}:05:00Z`)
        for (const p of posted.slice(before)) {
          const what = p.pictures === 3 ? 'comic' : p.picture ? 'card' : 'text'
          at.push(`${t} ${p.on} ${what}`)
        }
      }
      await publish('2027-01-21T01:05:00Z')
      await publish('2027-01-21T03:05:00Z')
      expect(at.sort()).toEqual([
        '13 threads card',
        '15 instagram comic',
        '15 threads comic',
        '17 threads comic',
        '19 instagram comic',
        '21 threads text',
        '23 instagram comic',
      ])
      expect(comicsOf('instagram')).toHaveLength(3)
      expect(comicsOf('threads')).toHaveLength(3)
      expect(posted).toHaveLength(8)
      expect(new Set(posted.map((p) => p.picture)).size).toBe(8)
    }
  )

  it('no card and no text today: the three comics of Threads go out all the same', async () => {
    await make()
    await choose('product', 'drop')
    await choose('text', 'drop')
    await wholeDay(D)
    expect(posted.filter((p) => p.on === 'threads')).toHaveLength(3)
    expect(comicsOf('threads')).toHaveLength(3)
  })

  it('the look was not proven yet: no new comic without a tap, and the card keeps the day from being silent', async () => {
    vi.mocked(lookReleases).mockReturnValue(false)
    await make()
    await wholeDay(D)
    expect(posted.filter((p) => p.pictures === 3)).toEqual([])
    expect(posted.map((p) => p.on).sort()).toEqual(['instagram', 'threads', 'threads'])
  })

  it('the Instagram comics of day D are on Threads on day D+2, never on both on one day', async () => {
    await make(D)
    await wholeDay(D)
    const onDay1 = drafts(D).filter((d) => d.toon)
    await make(D2)
    await wholeDay(D2)
    const comics = (day: string, on: string) =>
      drafts(day)
        .filter((d) => d.toon?.on === on && d.variants[0].externalId)
        .map((d) => d.toon!.comic)
        .sort()
    expect(comics(D2, 'threads')).toEqual(comics(D, 'instagram'))
    expect(comics(D2, 'instagram')).toHaveLength(3)
    for (const day of [D, D2]) {
      expect(comics(day, 'threads').some((c) => comics(day, 'instagram').includes(c))).toBe(false)
    }
    expect(onDay1).toHaveLength(6)
  })

  it.each(['hold', 'auto'])(
    '%s: the AI is stopped, so nothing goes out without a tap',
    async (mode) => {
      vi.stubEnv('SOCIAL_TOONS', mode)
      vi.mocked(aiMayAct).mockResolvedValue(false)
      await make()
      await wholeDay(D)
      expect(posted).toEqual([])
      const r = await publish(`${D}T23:05:00Z`)
      expect(outcome(r, 'instagram')).toMatchObject({ published: 0, reason: 'waiting_for_owner' })
      expect(r.status).toBe(200)
    }
  )

  it('hold: the first week he has seen goes out by itself, without one tap', async () => {
    vi.stubEnv('SOCIAL_TOONS', 'hold')
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', D)
    starter.STARTER = [1, 2, 3, 4, 5, 6, 7].flatMap((day) =>
      TOON_SERIES.map((series, i) => ({ day, series, post: comic(series, 200 + day * 3 + i) }))
    )
    vi.mocked(aiMayAct).mockResolvedValue(false)
    await make()
    await wholeDay(D)
    expect(posted.map((p) => p.on).sort()).toEqual([
      ...Array(3).fill('instagram'),
      ...Array(3).fill('threads'),
    ])
    expect(writer.writeToonPost).not.toHaveBeenCalled()
    expect(errors(/waiting/)).toEqual([])
  })

  it('hold: waiting comics are named once a day, not in every run', async () => {
    vi.stubEnv('SOCIAL_TOONS', 'hold')
    vi.mocked(aiMayAct).mockResolvedValue(false)
    await make()
    await wholeDay(D)
    const [first, ...more] = errors(/waiting for the owner/)
    expect(more).toEqual([])
    const named = (first[1] as { comics: string[] }).comics
    expect(named).toHaveLength(6)
    expect(named.join()).toContain(drafts(D)[0].toon!.post.script.title)
    await make('2027-01-21')
    await publish('2027-01-21T12:05:00Z')
    expect(errors(/waiting for the owner/)).toHaveLength(2)
  })

  it('a refused comic is said once per platform and day, with the words of the platform', async () => {
    await make()
    refuse = true
    await wholeDay(D)
    const said = errors(/comic could not be posted/)
    expect(said.map(([, m]) => (m as { platform: string }).platform).sort()).toEqual([
      'instagram',
      'threads',
    ])
    expect((said[0][1] as { error: string }).error).toContain('400')
  })

  it('a comics day without comics after the last drafts run is said once', async () => {
    await publish(`${D}T12:05:00Z`)
    await wholeDay(D)
    expect(errors(/no comics today/)).toHaveLength(1)
  })

  it.each([
    ['instagram', '15'],
    ['threads', '13'],
  ])(
    '%s: killed between posting and the answer, the comic is never posted twice',
    async (on, at) => {
      await make()
      hang = true
      const never = publish(`${D}T${at}:05:00Z`)
      await vi.waitFor(() => expect(posted).toHaveLength(1))
      void never
      hang = false
      const locks = [...store.keys()].filter((k) => k.startsWith('social:lock:'))
      locks.forEach((k) => store.delete(k)) // they end by themselves after five minutes
      await wholeDay(D)
      const mine = posted.filter((p) => p.on === on)
      expect(new Set(mine.map((p) => p.picture)).size).toBe(mine.length)
      // the one that may be out counts: never more than the places of the day
      expect(mine).toHaveLength(on === 'threads' ? 5 : 3)
      const d = drafts(D).find((x) => mine[0].picture.includes(x.id))
      expect(d?.variants[0]).toMatchObject({ publishUncertain: true })
      expect(errors(/may be out/)).toHaveLength(1)
    }
  )

  it('hold: exactly the comic he said yes to; a late yes posts one per run', async () => {
    vi.stubEnv('SOCIAL_TOONS', 'hold')
    vi.mocked(aiMayAct).mockResolvedValue(false)
    await make()
    const ig = drafts(D).filter((d) => d.toon?.on === 'instagram')
    await chooseToon(D, ig[0].id, 'ok')
    await publish(`${D}T15:05:00Z`)
    expect(posted.map((p) => p.picture)).toEqual([expect.stringContaining(ig[0].id)])
    await chooseToon(D, ig[1].id, 'ok')
    await chooseToon(D, ig[2].id, 'ok')
    await publish(`${D}T23:05:00Z`)
    expect(posted).toHaveLength(2)
  })

  it('auto: a comic he took out stays out', async () => {
    await make()
    const out = drafts(D).find((d) => d.toon?.on === 'instagram')!
    await chooseToon(D, out.id, 'drop')
    await wholeDay(D)
    expect(comicsOf('instagram')).toHaveLength(2)
    expect(posted.some((p) => p.picture?.includes(out.id))).toBe(false)
  })

  it('paused: nothing goes out, and the lost slots are not caught up', async () => {
    await make()
    vi.mocked(isPaused).mockResolvedValue({
      paused: true,
      by: 'owner',
      until: null,
      since: `${D}T14:00:00Z`,
    } as never)
    await publish(`${D}T15:05:00Z`)
    expect(posted).toEqual([])
    vi.mocked(isPaused).mockResolvedValue({ paused: false, by: null, until: null } as never)
    await publish(`${D}T17:05:00Z`)
    expect(posted.filter((p) => p.on === 'instagram')).toEqual([])
    await publish(`${D}T19:05:00Z`)
    expect(posted.filter((p) => p.on === 'instagram')).toHaveLength(1)
  })

  it('the daily limits of the owner hold', async () => {
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '1')
    vi.stubEnv('SOCIAL_IG_DAILY_LIMIT', '2')
    await make()
    await wholeDay(D)
    expect(posted.map((p) => p.on).sort()).toEqual(['instagram', 'instagram', 'threads'])
  })

  it('a refused post is tried again by the next run and goes out once', async () => {
    await make()
    refuse = true
    await publish(`${D}T15:05:00Z`)
    expect(posted).toEqual([])
    refuse = false
    await wholeDay(D)
    expect(posted.filter((p) => p.on === 'instagram')).toHaveLength(3)
    expect(new Set(posted.map((p) => p.picture)).size).toBe(posted.length)
  })

  it('Stories go on as before', async () => {
    await make()
    await publish(`${D}T15:05:00Z`)
    expect(runIgStories).toHaveBeenCalled()
  })

  it('switched off again in the middle of the day: no comic goes out any more', async () => {
    await make()
    vi.stubEnv('SOCIAL_TOONS', 'off')
    await wholeDay(D)
    expect(posted).toEqual([])
  })
})
