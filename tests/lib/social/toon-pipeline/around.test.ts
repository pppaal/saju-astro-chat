// What goes on around the comics: the first reply with the link, Stories, the short-video kit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  selfLinkTarget,
  selfLinkText,
  selfLinkTextProblems,
  selfLinkUrl,
} from '@/lib/social/selfLinkReply'
import { loadShortVideoKit } from '@/lib/social/shortVideoKit'
import { buildStoryFrame } from '@/lib/social/stories'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { withTarotStoryDraft } from '@/lib/social/toon/pipeline/tarotStory'
import { TOON_SERIES, type ToonSeries } from '@/lib/social/toon/types'
import type { SocialPostDraft } from '@/lib/social/types'
import { cardDraft, comic, putDrafts, resetFixture } from './fixture'

const DATE = '2027-01-20'
const mk = (series: ToonSeries, date = DATE): SocialPostDraft =>
  buildToonDraft({
    date,
    on: 'instagram',
    series,
    post: comic(series),
    pictures: 3,
    source: 'writer',
    now: new Date(0),
  })

beforeEach(() => {
  resetFixture()
  vi.stubEnv('YEAR_REPORT_2027', 'true')
})
afterEach(() => vi.unstubAllEnvs())

describe('the first reply with the link', () => {
  it.each([
    ['tarot', DATE, '/tarot/daily'],
    ['sky', DATE, '/compatibility/free'],
    ['animals', DATE, '/2027'],
    ['animals', '2027-02-06', '/2027'],
    ['animals', '2027-02-07', '/calendar'],
  ] as const)('%s on %s goes to %s, a free page', (series, date, path) => {
    const t = selfLinkTarget(mk(series, date))
    expect(t).toMatchObject({ path, campaign: `toon_${series}` })
  })

  it('the 2027 page is switched off: the animals go to the calendar', () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect(selfLinkTarget(mk('animals')).path).toBe('/calendar')
  })

  it('the sentence fits the page, not the category of the draft, and passes the text rules', () => {
    for (const date of [DATE, '2027-01-21', '2027-02-10']) {
      for (const series of TOON_SERIES) {
        const d = mk(series, date)
        const target = selfLinkTarget(d)
        const text = selfLinkText(d.category!, date, target)
        expect(selfLinkTextProblems(text, selfLinkUrl(d.category!, target))).toEqual([])
      }
    }
    const [sentence] = selfLinkText('astrology', DATE, selfLinkTarget(mk('sky'))).split(' http')
    expect(selfLinkText('compatibility', DATE)).toContain(sentence)
  })
})

describe('Stories', () => {
  const published = (d: SocialPostDraft): SocialPostDraft => ({
    ...d,
    variants: d.variants.map((v) => ({
      ...v,
      externalId: '1',
      publishedAt: `${DATE}T15:05:00Z`,
    })),
  })

  it('"new post" shows the first picture of the comic that is out', () => {
    const d = published(mk('tarot'))
    const b = buildStoryFrame('newpost', {
      date: DATE,
      drafts: [mk('sky'), d],
      markers: new Map(),
      last: true,
    })
    expect(b).toMatchObject({ kind: 'ready', source: d.id, texts: [d.hook] })
    expect(b.kind === 'ready' && b.url).toMatch(
      new RegExp(`/api/social/toon/${DATE}/${d.id}/story$`)
    )
  })

  it('the evening Tarot Story has a card on a comics day, made without AI and never stored', async () => {
    const comics = TOON_SERIES.map((s) => mk(s))
    const more = await withTarotStoryDraft(DATE, comics)
    expect(more).toHaveLength(4)
    const b = buildStoryFrame('tarot', {
      date: DATE,
      drafts: more,
      markers: new Map(),
      last: true,
    })
    expect(b.kind).toBe('ready')
    // a comic about cards is no card of the day
    expect(
      buildStoryFrame('tarot', { date: DATE, drafts: comics, markers: new Map(), last: true }).kind
    ).not.toBe('ready')
  })

  it('days without comics are left as they are', async () => {
    const { toon: _toon, ...old } = mk('animals')
    const list = [old]
    expect(await withTarotStoryDraft(DATE, list)).toBe(list)
    expect(await withTarotStoryDraft(DATE, [])).toEqual([])
  })
})

it('comics, example cards and written posts are not turned into short videos', async () => {
  const card = cardDraft(DATE, 'threads')
  const text = {
    ...cardDraft(DATE, 'threads'),
    extra: { kind: 'text', on: 'threads', label: 'text' },
  }
  putDrafts(DATE, [mk('tarot'), mk('sky'), card, text as SocialPostDraft])
  expect(await loadShortVideoKit(DATE)).toEqual([])
  // the same draft without the mark is an old post, and old posts have one
  const { extra: _extra, ...old } = card
  putDrafts(DATE, [old as SocialPostDraft])
  expect(await loadShortVideoKit(DATE)).toHaveLength(1)
})
