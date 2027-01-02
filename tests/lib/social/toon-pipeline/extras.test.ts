// The two posts beside the comics, the example card and the written post: who shows them, who posts them, who
// leaves them alone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/sales/store', () => ({ aiMayAct: vi.fn(async () => false) }))
vi.mock('@/lib/social/product/picture', () => ({
  productPictureJpeg: vi.fn(async () => Buffer.from('card')),
}))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'tok') }))

import { aiMayAct } from '@/lib/sales/store'
import { publishAndRecord } from '@/lib/social/publish'
import { buildPublishInput } from '@/lib/social/publish/input'
import { productPictureJpeg } from '@/lib/social/product/picture'
import type { ProductCard } from '@/lib/social/product/types'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import { buildStoryFrame } from '@/lib/social/stories'
import { chooseToon, readToonDay, waitingToons } from '@/lib/social/toon/pipeline/day'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { pickNextToonDraft, toonPlaces } from '@/lib/social/toon/pipeline/pick'
import { toonPictureJpeg } from '@/lib/social/toon/pipeline/picture'
import { withTarotStoryDraft } from '@/lib/social/toon/pipeline/tarotStory'
import type { DraftExtra, SocialPostDraft } from '@/lib/social/types'
import { comic, drafts, putDrafts, resetFixture } from './fixture'

const DATE = '2027-01-20'
const NOW = new Date('2027-01-20T14:00:00Z')
const CARD = {
  title: 'On Monday I nap',
  who: 'A made-up visitor',
  lines: ['One fact.'],
  alt: 'An example card.',
} as unknown as ProductCard

let made = 0
function extra(
  kind: DraftExtra['kind'],
  on: DraftExtra['on'] = 'threads',
  caption = kind === 'product' ? 'An example for a made-up visitor.' : 'One plain sentence.'
): SocialPostDraft {
  return {
    id: `00000000-0000-4000-8000-${String(++made).padStart(12, '0')}`,
    date: DATE,
    locale: 'en',
    category: 'tarot',
    cardName: 'The Star',
    cardImage: '',
    isReversed: false,
    hook: 'One plain sentence.',
    variants: [{ platform: on, caption, hashtags: on === 'instagram' ? ['#tarot'] : [] }],
    status: 'pending',
    createdAt: DATE,
    updatedAt: DATE,
    extra: {
      kind,
      on,
      label: kind === 'text' ? 'text_card' : 'product_year',
      ...(kind === 'product' ? { card: CARD } : {}),
    },
  }
}
const toon = (on: 'instagram' | 'threads') =>
  buildToonDraft({
    date: DATE,
    on,
    series: 'sky',
    post: comic('sky', 9),
    pictures: 3,
    source: 'writer',
    now: new Date(0),
  })

