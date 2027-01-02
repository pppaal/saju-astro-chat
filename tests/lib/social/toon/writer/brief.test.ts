// @vitest-environment node
// Facts, shelf and people of the comics, against the real ephemeris.
import { describe, expect, it, vi } from 'vitest'
import { tarotDeck } from '@/lib/tarot/data'
import {
  TOON_ANIMALS,
  TOON_FORMATS,
  TOON_LIMITS,
  TOON_SERIES,
  TOON_WHO,
} from '@/lib/social/toon/types'
import { SERIES_FRAMES, TOON_BIBLE } from '@/lib/social/toon/writer/bible'
import {
  MAJOR_CARDS,
  OPPOSITES,
  SECRET_FRIENDS,
  TEAMS,
  addDays,
  animalInCharge,
  animalOfYear,
  cardsOfDay,
  mercuryDates,
  moonPhases,
  moonStays,
  occurrenceOf,
  quietDay,
  solemnDay,
  toonBrief,
  toonFormatOf,
} from '@/lib/social/toon/writer/brief'
import {
  OWN_PAGES,
  factOf,
  igCaptionOf,
  oursOf,
  siteLine,
  toonTags,
} from '@/lib/social/toon/writer/captions'
import { TOON_EXAMPLES } from '@/lib/social/toon/writer/examples'
import { startersFor, toonSystemPrompt } from '@/lib/social/toon/writer/prompt'
import {
  JOKE_ENGINES,
  OWN_MOMENTS,
  PICK_QUESTIONS,
  QUIET_MOMENTS,
  SHARED_MOMENTS,
  TWELVE_THEMES,
} from '@/lib/social/toon/writer/shelf'
import { textHits } from '@/lib/social/toon/writer/textRules'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const days = (from: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => addDays(from, i))

describe('facts of the day', () => {
  it('knows the real Mercury dates (US Eastern time)', () => {
    expect(mercuryDates('2027-01-05')).toMatchObject({
      now: null,
      next: { from: '2027-02-09', to: '2027-03-03' },
    })
    expect(mercuryDates('2027-02-20').now).toMatchObject({ from: '2027-02-09' })
    expect(mercuryDates('2027-03-05').next).toMatchObject({ from: '2027-06-10', to: '2027-07-04' })
    expect(mercuryDates('2027-07-05').next).toMatchObject({ from: '2027-10-07', to: '2027-10-28' })
  })

  it('knows the Moon', () => {
    expect(moonPhases('2027-01-01', 30)).toEqual([
      { date: '2027-01-07', name: 'new Moon' },
      { date: '2027-01-15', name: 'half Moon, growing' },
      { date: '2027-01-22', name: 'full Moon' },
      { date: '2027-01-29', name: 'half Moon, shrinking' },
    ])
    const stays = moonStays('2027-01-05')
    expect(stays.map((s) => s.sign)).toEqual(['Sagittarius', 'Capricorn'])
    expect(stays[0].to).toBe(stays[1].from)
  })

  it('hands the house over at Lunar New Year in the US', () => {
    expect(animalInCharge('2027-02-05')).toEqual({
      animal: 'horse',
      next: { animal: 'goat', from: '2027-02-06' },
    })
    expect(animalInCharge('2027-02-06').animal).toBe('goat')
    expect(toonBrief('2027-01-05', 'animals')).toContain(
      'February 6, 2027 in the US (February 7 in Korea)'
    )
  })

  it('has the true pairs and years of the tradition', () => {
    for (const pairs of [OPPOSITES, TEAMS, SECRET_FRIENDS]) {
      expect(pairs.flat().sort()).toEqual([...TOON_ANIMALS].sort())
    }
    for (const [a, b] of OPPOSITES) {
      expect(Math.abs(TOON_ANIMALS.indexOf(a) - TOON_ANIMALS.indexOf(b))).toBe(6)
    }
    expect([1996, 2003, 1995, 1988, 1994].map(animalOfYear)).toEqual([
      'rat',
      'goat',
      'pig',
      'dragon',
      'dog',
    ])
  })

  it('names the 22 cards like our deck', () => {
    expect(MAJOR_CARDS.map((c) => c.name)).toEqual(tarotDeck.slice(0, 22).map((c) => c.name))
  })

  it('is quiet on solemn days', () => {
    expect(solemnDay('2027-01-18')).toContain('Martin Luther King')
    expect(solemnDay('2027-05-31')).toBe('Memorial Day')
    expect(solemnDay('2027-07-04')).toBeNull()
    expect(quietDay('2027-09-09')).toMatchObject({ date: '2027-09-11' })
    const brief = toonBrief('2027-05-31', 'tarot')
    expect(brief).toContain('Do not mention it')
    expect(brief).toContain('Death, the Tower and the Devil stay at home')
    for (const d of days('2027-01-01', 365)) {
      if (quietDay(d)) expect(cardsOfDay(d).some((c) => [13, 15, 16].includes(c))).toBe(false)
    }
  })

  it('never throws and never speaks about "today", all year', () => {
    for (const d of days('2027-01-01', 365)) {
      for (const s of TOON_SERIES) {
        const facts = toonBrief(d, s).split('\n').slice(1).join('\n')
        expect(facts.length).toBeGreaterThan(80)
        expect(facts).not.toMatch(/\btoday\b|undefined|null|NaN/)
      }
    }
  })
})

