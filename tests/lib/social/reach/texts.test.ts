// The written post of a day on Threads: facts from the engine, words from our own table, one brake.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { comic, putDrafts, resetFixture } from '../toon-pipeline/fixture'

vi.mock('@/lib/cache/redis-cache', async () => (await import('../toon-pipeline/fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/sales/store', () => ({
  fixedChange: vi.fn(async () => null),
  noteFixedChange: vi.fn(async () => true),
}))

import { localHourUtc, skyLongitudeAt } from '@/lib/calendar-engine/exactContacts'
import { logger } from '@/lib/logger'
import { fixedChange, noteFixedChange } from '@/lib/sales/store'
import { SOCIAL_DAY_TIMEZONE, socialDayKey } from '@/lib/social/dayKey'
import { REACH_TEXT_MAX, reachTextHits } from '@/lib/social/reach/rules'
import { reachText, reachTextDraft } from '@/lib/social/reach/texts'
import { CARD_LINES, MOON_LINES, YEAR_LINES } from '@/lib/social/reach/words'
import { animalNameEn, birthYearsOf, seriesYearFacts, yearRelations } from '@/lib/social/series'
import { shiftDate } from '@/lib/social/toon/pipeline/config'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { MAJOR_CARDS, SIGN_NAMES } from '@/lib/social/toon/writer/brief'
import { textHits } from '@/lib/social/toon/writer/textRules'
import type { SocialPostDraft } from '@/lib/social/types'

const FIRST = '2027-01-03'
const DAYS = Array.from({ length: 400 }, (_, i) => shiftDate(FIRST, i))
const posts = DAYS.map((date) => ({ date, post: reachText(date) }))
const NOW = new Date('2027-01-12T09:00:00Z')

const asDraft = (caption: string): SocialPostDraft => ({
  id: 'x',
  date: FIRST,
  locale: 'en',
  cardName: '',
  cardImage: '',
  isReversed: false,
  hook: '',
  variants: [{ platform: 'threads', caption, hashtags: [] }],
  status: 'pending',
  createdAt: FIRST,
  updatedAt: FIRST,
  extra: { kind: 'text', on: 'threads', label: 'text_card' },
})

beforeEach(() => {
  resetFixture()
  vi.clearAllMocks()
  vi.mocked(fixedChange).mockResolvedValue(null)
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-02')
  vi.stubEnv('SOCIAL_REACH_TEXT', '')
})

describe('400 days of texts', () => {
  it('has one for every day but the solemn ones, and always the same one', () => {
    const none = posts.filter((p) => !p.post).map((p) => p.date)
    expect(none).toContain('2027-01-18')
    expect(none.length).toBeLessThan(10)
    expect(reachText('2027-03-10')).toEqual(reachText('2027-03-10'))
  })

  it('never says the same words again within four weeks', () => {
    const last = new Map<string, number>()
    posts.forEach(({ post }, i) => {
      if (!post) return
      const before = last.get(post.text)
      if (before !== undefined) expect(i - before).toBeGreaterThan(28)
      last.set(post.text, i)
    })
  })

  it('breaks no rule: short, no question, link, price, promise or banned word', () => {
    for (const { date, post } of posts) {
      if (!post) continue
      expect([date, ...reachTextHits(asDraft(post.text)), ...textHits(post.text)]).toEqual([date])
      expect(post.text.length).toBeLessThanOrEqual(REACH_TEXT_MAX)
      expect(post.text).not.toMatch(/—|\bwill\b|destinypal|!/)
    }
  })

  it('says nothing about 2027 once the Goat year has begun', () => {
    const begins = seriesYearFacts().lunarNewYear
    expect(begins).toBe('2027-02-06')
    for (const { date, post } of posts) {
      if (date > begins) expect(post?.text ?? '').not.toMatch(/Goat|2027|\byear\b/i)
    }
    expect(posts.some((p) => p.post?.label === 'text_year')).toBe(true)
  })
})

describe('the facts are those of the engine', () => {
  it('names the right birth years, and a sentence for the relation the engine has', () => {
    for (const { animal, relation } of yearRelations()) {
      const key = animalNameEn(animal).toLowerCase() as keyof typeof YEAR_LINES
      expect([key, YEAR_LINES[key].fits]).toEqual([key, relation])
    }
    const yearsOf = new Map(
      yearRelations().map(({ animal }) => [animalNameEn(animal), birthYearsOf(animal).map(Number)])
    )
    for (const { post } of posts) {
      if (post?.label !== 'text_year') continue
      const years = post.text.match(/\b(?:19|20)\d\d\b/g)?.map(Number)
      expect(years).toEqual(yearsOf.get(post.subject.split(',')[0]))
      expect(post.text).toContain('January or early February')
    }
  })

  it('names the sign in which the Moon stands all evening in New York', () => {
    for (const { date, post } of posts) {
      if (post?.label !== 'text_moon') continue
      for (const hour of [18, 20, 23, 27]) {
        const lon = skyLongitudeAt('Moon', localHourUtc(date, SOCIAL_DAY_TIMEZONE, hour))
        expect(`Moon in ${SIGN_NAMES[Math.floor(lon / 30)]}`).toBe(post.subject)
      }
    }
  })

  it('shows all 22 cards both ways before one comes back', () => {
    const cards = posts.flatMap(({ post }) => (post?.label === 'text_card' ? [post.subject] : []))
    expect(new Set(cards).size).toBe(44)
    expect(CARD_LINES).toHaveLength(MAJOR_CARDS.length)
    expect(Object.keys(MOON_LINES)).toEqual([...SIGN_NAMES])
  })
})

describe('the draft', () => {
  it('is one post of words for Threads, and waits', async () => {
    const d = await reachTextDraft('2027-01-13', NOW)
    expect(d).toMatchObject({
      date: '2027-01-13',
      locale: 'en',
      cardImage: '',
      status: 'pending',
      extra: { kind: 'text', on: 'threads' },
    })
    expect(d?.variants).toEqual([
      { platform: 'threads', caption: reachText('2027-01-13')?.text, hashtags: [] },
    ])
  })

  it('is not made on a solemn day, before the comics, or when switched off', async () => {
    expect(await reachTextDraft('2027-01-18', NOW)).toBeNull()
    expect(await reachTextDraft('2026-12-30', NOW)).toBeNull()
    vi.stubEnv('SOCIAL_REACH_TEXT', 'off')
    expect(await reachTextDraft('2027-01-13', NOW)).toBeNull()
  })
})

describe('the brake', () => {
  const LATE = new Date('2027-03-10T09:00:00Z')
  const DATE = '2027-03-10'

  /** Four weeks of posts: `n` texts seen `text` times each, comics seen `comicViews` times. */
  function weeks(text: number, comicViews: number, n = 28) {
    for (let i = 0; i < 28; i++) {
      const date = shiftDate(socialDayKey(LATE), -i)
      const words = { ...asDraft('A plain sentence.'), id: `t${i}`, date }
      const toon = buildToonDraft({
        date,
        on: 'threads',
        series: 'tarot',
        post: comic('tarot'),
        pictures: 3,
        source: 'writer',
        now: LATE,
      })
      const seen = (d: SocialPostDraft, views: number): SocialPostDraft => ({
        ...d,
        variants: [
          {
            ...d.variants[0],
            metrics: { views, likes: 0, replies: 0, reposts: 0, quotes: 0, fetchedAt: DATE },
          },
        ],
      })
      putDrafts(date, [...(i < n ? [seen(words, text)] : []), seen(toon, comicViews)])
    }
  }

  it('stops by itself when the texts are seen less than half as often, and writes it down', async () => {
    weeks(4, 10)
    expect(await reachTextDraft(DATE, LATE)).toBeNull()
    expect(noteFixedChange).toHaveBeenCalledWith('text_stopped', LATE)
    expect(logger.warn).toHaveBeenCalled()
  })

  it('goes on at half or more, and with too few posts to say anything', async () => {
    weeks(5, 10)
    expect(await reachTextDraft(DATE, LATE)).not.toBeNull()
    weeks(0, 10, 20) // 13 of them are old enough
    expect(await reachTextDraft(DATE, LATE)).not.toBeNull()
    expect(noteFixedChange).not.toHaveBeenCalled()
  })

  it('stays stopped, and after the tap of the owner it never stops again', async () => {
    const note = { id: 'a', at: DATE, what: 'text_stopped' as const }
    vi.mocked(fixedChange).mockResolvedValue(note)
    expect(await reachTextDraft(DATE, LATE)).toBeNull()
    weeks(0, 10)
    vi.mocked(fixedChange).mockResolvedValue({ ...note, undoneAt: DATE })
    expect(await reachTextDraft(DATE, LATE)).not.toBeNull()
    expect(noteFixedChange).not.toHaveBeenCalled()
  })

  it('writes nothing while the note cannot be read', async () => {
    vi.mocked(fixedChange).mockResolvedValue('unread')
    expect(await reachTextDraft(DATE, LATE)).toBeNull()
  })
})

describe('the rules right before posting', () => {
  it.each([
    ['', 'empty'],
    ['Are you a Goat?', 'question'],
    ['More on destinypal.com', 'link'],
    ['Only $4 today.', 'price'],
    ['오늘의 카드', 'not_english'],
    ['a'.repeat(REACH_TEXT_MAX + 1), 'too_long'],
    ['You will meet someone new.', 'prediction'],
    ['DM us for your reading.', 'contact'],
  ])('refuses %j', (text, rule) => {
    expect(reachTextHits(asDraft(text))).toContain(rule)
  })
})
