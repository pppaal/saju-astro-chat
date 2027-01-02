/**
 * The example card of a day: sixty days ahead on both networks, with the real calculation. The right page, the same
 * card on both, nothing twice in 28 days, no banned word, no money, no 2027 after 6 February.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { YEAR_POSTS_UNTIL, type PostExample } from '@/lib/sales/types'
import {
  NO_REPEAT_DAYS,
  productPostDraft,
  productProblems,
  repeatsFrom,
  SAME_JOKE_DAYS,
} from '@/lib/social/product/post'
import type { ProductCard } from '@/lib/social/product/types'
import { jokeOf, PRODUCT_PATHS } from '@/lib/social/product/words'
import { shiftDate } from '@/lib/social/toon/pipeline/config'
import { solemnDay } from '@/lib/social/toon/writer/brief'
import { postLabel, type SocialPostDraft } from '@/lib/social/types'

const NOW = new Date('2027-01-08T09:00:00Z')
const LONG = 600_000
const days = (from: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => shiftDate(from, i))
const captionOf = (d: SocialPostDraft): string => d.variants[0].caption
const cardOf = (d: SocialPostDraft | null): ProductCard => {
  const card = d?.extra?.card
  if (!card) throw new Error('no card')
  return card
}

interface Row {
  date: string
  instagram: SocialPostDraft
  threads: SocialPostDraft
}

/** What the store would serve on that day when the owner never changes anything after `start`. */
const served = (start: PostExample, date: string): PostExample =>
  start === 'ex_year' && date > YEAR_POSTS_UNTIL ? 'ex_calendar' : start

async function run(start: PostExample, from: string, n: number): Promise<Row[]> {
  const rows: Row[] = []
  for (const date of days(from, n)) {
    const recent = rows.filter((r) => r.date >= repeatsFrom(date)).map((r) => cardOf(r.threads))
    const example = served(start, date)
    const [instagram, threads] = await Promise.all(
      (['instagram', 'threads'] as const).map((on) =>
        productPostDraft({ date, on, example, now: NOW, recent })
      )
    )
    if (!instagram || !threads) throw new Error(`no card on ${date}`)
    rows.push({ date, instagram, threads })
  }
  return rows
}

function checkRows(rows: readonly Row[]): void {
  for (const { date, instagram, threads } of rows) {
    const card = cardOf(instagram)
    expect(cardOf(threads), date).toEqual(card)
    expect(productProblems(instagram), date).toEqual([])
    expect(productProblems(threads), date).toEqual([])
    expect(instagram.extra).toMatchObject({
      kind: 'product',
      on: 'instagram',
      label: `product_${card.product}`,
    })
    expect(postLabel(instagram)).toBe(`product_${card.product}`)
    expect(instagram.status).toBe('pending')
    expect(instagram.cardImage).toContain(instagram.id)
    expect(instagram.variants.map((v) => v.platform)).toEqual(['instagram'])
    expect(threads.variants.map((v) => v.platform)).toEqual(['threads'])

    const everything = [card.title, ...card.lines, card.who, card.alt, captionOf(instagram)].join(
      ' '
    )
    expect(captionOf(instagram), date).toContain(`destinypal.com${PRODUCT_PATHS[card.product]}`)
    expect(captionOf(threads), date).not.toMatch(/destinypal|http/i)
    expect(threads.variants[0].hashtags).toEqual([])
    expect(instagram.variants[0].hashtags).toHaveLength(4)
    expect(captionOf(threads)).toMatch(/\bexample\b/i)
    expect(everything).not.toMatch(/[$€£]|\bcredits?\b/i)
    if (date > YEAR_POSTS_UNTIL) expect(everything, date).not.toContain('2027')
  }
  rows.forEach((row, i) => {
    for (const older of rows.slice(Math.max(0, i - NO_REPEAT_DAYS), i)) {
      const [a, b] = [cardOf(row.threads), cardOf(older.threads)]
      expect(a.title, `${older.date} and ${row.date}`).not.toBe(b.title)
      expect(a.lines.slice(0, 2)).not.toEqual(b.lines.slice(0, 2))
      if (a.product !== 'card') expect(a.who).not.toBe(b.who)
    }
  })
}

/** After how many days each joke in the big letters comes back, whatever month, day or number stands in it. */
function jokeGaps(rows: readonly Row[]): number[] {
  const told = new Map<string, number>()
  const gaps: number[] = []
  rows.forEach((row, i) => {
    if (solemnDay(row.date)) return
    const joke = jokeOf(cardOf(row.threads).title)
    const last = told.get(joke)
    if (last !== undefined) gaps.push(i - last)
    told.set(joke, i)
  })
  return gaps
}

const shown = (rows: readonly Row[], product: string): number =>
  rows.filter((r) => cardOf(r.threads).product === product).length

