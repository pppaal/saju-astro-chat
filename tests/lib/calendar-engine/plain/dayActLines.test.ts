/**
 * The lines of the thirteen kinds (dayActLines.ts): every line stands under one kind, belongs to it, names an
 * effect that kind can have, and enough of them are left on the strictest day.
 */
import { describe, it, expect } from 'vitest'
import { LINES, linesOf, type LineSet } from '@/lib/calendar-engine/plain/dayActLines'
import {
  ARGUES,
  KIND_EFFECTS,
  NOT_TOGETHER,
  SPEAKS_UP,
  effectOf,
  effectsOf,
  themeWhy,
  type ActPart,
  type ActRow,
} from '@/lib/calendar-engine/plain/dayActWords'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'

const NEEDS = 'open grown young early late start meet hard chore finish'.split(' ')
const SETS: readonly LineSet[] = ['do', 'good', 'best', 'leave']
const PARTS: readonly ActPart[] = ['week', 'free']
const KEYS = [...KIND_IDS, 'any'] as const
/** Never shown on a day to leave something: nothing speaks against them (dayKindRules rule 2). */
const NO_LEAVE = ['favor', 'travel', 'any']

/** Every row once, with where it stands. */
const all = KEYS.flatMap((kind) =>
  SETS.flatMap((set) =>
    (['both', 'week', 'free'] as const).flatMap((part) =>
      (LINES[kind][set]?.[part] ?? []).map((row) => ({ kind, set, part, row: row as ActRow }))
    )
  )
)
const texts = (kind: (typeof KEYS)[number], i: 0 | 1) =>
  all.filter((x) => x.kind === kind).map((x) => x.row[i])

