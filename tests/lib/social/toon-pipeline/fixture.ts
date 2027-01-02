// tests/lib/social/toon-pipeline/fixture.ts
//
// Shared by the tests of the comics' pipeline: a store in memory instead of Redis, small made-up comics, and
// stand-ins for the writer, the stage and the starter pack (their own tests live elsewhere).

import { vi } from 'vitest'
import type { SocialPostDraft } from '@/lib/social/types'
import type { ToonPost } from '@/lib/social/toon/pipeline/seams'
import type { ToonScript, ToonSeries } from '@/lib/social/toon/types'

export const store = new Map<string, unknown>()

const read = (k: string) => (store.has(k) ? structuredClone(store.get(k)) : null)

export const cacheMock = {
  cacheGet: vi.fn(async (k: string) => read(k)),
  cacheGetResult: vi.fn(async (k: string) => ({ hit: store.has(k), data: read(k) })),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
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
      input: { date: string; series: ToonSeries; recent: ToonPost[]; deadlineMs: number },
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
}
