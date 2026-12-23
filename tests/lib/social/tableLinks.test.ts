/**
 * The five ready lines about the table of twelve: on which days they run, that they stay plain, and
 * that they take the place of that day's usual link instead of adding one.
 */

import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { holidayNameEn } from '@/lib/social/holidays'
import { bannedHits, copySafetyHits } from '@/lib/social/publicTextRules'
import { activeSeries, seriesTopicFor } from '@/lib/social/series'
import {
  selfLinkTarget,
  selfLinkText,
  selfLinkTextProblems,
  selfLinkUrl,
} from '@/lib/social/selfLinkReply'
import { TABLE_LINKS, tableLinkFor } from '@/lib/social/tableLinks'
import { TABLE_PATH } from '@/lib/zodiacYear/paths'

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()

/** The day's first post as the machine makes it: the series draft of that date. */
function firstPostOf(date: string) {
  const topic = seriesTopicFor(date, 'y2027')
  expect(topic, date).not.toBeNull()
  return { date, category: 'zodiac' as const, series: topic!.series, seriesSlug: topic!.slug }
}

describe('the days', () => {
  it('are at most five, never two in one week, each once and in order', () => {
    const days = TABLE_LINKS.map((t) => t.date)
    expect(days.length).toBeLessThanOrEqual(5)
    expect([...new Set(days)].sort()).toEqual(days)
    for (let i = 1; i < days.length; i++) {
      const gap = (Date.parse(days[i]) - Date.parse(days[i - 1])) / 86_400_000
      expect(gap, `${days[i - 1]} to ${days[i]}`).toBeGreaterThanOrEqual(6)
    }
  })

  it('are Sundays or a holiday, inside the weeks when the year posts come first', () => {
    for (const { date } of TABLE_LINKS) {
      expect(weekday(date) === 0 || holidayNameEn(date) !== null, date).toBe(true)
      expect(activeSeries(date), date).toBe('y2027')
    }
  })

  it('say the right thing about the day', () => {
    // Lunar New Year 2027 is Saturday, February 6 in the US.
    const lny = '2027-02-06'
    expect(weekday(lny)).toBe(6)
    expect(tableLinkFor(lny)?.text).toMatch(/^Happy Lunar New Year\./)
    const before = TABLE_LINKS.filter((t) => /is on Saturday/.test(t.text)).map((t) => t.date)
    expect(before).toEqual(['2027-01-31'])
    expect(tableLinkFor('2027-02-07')).toBeNull()
    expect(tableLinkFor(undefined)).toBeNull()
  })
})

describe('the lines', () => {
  it('pass the same checks as every public line of ours, on the day itself', () => {
    for (const { date, text } of TABLE_LINKS) {
      const onHoliday = holidayNameEn(date) !== null
      expect(bannedHits(text), text).toEqual([])
      expect(copySafetyHits(text, { onHoliday }), text).toEqual([])
    }
  })

  it('ask nobody to answer, tag, follow or hurry, and name no two animals', () => {
    for (const { text } of TABLE_LINKS) {
      expect(text).not.toMatch(
        /\?|!|which one are you|comment|tag |follow|share|hurry|last chance|only today/i
      )
      expect(text).not.toMatch(
        /\b(?:rat|ox|tiger|rabbit|dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig)s?\b/i
      )
    }
  })
})

describe('the hook', () => {
  it('leads to the table on these days, with the line of the day and one address', () => {
    for (const { date, text } of TABLE_LINKS) {
      const target = selfLinkTarget(firstPostOf(date))
      expect(target).toEqual({ path: TABLE_PATH, campaign: 'y27_table', series: 'y2027' })
      const url = selfLinkUrl('zodiac', target)
      const line = selfLinkText('zodiac', date, target)
      expect(line).toBe(`${text} ${url}`)
      expect(line.length).toBeLessThanOrEqual(300)
      expect(selfLinkTextProblems(line, url)).toEqual([])
    }
  })

  it('leaves every other day, and every other kind of post, as it was', () => {
    const plain = selfLinkTarget(firstPostOf('2027-01-11'))
    expect(plain.path).toMatch(/^\/korean-zodiac\/[a-z]+$/)
    expect(plain.path).not.toBe(TABLE_PATH)
    const [{ date }] = TABLE_LINKS
    expect(selfLinkTarget({ date, category: 'tarot' }).path).toBe('/tarot/daily')
    expect(
      selfLinkTarget({ date, category: 'zodiac', series: 'week12', seriesSlug: 'all' }).path
    ).toBe('/fortune')
  })

  it('leads to a page that exists', () => {
    expect(existsSync(path.join(process.cwd(), 'src/app', TABLE_PATH, 'page.tsx'))).toBe(true)
  })
})