describe('the lines of the kinds', () => {
  it('no line stands twice, in either language', () => {
    for (const i of [0, 1] as const) {
      const seen = all.map((x) => x.row[i])
      expect(seen.filter((t, n) => seen.indexOf(t) !== n)).toEqual([])
    }
  })

  it('a line carries only needs the picker knows and effects its kind can have', () => {
    for (const { kind, set, row } of all) {
      const known = kind === 'any' ? [] : effectsOf(kind, set === 'leave' ? 'leave' : 'do')
      for (const tag of row.slice(2))
        expect(NEEDS.includes(tag) || known.includes(tag), `${row[0]}: ${tag}`).toBe(true)
      expect(row.slice(2).filter((t) => known.includes(t)).length, row[0]).toBeLessThanOrEqual(1)
    }
  })

  it('every effect of a kind has its words, and every kind read from an element has lines for them', () => {
    for (const kind of Object.keys(KIND_EFFECTS) as KindId[])
      for (const side of ['do', 'leave'] as const) {
        const keys = effectsOf(kind, side)
        expect(keys.length, `${kind} ${side}`).toBeGreaterThanOrEqual(2)
        const rows = all.filter(
          (x) => x.kind === kind && (x.set === 'leave') === (side === 'leave')
        )
        for (const key of keys) {
          const { theme } = KIND_EFFECTS[kind]!
          expect(themeWhy(theme, side, key), `${kind} ${key}`).toHaveLength(2)
          expect(
            rows.some((x) => effectOf(kind, side, x.row) === key),
            `${kind} ${side} ${key}`
          ).toBe(true)
        }
      }
  })

  it('leaves enough lines on the strictest day, for a grown-up and under 19', () => {
    // A closed holiday with an animal against every sign, best hours in the middle of the day.
    const strict = NEEDS.filter((n) => n !== 'grown' && n !== 'young')
    for (const minor of [false, true])
      for (const kind of KEYS)
        for (const part of PARTS) {
          if (kind === 'work' && part === 'free') continue
          const left = (sets: readonly LineSet[], not: readonly string[]) =>
            sets
              .flatMap((s) => linesOf(kind, s, part))
              .filter((r) => !r.slice(2).some((t) => not.includes(t))).length
          const age = minor ? 'grown' : 'young'
          const at = `${kind} ${part} ${minor ? 'under 19' : ''}`
          if (kind !== 'any') {
            expect(left(['do'], [age]), at).toBeGreaterThanOrEqual(6)
            expect(left(['do'], [...strict, age]), at).toBeGreaterThanOrEqual(3)
          }
          if (kind !== 'rest') {
            expect(left(['good'], [age]), at).toBeGreaterThanOrEqual(2)
            expect(left(['best'], [age, 'late', 'early']), at).toBeGreaterThanOrEqual(1)
          }
          if (NO_LEAVE.includes(kind)) expect(LINES[kind].leave).toBeUndefined()
          else expect(left(['leave'], [...strict, age]), at).toBeGreaterThanOrEqual(4)
        }
  })

  it('work has no line on a day off, and rest none for a sun', () => {
    for (const set of SETS) expect(LINES.work[set]?.free ?? LINES.work[set]?.both).toBeUndefined()
    expect(LINES.rest.good ?? LINES.rest.best).toBeUndefined()
  })

  it('a line belongs to its kind: words that belong to another one stand nowhere else', () => {
    const only: [RegExp, RegExp, readonly string[]][] = [
      [/\btrips?\b|vacation/i, /여행/, ['travel']],
      [/paperwork|\bforms?\b|\bpapers\b/i, /서류|신청서/, ['paper']],
      [/homework(?! due)|\bclass\b.*\bhand\b/i, /숙제/, ['work', 'project']],
      [/\bgolf|workout|\bgym\b/i, /골프|운동(?!부)|헬스/, ['sport']],
      [/laundry|errands|\bchores?\b/i, /빨래|볼일|집안일/, ['chores', 'family']],
      [/\bboss\b|coworker|at work\b/i, /상사|동료|일터/, ['work']],
    ]
    for (const [en, ko, kinds] of only)
      for (const { kind, row } of all) {
        if (kinds.includes(kind)) continue
        expect(row[0], `${kind}`).not.toMatch(en)
        expect(row[1], `${kind}`).not.toMatch(ko)
      }
  })

  it('an English line fits one row of a phone, and says nothing the calendar never says', () => {
    // 41 letters is what the Today card of a 390 px phone holds in one row. A second row there pushes the
    // last week of the month off the first screen (e2e/calendar-plain-words.spec.ts).
    const long = all.map(({ row }) => row[0]).filter((en) => en.length > 41)
    expect(long).toEqual([])
    for (const { row } of all)
      expect(row[0]).not.toMatch(
        /\bagree|\bconfirm|\b(?:money|cash|wealth|income|invest\w*|health|sick|doctor|cure|heal\w*)\b|\bstreak|\bunlock/i
      )
  })

  it('asks for something a person can do that day, not for a feeling', () => {
    // The owner’s word for these: nobody does anything with them.
    const trite =
      /what they mean to you|“I like you”|never say|out loud, to the one|Be the one who (?:takes|gets)|love yourself|believe/i
    const triteKo = /소중|“좋아해”|늘 못 하던 말|앞장서는 사람이|모이게 만드는 사람이|믿으세요/
    for (const { row } of all) {
      expect(row[0]).not.toMatch(trite)
      expect(row[1]).not.toMatch(triteKo)
    }
  })

  it('under 19 no office, no driving, no golf, and before that no classroom', () => {
    for (const { row } of all) {
      const [en, ko, ...tags] = row
      if (
        /\bboss\b|coworker|at work|\bwork (?:message|email|chat)|golf|\bdrive\.|tee time|deadline on/i.test(
          en
        )
      )
        expect(tags, en).toContain('grown')
      if (/teacher|homework that|in class|for one class|group project|your class/i.test(en))
        expect(tags, en).toContain('young')
      if (/선생님|반 친구|조별 과제|동아리/.test(ko)) expect(tags, ko).toContain('young')
    }
  })

  it('names of pairs that argue are lines of the table', () => {
    const en = new Set(all.map((x) => x.row[0]))
    const both = new Set(all.flatMap((x) => [x.row[0], x.row[1]]))
    for (const [a, others] of Object.entries(NOT_TOGETHER))
      for (const x of [a, ...others]) expect(en.has(x), x).toBe(true)
    for (const x of Object.values(ARGUES).flat()) expect(both.has(x), x).toBe(true)
    expect(SPEAKS_UP.size).toBeGreaterThan(6)
    for (const x of SPEAKS_UP) expect([...texts('talk', 0), ...texts('talk', 1)]).toContain(x)
  })

  it('"cross a trip out" is nowhere: travel, favors and a sun without a kind have nothing to leave', () => {
    for (const kind of NO_LEAVE) expect(LINES[kind as KindId].leave).toBeUndefined()
  })
})