describe('kinds of comics', () => {
  it('more than half of all comics are strips; twelve only for animals, pick only for tarot', () => {
    const count: Record<string, number> = {}
    for (const d of days('2027-01-01', 240)) {
      for (const s of TOON_SERIES) {
        const f = toonFormatOf(d, s)
        count[f] = (count[f] ?? 0) + 1
        if (f === 'twelve') expect(s).toBe('animals')
        if (f === 'pick') expect(s).toBe('tarot')
      }
    }
    const share = count.strip / (240 * 3)
    expect(share).toBeGreaterThan(0.42)
    expect(share).toBeLessThan(0.62)
    expect(count.twelve).toBeGreaterThan(50)
    expect(count.pick).toBeGreaterThan(40)
  })
  it('never the same kind in all three series on one day', () => {
    for (const d of days('2027-01-01', 60)) {
      expect(new Set(TOON_SERIES.map((s) => toonFormatOf(d, s))).size).toBeGreaterThan(1)
    }
  })
  it('every day of a year has a story and a comic in which the reader finds herself', () => {
    const without: string[] = []
    for (const d of days('2027-01-09', 365)) {
      const kinds = TOON_SERIES.map((s) => toonFormatOf(d, s))
      expect(
        kinds.some((k) => k === 'twelve' || k === 'pick'),
        d
      ).toBe(true)
      if (!kinds.includes('strip')) without.push(d)
    }
    expect(without).toEqual(['2027-02-02', '2027-02-06'])
  })
  it('the animals are a list of twelve every day of the week before Lunar New Year', () => {
    for (const d of days('2027-01-30', 8)) expect(toonFormatOf(d, 'animals'), d).toBe('twelve')
    expect(
      days('2027-01-22', 8).filter((d) => toonFormatOf(d, 'animals') !== 'twelve')
    ).toHaveLength(4)
    expect(toonFormatOf('2027-02-08', 'animals')).toBe('strip')
  })
  it('counts every comic of a kind once, also through the week before Lunar New Year', () => {
    for (const s of TOON_SERIES) {
      const start = days('2027-01-09', 1)[0]
      const seen = { strip: 0, spot: 0, twelve: 0, pick: 0 }
      const from = { ...seen }
      for (const f of TOON_FORMATS) from[f] = occurrenceOf(start, s, f)
      for (const d of days(start, 450)) {
        for (const f of TOON_FORMATS) {
          expect(occurrenceOf(d, s, f) - from[f], `${d} ${s} ${f}`).toBe(seen[f])
        }
        seen[toonFormatOf(d, s)]++
      }
    }
  })
})