beforeEach(() => {
  resetFixture()
  vi.clearAllMocks()
  vi.mocked(aiMayAct).mockResolvedValue(false)
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
  vi.stubEnv('SOCIAL_AUTO_PUBLISH', 'en')
  vi.stubEnv('THREADS_USER_ID', '77')
  vi.stubEnv('THREADS_ACCESS_TOKEN', 'env')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the page of the day', () => {
  it('shows them beside the comics, Instagram first and the card before the text', async () => {
    putDrafts(DATE, [
      extra('text'),
      extra('product'),
      toon('threads'),
      extra('product', 'instagram'),
    ])
    const day = await readToonDay(DATE, NOW)
    expect(day.comics).toHaveLength(1)
    expect(day.extras.map((e) => `${e.on} ${e.kind}`)).toEqual([
      'instagram product',
      'threads product',
      'threads text',
    ])
    expect(day.extras[0].picture).toBe(`/api/social/toon/${DATE}/${day.extras[0].id}/0`)
    expect(day.extras[2]).not.toHaveProperty('picture')
    expect(day.extras[2]).toMatchObject({ label: 'text_card', caption: 'One plain sentence.' })
  })

  it('they wait while the AI may not act, and are planned while it may', async () => {
    putDrafts(DATE, [extra('text')])
    expect((await readToonDay(DATE, NOW)).extras[0].state).toBe('waiting')
    vi.mocked(aiMayAct).mockResolvedValue(true)
    expect((await readToonDay(DATE, NOW)).extras[0].state).toBe('planned')
    expect((await readToonDay(DATE, new Date('2027-01-22T14:00:00Z'))).extras[0].state).toBe('no')
  })

  it('the two buttons work for them, and nobody is asked to tap', async () => {
    const d = extra('product')
    putDrafts(DATE, [d, toon('threads')])
    expect(await chooseToon(DATE, d.id, 'ok')).toBe('saved')
    expect(drafts(DATE)[0]).toMatchObject({ status: 'approved', extra: { choice: 'ok' } })
    expect((await readToonDay(DATE, NOW)).extras[0]).toMatchObject({
      state: 'planned',
      choice: 'ok',
    })
    expect(await chooseToon(DATE, d.id, 'drop')).toBe('saved')
    vi.mocked(aiMayAct).mockResolvedValue(true)
    expect((await readToonDay(DATE, NOW)).extras[0].state).toBe('dropped')
    expect(await waitingToons(DATE, NOW)).toHaveLength(1)
  })

  it.each(['instagram', 'threads'] as const)(
    'his answer to the card counts for the same card on the other platform (given on %s)',
    async (on) => {
      const here = extra('product', on)
      const there = extra('product', on === 'threads' ? 'instagram' : 'threads')
      const text = extra('text')
      putDrafts(DATE, [here, there, text])
      vi.mocked(aiMayAct).mockResolvedValue(true)
      await chooseToon(DATE, here.id, 'drop')
      expect(drafts(DATE).map((d) => d.status)).toEqual(['rejected', 'rejected', 'pending'])
      for (const hour of [13, 19, 21, 23]) {
        for (const p of ['instagram', 'threads'] as const) {
          const now = new Date(`2027-01-20T${hour}:05:00Z`)
          const pick = await pickNextToonDraft(DATE, p, { mode: 'hold', day: 17 }, now)
          expect(pick.draft?.extra?.kind).not.toBe('product')
        }
      }
      await chooseToon(DATE, here.id, 'ok')
      expect(drafts(DATE).map((d) => d.extra?.choice)).toEqual(['ok', 'ok', undefined])
    }
  )

  it('another card, or one that is out already, keeps its own answer', async () => {
    const here = extra('product', 'instagram')
    const other = extra('product')
    const card = { ...CARD, title: 'Another card' } as ProductCard
    putDrafts(DATE, [here, { ...other, extra: { ...other.extra!, card } }])
    await chooseToon(DATE, here.id, 'drop')
    expect(drafts(DATE).map((d) => d.status)).toEqual(['rejected', 'pending'])
    const gone = extra('product')
    putDrafts(DATE, [
      here,
      { ...gone, status: 'published', variants: [{ ...gone.variants[0], externalId: '1' }] },
    ])
    await chooseToon(DATE, here.id, 'drop')
    expect(drafts(DATE)[1]).toMatchObject({ status: 'published' })
    expect(drafts(DATE)[1].extra).not.toHaveProperty('choice')
  })

  it.each([
    ['SOCIAL_PRODUCT_POST', 'product'],
    ['SOCIAL_REACH_TEXT', 'text'],
  ] as const)('%s=off also stops what was made before', async (env, kind) => {
    const d = extra(kind)
    putDrafts(DATE, [d])
    vi.mocked(aiMayAct).mockResolvedValue(true)
    const plan = { mode: 'hold' as const, day: 17 }
    const at = new Date('2027-01-20T22:05:00Z')
    expect((await pickNextToonDraft(DATE, 'threads', plan, at)).draft?.id).toBe(d.id)
    expect((await toonPlaces(DATE, 'threads', at)).hours).toHaveLength(4)
    vi.stubEnv(env, 'off')
    expect((await pickNextToonDraft(DATE, 'threads', plan, at)).draft).toBeNull()
    expect((await toonPlaces(DATE, 'threads', at)).hours).toHaveLength(3)
    expect((await readToonDay(DATE, NOW)).extras[0].state).toBe('no')
    // off is off, also for one he said yes to
    await chooseToon(DATE, d.id, 'ok')
    expect((await pickNextToonDraft(DATE, 'threads', plan, at)).draft).toBeNull()
  })

  it('says what the AI saw in a comic', async () => {
    const d = toon('threads')
    const look = { ok: false, at: DATE, faults: ['cut_words'] }
    putDrafts(DATE, [{ ...d, toon: { ...d.toon!, look } } as unknown as SocialPostDraft])
    expect((await readToonDay(DATE, NOW)).comics[0].look).toEqual(look)
  })
})