describe('sixty days ahead', () => {
  it(
    'as it starts: the 2027 card to 6 February, then the calendar card',
    async () => {
      const rows = await run('ex_year', '2027-01-09', 60)
      checkRows(rows)
      const before = rows.filter((r) => r.date <= YEAR_POSTS_UNTIL)
      const after = rows.filter((r) => r.date > YEAR_POSTS_UNTIL)
      expect(before).toHaveLength(29)
      expect(shown(before, 'calendar')).toBe(0)
      expect(shown(after, 'year')).toBe(0)
      // the card of the day only stands in when nobody new was found
      expect(shown(before, 'year')).toBeGreaterThanOrEqual(26)
      expect(shown(after, 'calendar')).toBeGreaterThanOrEqual(28)
      // 'May: me, me, me' and four days later 'July: me, me, me' is the same joke
      expect(Math.min(...jokeGaps(rows))).toBeGreaterThan(SAME_JOKE_DAYS)
    },
    LONG
  )

  it(
    'the couple card and the card of the day, sixty days each',
    async () => {
      const couples = await run('ex_couple', '2027-01-09', 60)
      checkRows(couples)
      expect(shown(couples, 'couple')).toBeGreaterThanOrEqual(56)
      // fewer jokes fit a score, so a few come back sooner
      expect(jokeGaps(couples).filter((gap) => gap <= SAME_JOKE_DAYS).length).toBeLessThan(8)
      const cards = await run('ex_card', '2027-01-09', 60)
      checkRows(cards)
      expect(shown(cards, 'card')).toBe(60)
    },
    LONG
  )
})

describe('one day', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('the same day makes the same card, whenever it runs', async () => {
    const one = (now: string) =>
      productPostDraft({
        date: '2027-01-12',
        on: 'threads',
        example: 'ex_couple',
        now: new Date(now),
      })
    const [a, b] = [await one('2027-01-10T01:00:00Z'), await one('2027-01-12T22:00:00Z')]
    expect(cardOf(a)).toEqual(cardOf(b))
    expect(a?.id).not.toBe(b?.id)
  })

  it(
    'a card of the last weeks is not made again',
    async () => {
      const input = { date: '2027-01-12', on: 'threads', now: NOW } as const
      for (const example of ['ex_couple', 'ex_card', 'ex_calendar'] as const) {
        const first = cardOf(await productPostDraft({ ...input, example }))
        const second = await productPostDraft({ ...input, example, recent: [first] })
        if (example === 'ex_card') {
          // one visitor, one card: shown a few days ago means there is nothing new to show
          expect(second).toBeNull()
        } else {
          expect(cardOf(second).title).not.toBe(first.title)
          expect(cardOf(second).lines).not.toEqual(first.lines)
        }
      }
    },
    LONG
  )

  it(
    'a solemn day gets the plain fact and a calm face, and is not left empty',
    async () => {
      const date = '2027-01-18'
      expect(solemnDay(date)).not.toBeNull()
      for (const example of ['ex_year', 'ex_calendar', 'ex_couple', 'ex_card'] as const) {
        const card = cardOf(await productPostDraft({ date, on: 'instagram', example, now: NOW }))
        expect(card.actors?.every((a) => a.face === 'calm')).toBe(true)
        expect(card.title).not.toMatch(/[!?]/)
      }
    },
    LONG
  )

  it('nothing when the lever says so or the switch is off', async () => {
    const input = { date: '2027-01-12', on: 'threads', now: NOW } as const
    expect(await productPostDraft({ ...input, example: 'ex_none' })).toBeNull()
    vi.stubEnv('SOCIAL_PRODUCT_POST', 'off')
    expect(await productPostDraft({ ...input, example: 'ex_couple' })).toBeNull()
    vi.stubEnv('SOCIAL_PRODUCT_POST', 'on')
    expect(await productPostDraft({ ...input, example: 'ex_couple' })).not.toBeNull()
  })

  it(
    'the 2027 card turns into the calendar card by itself after 6 February',
    async () => {
      const card = cardOf(
        await productPostDraft({
          date: '2027-02-07',
          on: 'instagram',
          example: 'ex_year',
          now: NOW,
        })
      )
      expect(card.product).toBe('calendar')
    },
    LONG
  )
})

describe('the check before a card goes out', () => {
  const made = async (): Promise<SocialPostDraft> => {
    const draft = await productPostDraft({
      date: '2027-02-10',
      on: 'instagram',
      example: 'ex_couple',
      now: NOW,
    })
    if (!draft) throw new Error('no draft')
    return draft
  }
  const withCard = (d: SocialPostDraft, patch: Partial<ProductCard>): SocialPostDraft => ({
    ...d,
    extra: { ...d.extra!, card: { ...cardOf(d), ...patch } },
  })

  it('finds money, a banned word, 2027, a missing "example" and letters that do not fit', async () => {
    const draft = await made()
    expect(productProblems(draft)).toEqual([])
    expect(productProblems(withCard(draft, { title: 'Only $5 today' }))).toContain(
      'speaks of money'
    )
    expect(productProblems(withCard(draft, { lines: ['The best days of 2027.'] }))).toContain(
      'speaks of 2027'
    )
    expect(productProblems(withCard(draft, { title: 'Comment YES and follow us!' }))).not.toEqual(
      []
    )
    expect(
      productProblems({
        ...draft,
        variants: [{ ...draft.variants[0], caption: 'Two birthdays, one number.' }],
      })
    ).toContain('the caption does not say "example"')
    expect(
      productProblems(withCard(draft, { lines: [`${'A very long sentence '.repeat(12)}.`] }))
    ).toContain('picture: a sentence is too long')
    expect(productProblems({ ...draft, extra: undefined })).toEqual(['no example card'])
  })
})