describe('the shelf', () => {
  it('is long enough and has no doubles', () => {
    for (const list of [
      SHARED_MOMENTS,
      TWELVE_THEMES,
      PICK_QUESTIONS,
      JOKE_ENGINES,
      ...Object.values(OWN_MOMENTS),
    ]) {
      expect(new Set(list).size).toBe(list.length)
    }
    for (const s of TOON_SERIES) {
      expect(SHARED_MOMENTS.length + OWN_MOMENTS[s].length).toBeGreaterThanOrEqual(90)
    }
  })

  it('holds nothing our own rules forbid', () => {
    const all = [
      ...SHARED_MOMENTS,
      ...TWELVE_THEMES,
      ...PICK_QUESTIONS,
      ...QUIET_MOMENTS,
      ...Object.values(OWN_MOMENTS).flat(),
    ]
    expect(all.flatMap((t) => textHits(t, { drawn: true }).map((h) => `${h}: ${t}`))).toEqual([])
    for (const q of PICK_QUESTIONS) expect(q.length).toBeLessThanOrEqual(TOON_LIMITS.pickQuestion)
  })

  it('gives no moment to the same series twice within three weeks', () => {
    for (const s of TOON_SERIES) {
      const last = new Map<string, number>()
      days('2027-01-01', 200).forEach((d, i) => {
        const f = toonFormatOf(d, s)
        for (const call of [0, 1]) {
          for (const line of startersFor(d, s, f, call)) {
            const moment = line.split(/ Way to turn it:| \(An everyday| Cards that have/)[0]
            const before = last.get(moment)
            if (before !== undefined && !QUIET_MOMENTS.includes(moment))
              expect(i - before, `${s} ${moment}`).toBeGreaterThanOrEqual(21)
            last.set(moment, i)
          }
        }
      })
      expect(last.size).toBeGreaterThan(90)
    }
  })

  it('never proposes the same way to turn a joke twice on one day', () => {
    for (const d of days('2027-01-01', 60)) {
      const ways = TOON_SERIES.flatMap((s) =>
        [0, 1, 2].flatMap((call) =>
          startersFor(d, s, 'strip', call).map((l) => l.split('turn it: ')[1])
        )
      )
      expect(ways).toHaveLength(18)
      expect(new Set(ways).size).toBe(18)
    }
    expect(startersFor('2027-01-01', 'sky', 'spot', 0).join()).not.toMatch(/HOURS LATER/)
  })

  it('gives the three series different everyday moments on one day', () => {
    for (const d of days('2027-01-01', 60)) {
      const shared = TOON_SERIES.filter((s) =>
        ['strip', 'spot'].includes(toonFormatOf(d, s))
      ).flatMap((s) =>
        [0, 1].map((call) => startersFor(d, s, 'strip', call)[1].split(' (An everyday')[0])
      )
      expect(new Set(shared).size).toBe(shared.length)
    }
  })
})

describe('people and texts around the comic', () => {
  it('has everybody in the bible, with lines that fit a bubble', () => {
    expect(Object.keys(TOON_BIBLE).sort()).toEqual([...TOON_WHO].sort())
    for (const p of Object.values(TOON_BIBLE)) {
      for (const s of p.sounds) {
        expect(s.length).toBeLessThanOrEqual(TOON_LIMITS.line)
        expect(textHits(s, { drawn: true })).toEqual([])
      }
    }
  })

  it('sends the animals to the Goat page until February 6, 2027, then to the calendar', () => {
    expect(siteLine('2027-02-06', 'animals')).toContain('destinypal.com/2027')
    expect(siteLine('2027-02-07', 'animals')).toContain('destinypal.com/calendar')
    for (const d of ['2027-01-05', '2027-03-01']) {
      for (const s of TOON_SERIES) {
        expect(OWN_PAGES).toContain(SERIES_FRAMES[s].page(d))
        for (const line of SERIES_FRAMES[s].siteLines(d)) {
          expect(textHits(line.replace('{page}', 'our page'))).toEqual([])
        }
      }
    }
  })

  const GOALS = ['goal_own', 'goal_year', 'goal_calendar'] as const

  it('points every series to the page of the month, and never to 2027 after February 6', () => {
    for (const s of TOON_SERIES) {
      expect(SERIES_FRAMES[s].page('2027-01-09', 'goal_year')).toBe('destinypal.com/2027')
      expect(SERIES_FRAMES[s].page('2027-02-06', 'goal_year')).toBe('destinypal.com/2027')
      expect(SERIES_FRAMES[s].page('2027-02-07', 'goal_year')).toBe('destinypal.com/calendar')
      expect(SERIES_FRAMES[s].page('2027-01-09', 'goal_calendar')).toBe('destinypal.com/calendar')
      expect(SERIES_FRAMES[s].page('2027-01-09', 'goal_own')).toBe(
        SERIES_FRAMES[s].page('2027-01-09')
      )
    }
    for (const d of days('2027-02-07', 120)) {
      for (const s of TOON_SERIES) {
        for (const goal of GOALS) expect(siteLine(d, s, goal), d).not.toMatch(/2027|goat/i)
      }
    }
  })

  it('has four different lines for every page, and nothing our rules forbid in them', () => {
    for (const d of ['2027-01-09', '2027-03-01']) {
      for (const s of TOON_SERIES) {
        for (const goal of GOALS) {
          const lines = SERIES_FRAMES[s].siteLines(d, goal)
          expect(new Set(lines).size).toBe(4)
          for (const line of lines) {
            expect(line.split('{page}')).toHaveLength(2)
            expect(textHits(line.replace('{page}', 'our page')), line).toEqual([])
            expect(line).not.toMatch(/\$|credits?\b|% off/i)
          }
        }
      }
      // no two series say the same on one day
      for (const goal of GOALS) {
        const said = days(d, 12).map((x) => TOON_SERIES.map((s) => siteLine(x, s, goal)))
        for (const row of said) expect(new Set(row).size).toBe(row.length)
      }
    }
    for (const s of TOON_SERIES) {
      for (const line of [...SERIES_FRAMES[s].subjects, SERIES_FRAMES[s].more]) {
        expect(textHits(line), line).toEqual([])
      }
    }
  })

  it('builds the caption in one order: what it is, the words, that more comes, our page', () => {
    const caption = igCaptionOf('Rule 12 is about the milk.', '2027-01-09', 'animals', 'goal_year')
    const lines = caption.split('\n')
    expect(lines).toHaveLength(5)
    expect(lines[0]).toMatch(/Chinese zodiac/)
    expect(lines[1]).toBe('Rule 12 is about the milk.')
    expect(lines[2]).toBe('')
    expect(lines[3]).toBe('A new comic about the twelve animals most days.')
    expect(lines[4]).toContain('destinypal.com/2027')
    for (const d of days('2027-01-09', 12)) {
      for (const s of TOON_SERIES) {
        for (const goal of GOALS) {
          const c = igCaptionOf('One line.', d, s, goal)
          expect(c.split('\n')[0]).toMatch(
            { tarot: /tarot/i, animals: /zodiac/i, sky: /astrology/i }[s]
          )
          expect(factOf(c)).toBe('One line.')
          expect(oursOf(c)).not.toContain('One line.')
          expect(c).not.toMatch(/follow|tag (?:a|your)|comment|share (?:this|it|with)/i)
        }
      }
    }
    // the captions of the first week have no line above the words
    expect(factOf('Rule 12.\n\nOne card a day: destinypal.com/tarot/daily')).toBe('Rule 12.')
    expect(factOf('Two lines.\nBoth are mine.\n\nOurs.')).toBe('Two lines.\nBoth are mine.')
  })

  it('gives three to five plain tags about the subject, never about comics', () => {
    for (const d of days('2027-01-01', 20)) {
      for (const e of TOON_EXAMPLES) {
        const tags = toonTags(e.script, d)
        expect(tags.length).toBeGreaterThanOrEqual(3)
        expect(tags.length).toBeLessThanOrEqual(5)
        expect(tags.join('')).toMatch(/^[a-z]+$/)
        expect(tags.join(' ')).not.toMatch(/comic|relatable/)
      }
    }
  })

  it('the instruction is the same every time and names everybody', () => {
    expect(toonSystemPrompt()).toBe(toonSystemPrompt())
    for (const w of TOON_WHO) expect(toonSystemPrompt()).toContain(`- ${w} (`)
    expect(toonSystemPrompt()).not.toMatch(/undefined|\[object/)
  })
})
