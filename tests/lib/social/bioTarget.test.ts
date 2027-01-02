// @vitest-environment node
//
// What the link in our profiles opens (src/lib/social/bioTarget.ts), and every text that speaks of it:
// both must name the same page on every social day.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { bioBriefLineEn, bioLocation, bioTarget } from '@/lib/social/bioTarget'
import { inkCardFromQuery } from '@/lib/social/cardDesign/ink/request'
import { storyFramesForDate } from '@/lib/social/schedule'
import { addDays } from '@/lib/social/series'
import { buildStoryFrame } from '@/lib/social/stories'
import { SOCIAL_CATEGORIES, type SocialPostDraft } from '@/lib/social/types'
import { textProblem } from '@/lib/social/visualText'

const ON = {}
const OFF = { YEAR_REPORT_2027: 'off' }

afterEach(() => vi.unstubAllEnvs())

/** every social day from `first` to `last`, both included */
function days(first: string, last: string): string[] {
  const out: string[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) out.push(d)
  return out
}

describe('bioTarget', () => {
  it('names the 2027 page from Dec 26 to Feb 6 and the calendar on every other day', () => {
    const open = days('2026-12-01', '2027-03-31').filter((d) => bioTarget(d, ON).path === '/2027')
    expect(open).toEqual(days('2026-12-26', '2027-02-06'))
    for (const d of ['2026-12-25', '2027-02-07', '2027-12-26', '2030-01-01']) {
      expect(bioTarget(d, ON).path).toBe('/calendar')
    }
  })

  it('never names the 2027 page while it is switched off', () => {
    for (const d of days('2026-12-01', '2027-03-31')) {
      expect(bioTarget(d, OFF)).toEqual(bioTarget('2026-12-01', ON))
    }
  })

  it('follows the page of the month: the calendar on every day, otherwise the page of the day', () => {
    for (const d of days('2026-12-01', '2027-03-31')) {
      expect(bioTarget(d, ON, 'goal_calendar').path).toBe('/calendar')
      expect(bioTarget(d, ON, 'goal_year')).toEqual(bioTarget(d, ON))
      expect(bioBriefLineEn(d, ON, 'goal_calendar')).toContain('calendar')
    }
    expect(bioLocation('threads', '2027-01-10', ON, 'goal_calendar')).toBe(
      '/calendar?utm_source=threads&utm_medium=bio&utm_campaign=bio_cal'
    )
  })

  it('gives our own places the marks of GROWTH_MONTH.md', () => {
    for (const place of ['threads', 'instagram', 'tiktok', 'youtube']) {
      expect(bioLocation(place, '2026-12-25', ON)).toBe(
        `/calendar?utm_source=${place}&utm_medium=bio&utm_campaign=bio_cal`
      )
      expect(bioLocation(place, '2026-12-26', ON)).toBe(
        `/2027?utm_source=${place}&utm_medium=bio&utm_campaign=bio_y27`
      )
    }
    // typed with a capital letter, as phones do
    expect(bioLocation('Threads', '2026-12-25', ON)).toBe(
      '/calendar?utm_source=threads&utm_medium=bio&utm_campaign=bio_cal'
    )
  })
})

describe("the writer's brief", () => {
  it('names the page that the link opens, on every day of four months', () => {
    const pages = new Set<string>()
    for (const env of [ON, OFF]) {
      for (const d of days('2026-12-01', '2027-03-31')) {
        const line = bioBriefLineEn(d, env)
        const page = bioLocation('threads', d, env).split('?')[0]
        expect(line.split('\n'), d).toHaveLength(1)
        expect(/2027 preview/.test(line), d).toBe(page === '/2027')
        expect(/calendar/.test(line), d).toBe(page === '/calendar')
        pages.add(page)
      }
    }
    expect([...pages].sort()).toEqual(['/2027', '/calendar'])
  })
})

describe('the fixed words on our pictures', () => {
  /** every line we print about the profile link, and the pages where it is true */
  const TRUE_ON: Record<string, string[]> = {
    'Your day — link in bio': ['/calendar'],
    'Your 2027 — link in bio': ['/2027'],
    'Free reading — link in bio': ['/calendar', '/2027'],
  }

  const drawn = (url: string) =>
    (
      inkCardFromQuery(new URL(url, 'https://destinypal.com').searchParams).element.props as {
        spec: { cta: string; headline: string; body?: string }
      }
    ).spec

  const tarotDraft = (date: string): SocialPostDraft => ({
    id: 'card',
    date,
    locale: 'en',
    category: 'tarot',
    cardName: 'The Star',
    cardImage: '/api/social/card?v=tarot',
    isReversed: false,
    hook: 'A slow evening card.',
    variants: [{ platform: 'instagram', caption: 'A slow evening card.', hashtags: [] }],
    status: 'pending',
    createdAt: `${date}T09:00:00Z`,
    updatedAt: `${date}T09:00:00Z`,
    angle: 'A',
  })

  it.each([
    ['open', undefined],
    ['switched off', 'off'],
  ])('a story names the page of its day, 2027 page %s', (_name, flag) => {
    vi.stubEnv('YEAR_REPORT_2027', flag)
    const seen = new Set<string>()
    for (const date of days('2026-12-26', '2027-03-31')) {
      const page = bioTarget(date).path
      // the most stories a day can have, and the evening card on every day
      for (const frame of new Set([...storyFramesForDate(date, 3, true), 'tarot' as const])) {
        const b = buildStoryFrame(frame, {
          date,
          drafts: [tarotDraft(date)],
          markers: new Map(),
          last: true,
        })
        if (b.kind !== 'ready') continue
        const line = drawn(b.url).cta
        expect(TRUE_ON[line], `${date} ${frame}: "${line}"`).toContain(page)
        seen.add(`${frame}: ${line}`)
      }
    }
    expect([...seen].sort()).toEqual(
      flag
        ? [
            'countdown: Free reading — link in bio',
            'morning: Your day — link in bio',
            'tarot: Your day — link in bio',
          ]
        : [
            'countdown: Your 2027 — link in bio',
            'morning: Your 2027 — link in bio',
            'morning: Your day — link in bio',
            'tarot: Your 2027 — link in bio',
            'tarot: Your day — link in bio',
          ]
    )
  })

  it('the last carousel slide offers no card and no couple check: no page behind the link has one', () => {
    for (const v of SOCIAL_CATEGORIES) {
      const s = drawn(`/api/social/card?s=slide&k=cta&i=5&n=5&v=${v}`)
      expect(s.cta).toBe('Free reading — link in bio')
      expect([s.headline, s.body!].map((x) => textProblem(x))).toEqual([null, null])
      expect(`${s.headline} ${s.body}`).not.toMatch(/draw|pull|pick|one card|match|partner/i)
    }
  })
})