describe('what goes out', () => {
  it('the text: words as they are, a subject, no picture, no hashtags', () => {
    const d = extra('text')
    const i = buildPublishInput(d, d.variants[0], 'threads')
    expect(i).toMatchObject({ caption: 'One plain sentence.', verbatim: true, hashtags: [] })
    expect(i.topicTag).toBeTruthy()
    expect(i).not.toHaveProperty('imageUrl')
    expect(i).not.toHaveProperty('carouselImageUrls')
  })

  it('the card: its one picture with spoken words, tags only on Instagram', () => {
    const ig = extra('product', 'instagram')
    const onIg = buildPublishInput(ig, ig.variants[0], 'instagram')
    expect(onIg.imageUrl).toMatch(new RegExp(`^https?://.+/api/social/toon/${DATE}/${ig.id}/0$`))
    expect(onIg.altTexts).toEqual(['An example card.'])
    expect(onIg.hashtags).toContain('#tarot')
    const th = extra('product')
    const onTh = buildPublishInput(th, th.variants[0], 'threads')
    expect(onTh.hashtags).toEqual([])
    expect(onTh.altTexts).toEqual(['An example card.'])
  })

  it('the picture route draws the card, and only its first part', async () => {
    const [card, text] = [extra('product'), extra('text')]
    putDrafts(DATE, [card, text])
    expect(String(await toonPictureJpeg(DATE, card.id, '0'))).toBe('card')
    expect(productPictureJpeg).toHaveBeenCalledWith(CARD)
    expect(await toonPictureJpeg(DATE, card.id, '1')).toBeNull()
    expect(await toonPictureJpeg(DATE, card.id, 'story')).toBeNull()
    expect(await toonPictureJpeg(DATE, text.id, '0')).toBeNull()
  })

  it('a text that was changed against the rules is stopped right before posting', async () => {
    const fetched = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetched)
    const d = extra('text', 'threads', 'Read it on destinypal.com')
    putDrafts(DATE, [d])
    const { results } = await publishAndRecord(d, ['threads'])
    expect(results[0]).toMatchObject({ ok: false, error: 'text_rules:link' })
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe('the old machine leaves them alone', () => {
  it('never as an old post, and never in a Story', async () => {
    const card = extra('product', 'instagram')
    const out = {
      ...card,
      status: 'published' as const,
      variants: [{ ...card.variants[0], externalId: '1', publishedAt: '2027-01-20T15:05:00Z' }],
    }
    putDrafts(DATE, [card])
    expect(await pickNextPlatformDraft(DATE, ['en'], 'instagram', NOW)).toBeNull()
    for (const frame of ['newpost', 'tarot'] as const) {
      const built = buildStoryFrame(frame, {
        date: DATE,
        drafts: [out],
        markers: new Map(),
        last: true,
      })
      expect(built.kind).toBe('none')
    }
  })

  it('the evening Tarot Story gets its own card although the written post names one', async () => {
    const all = await withTarotStoryDraft(DATE, [toon('instagram'), extra('text')])
    expect(all.length).toBe(3)
  })
})
