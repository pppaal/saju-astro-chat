// @vitest-environment node
// The hand-checked first week: every comic goes through the same doors as a written one, on the day it is
// shown on Instagram and, for days 6 and 7, on the first two Threads days.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { toonLayoutProblems, toonPictureCount } from '@/lib/social/toon/stage'
import { STARTER } from '@/lib/social/toon/starter'
import type { StarterToon } from '@/lib/social/toon/starter'
import { TOON_SERIES } from '@/lib/social/toon/types'
import type { ToonFormat, ToonSeries } from '@/lib/social/toon/types'
import { toonPostProblems } from '@/lib/social/toon/pipeline/make'
import { toonRepeats } from '@/lib/social/toon/pipeline/repeat'
import type { RecentToon } from '@/lib/social/toon/pipeline/repeat'
import { toonProblems } from '@/lib/social/toon/writer'
import { altTextOf } from '@/lib/social/toon/writer/captions'
import { spokenLines } from '@/lib/social/toon/writer/readAloud'
import { dayMistakes, textHits, zodiacMistakes } from '@/lib/social/toon/writer/textRules'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const dateOf = (day: number) => `2027-01-${String(3 + day).padStart(2, '0')}`
const nameOf = (s: StarterToon) => `day ${s.day} ${s.series}: ${s.post.script.hook}`
const cases = STARTER.map((s) => [nameOf(s), s] as const)

/** The kinds of the approved first week, day 1 to 7. The later comics follow another plan (writer/brief.ts). */
const KINDS: Record<ToonSeries, readonly ToonFormat[]> = {
  tarot: ['strip', 'spot', 'strip', 'spot', 'strip', 'pick', 'strip'],
  animals: ['twelve', 'strip', 'spot', 'strip', 'twelve', 'strip', 'spot'],
  sky: ['strip', 'spot', 'strip', 'strip', 'strip', 'spot', 'strip'],
}

describe('the first week', () => {
  it('has one comic for each of the 7 days and 3 series, in the format of that slot', () => {
    expect(STARTER).toHaveLength(21)
    for (let day = 1; day <= 7; day++) {
      for (const series of TOON_SERIES) {
        const s = STARTER.filter((x) => x.day === day && x.series === series)
        expect(s, `day ${day} ${series}`).toHaveLength(1)
        expect(s[0].post.script.series).toBe(series)
        expect(s[0].post.script.format).toBe(KINDS[series][day - 1])
      }
    }
  })

  it.each(cases)(
    '%s passes the checks of the writer, the stage and the pipeline',
    async (_n, s) => {
      const date = dateOf(s.day)
      expect(toonProblems(s.post)).toEqual([])
      expect(toonLayoutProblems(s.post.script)).toEqual([])
      expect(await toonPostProblems(s.post, date)).toEqual([])
      expect(toonPictureCount(s.post.script)).toBeGreaterThan(0)
      expect(s.post.altText).toBe(altTextOf(s.post.script))
    }
  )

  it.each(cases)('%s says nothing wrong about its day or an animal', (_n, s) => {
    const dates = s.day > 5 ? [dateOf(s.day), dateOf(s.day - 5)] : [dateOf(s.day)]
    for (const date of dates) {
      for (const t of [s.post.script.hook, ...spokenLines(s.post.script)]) {
        expect(dayMistakes(t, date, s.series), t).toEqual([])
      }
    }
    for (const t of [s.post.igCaption, s.post.threadsText]) {
      expect(zodiacMistakes(t), t).toEqual([])
    }
    expect(textHits(s.post.threadsText)).toEqual([])
  })

  it('never repeats itself, in the order of either platform', () => {
    const orders = [
      [1, 2, 3, 4, 5, 6, 7],
      [6, 7, 1, 2, 3, 4, 5],
    ]
    for (const order of orders) {
      const seen: RecentToon[] = []
      for (const day of order) {
        for (const s of STARTER.filter((x) => x.day === day)) {
          expect(toonRepeats(s.post, seen), nameOf(s)).toBeNull()
          seen.push({ comic: nameOf(s), date: '', on: 'threads', series: s.series, post: s.post })
        }
      }
    }
  })

  it('pulls nothing in at run time', () => {
    const dir = `${process.cwd()}/src/lib/social/toon/starter`
    for (const f of readdirSync(dir)) {
      const from = [
        ...readFileSync(`${dir}/${f}`, 'utf8').matchAll(/^import (type )?.* from '(.+)'/gm),
      ]
      for (const [line, type, path] of from) {
        expect(type || path.startsWith('./'), `${f}: ${line}`).toBeTruthy()
      }
    }
  })
})
