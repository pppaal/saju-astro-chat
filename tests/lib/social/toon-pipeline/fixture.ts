// tests/lib/social/toon-pipeline/fixture.ts
//
// Shared by the tests of the comics' pipeline: a store in memory instead of Redis, small made-up comics, and
// stand-ins for the writer, the stage and the starter pack (their own tests live elsewhere).

import { vi } from 'vitest'
import type { PostExample, PostGoal } from '@/lib/sales/types'
import type { ProductCard } from '@/lib/social/product/types'
import type { SocialPostDraft, SocialToon, ToonLook } from '@/lib/social/types'
import type { ToonDay } from '@/lib/social/toon/pipeline/config'
import type { ToonPost } from '@/lib/social/toon/pipeline/seams'
import type { ToonScript, ToonSeries } from '@/lib/social/toon/types'

export const store = new Map<string, unknown>()

const read = (k: string) => (store.has(k) ? structuredClone(store.get(k)) : null)

export const cacheMock = {
  cacheGet: vi.fn(async (k: string) => read(k)),
  cacheGetResult: vi.fn(async (k: string) => ({ hit: store.has(k), data: read(k) })),
  cacheSet: vi.fn(async (k: string, v: unknown, ttl = 3600) => {
    // like the real one: longer than a year is not stored
    if (ttl <= 0 || ttl > 31_536_000) return false
    store.set(k, structuredClone(v))
    return true
  }),
  cacheSetResult: vi.fn(async (k: string, v: unknown) => {
    store.set(k, structuredClone(v))
    return { ok: true }
  }),
  cacheSetNx: vi.fn(async (k: string, v: string) => {
    if (store.has(k)) return false
    store.set(k, v)
    return true
  }),
  cacheDel: vi.fn(async (k: string) => store.delete(k)),
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({ hit: true, data: keys.map(read) })),
  cacheGetMany: vi.fn(async (keys: string[]) => keys.map(read)),
  cacheIncr: vi.fn(async (k: string) => {
    const n = Number(store.get(k) ?? 0) + 1
    store.set(k, n)
    return n
  }),
  cacheMGetNumbers: vi.fn(async (keys: string[]) => keys.map((k) => Number(store.get(k) ?? 0))),
  cacheMGetNumbersStrict: vi.fn(async (keys: string[]) => keys.map(() => 0)),
}

export const drafts = (date: string): SocialPostDraft[] =>
  (store.get(`social:drafts:${date}`) as SocialPostDraft[] | undefined) ?? []

export const putDrafts = (date: string, list: SocialPostDraft[]) =>
  void store.set(`social:drafts:${date}`, structuredClone(list))

/** Words nobody else in the tests uses, so that two comics are alike only when a test wants it. */
const WORDS =
  'lemon tractor violin pepper bucket window marble saddle rocket pillow ladder button carpet dragon engine feather garden hammer island jacket kettle lantern magnet needle orange pocket quartz ribbon spider tunnel umbrella velvet walnut yogurt zipper anchor basket candle desert elbow'.split(
    ' '
  )

let counter = 0

/** A comic of three pictures. `seed` decides its words; the same seed gives the same comic. */
export function comic(series: ToonSeries, seed = ++counter): ToonPost {
  const w = (i: number) =>
    `${WORDS[(seed * 7 + i) % WORDS.length]}${String.fromCharCode(97 + (seed % 26))}`
  const who = series === 'tarot' ? 'jess' : series === 'animals' ? 'ox' : 'mercury'
  const panel = (i: number) => ({
    scene: 'stage' as const,
    ground: 'cream' as const,
    actors: [{ who, face: 'deadpan' } as const],
    lines: [{ who, text: `${w(i)} ${w(i + 1)} ${w(i + 2)}` } as const],
  })
  const script: ToonScript = {
    series,
    format: 'strip',
    title: `Episode ${w(0)}`,
    hook: `The ${w(3)} again`,
    panels: [panel(4), panel(7), panel(10)],
  }
  return {
    script,
    igCaption: `A small story about ${w(3)}.\n\nMore on destinypal.com/free`,
    threadsText: `A small story about ${w(3)}.`,
    tags: ['comic', 'funny'],
    altText: `A comic about ${w(3)}.`,
  }
}

/** The smallest thing that passes for a JPEG. */
export const jpeg = (size = 2000) => {
  const b = Buffer.alloc(size, 1)
  b[0] = 0xff
  b[1] = 0xd8
  return b
}

export const writer = {
  writeToonPost: vi.fn(
    async (
      input: {
        date: string
        series: ToonSeries
        recent: ToonPost[]
        deadlineMs: number
        goal?: PostGoal
        bookAs?: 'look'
      },
      _opts?: {
        extraProblems?: (script: ToonScript) => readonly string[]
        onCost?: (usd: number) => void
      }
    ) => comic(input.series) as ToonPost | null
  ),
  toonProblems: vi.fn((_post: ToonPost): string[] => []),
  toonBrief: vi.fn(() => ''),
}

export const stage = {
  toonPictureCount: vi.fn((s: ToonScript) => (s.format === 'strip' ? s.panels.length : 1)),
  renderToonPicture: vi.fn(
    async (_s: ToonScript, _i: number, _o?: { format?: 'jpg' | 'png' }): Promise<Buffer> => jpeg()
  ),
  toonLayoutProblems: vi.fn((_s: ToonScript): string[] => []),
}

/** The two levers and the stop button (sales/store.ts). */
export const sales = {
  postGoal: vi.fn(async (_day: string): Promise<PostGoal> => 'goal_year'),
  postExample: vi.fn(async (_day: string): Promise<PostExample> => 'ex_year'),
  aiMayAct: vi.fn(async (_now?: Date) => true),
  noteFixedChange: vi.fn(async (_what: string, _now?: Date) => true),
}

export const LOOKED_AT = '2027-01-19T08:40:00Z'
export const good: ToonLook = { ok: true, faults: [], at: LOOKED_AT }
export const bad: ToonLook = { ok: false, faults: ['cut_off'], at: LOOKED_AT }
/** The AI that looks at the pictures (look.ts). */
export const look = {
  lookAtToon: vi.fn(
    async (_d: SocialPostDraft, _o: { deadlineMs: number }): Promise<ToonLook | null> => good
  ),
  mayWriteAgain: vi.fn(async (_now: Date) => true),
}

/** An example card as product/post.ts makes it: the same one on both platforms, another one every day. */
export function cardDraft(
  date: string,
  on: SocialToon['on'],
  product: ProductCard['product'] = 'year'
): SocialPostDraft {
  const id = crypto.randomUUID()
  const title = `On the ${Number(date.slice(8))} I nap`
  const caption = 'An example for a made-up person.'
  return {
    id,
    date,
    locale: 'en',
    category: 'saju',
    cardName: title,
    cardImage: `/api/social/toon/${date}/${id}/0`,
    isReversed: false,
    hook: title,
    variants: [{ platform: on, caption, hashtags: [] }],
    status: 'pending',
    createdAt: LOOKED_AT,
    updatedAt: LOOKED_AT,
    extra: {
      kind: 'product',
      on,
      label: `product_${product}`,
      card: { product, who: 'A made-up visitor', title, lines: ['One fact.'], alt: 'A drawing.' },
    },
  } as SocialPostDraft
}

/** The maker of the example card (product/post.ts). */
export const product = {
  productPostDrafts: vi.fn(
    async (i: {
      date: string
      on: ReadonlyArray<SocialToon['on']>
      example: PostExample
      now: Date
      recent?: readonly ProductCard[]
    }): Promise<SocialPostDraft[]> => i.on.map((on) => cardDraft(i.date, on))
  ),
  repeatsFrom: (date: string) =>
    new Date(Date.parse(date) - 28 * 86_400_000).toISOString().slice(0, 10),
}

export const starter: { STARTER: Array<{ day: number; series: ToonSeries; post: ToonPost }> } = {
  STARTER: [],
}

export function resetFixture(): void {
  store.clear()
  starter.STARTER = []
  writer.writeToonPost.mockReset().mockImplementation(async (i) => comic(i.series))
  writer.toonProblems.mockReset().mockReturnValue([])
  stage.toonPictureCount
    .mockReset()
    .mockImplementation((s) => (s.format === 'strip' ? s.panels.length : 1))
  stage.renderToonPicture.mockReset().mockImplementation(async () => jpeg())
  stage.toonLayoutProblems.mockReset().mockReturnValue([])
  sales.postGoal.mockReset().mockResolvedValue('goal_year')
  sales.postExample.mockReset().mockResolvedValue('ex_year')
  sales.aiMayAct.mockReset().mockResolvedValue(true)
  sales.noteFixedChange.mockReset().mockResolvedValue(true)
  look.lookAtToon.mockReset().mockResolvedValue(good)
  look.mayWriteAgain.mockReset().mockResolvedValue(true)
  product.productPostDrafts
    .mockReset()
    .mockImplementation(async (i) => i.on.map((on) => cardDraft(i.date, on)))
}

/** The same post, gone out. */
export const out = (d: SocialPostDraft): SocialPostDraft => ({
  ...d,
  variants: d.variants.map((v) => ({ ...v, externalId: 'x', publishedAt: '2027-01-20T15:05:00Z' })),
})

/** The runs of the publish job (vercel.json, UTC), in the order of the social day. */
export const PUBLISH_RUNS = [12, 13, 15, 17, 19, 21, 23, 1, 3]

/**
 * Plays the publish job for one day: nine runs, one post per run and platform while fewer are out than due. Says what
 * went out, as "hour name". The two functions of pick.ts come from the test, which has the mocks.
 */
export async function playSocialDay(
  date: string,
  pipe: Pick<typeof import('@/lib/social/toon/pipeline/pick'), 'toonPlaces' | 'pickNextToonDraft'>,
  plan: ToonDay
): Promise<Record<SocialToon['on'], string[]>> {
  const said: Record<SocialToon['on'], string[]> = { instagram: [], threads: [] }
  for (const hour of PUBLISH_RUNS) {
    const now = new Date(Date.parse(date) + ((hour < 8 ? 24 : 0) + hour) * 3_600_000 + 300_000)
    for (const on of ['instagram', 'threads'] as const) {
      const { due } = await pipe.toonPlaces(date, on, now)
      if (said[on].length >= due) continue
      const { draft } = await pipe.pickNextToonDraft(date, on, plan, now)
      if (!draft) continue
      said[on].push(`${hour} ${draft.toon?.series ?? draft.extra!.kind}`)
      putDrafts(
        date,
        drafts(date).map((d) => (d.id === draft.id ? out(d) : d))
      )
    }
  }
  return said
}
