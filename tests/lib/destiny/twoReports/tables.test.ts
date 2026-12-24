/** The tables themselves, without a birth: both languages everywhere, and no sentence in two places. */
import { describe, expect, it } from 'vitest'
import * as couple from '@/lib/destiny/twoReports/text/couple'
import * as coupleMore from '@/lib/destiny/twoReports/text/coupleMore'
import * as habits from '@/lib/destiny/twoReports/text/habits'
import * as later from '@/lib/destiny/twoReports/text/later'
import * as money from '@/lib/destiny/twoReports/text/money'
import * as monthRows from '@/lib/destiny/twoReports/text/monthRows'
import * as monthRowsMore from '@/lib/destiny/twoReports/text/monthRowsMore'
import * as parts from '@/lib/destiny/twoReports/text/parts'
import * as person from '@/lib/destiny/twoReports/text/person'
import * as personMore from '@/lib/destiny/twoReports/text/personMore'
import * as places from '@/lib/destiny/twoReports/text/places'
import * as young from '@/lib/destiny/twoReports/text/young'
import * as youngMore from '@/lib/destiny/twoReports/text/youngMore'
import * as year from '@/lib/destiny/twoReports/text/year'
import { NEVER, sentences } from './check'

const TABLES = {
  couple,
  coupleMore,
  habits,
  later,
  money,
  monthRows,
  monthRowsMore,
  parts,
  person,
  personMore,
  places,
  year,
  young,
  youngMore,
}

interface Line {
  where: string
  en: string
  ko: string
}
function linesOf(value: unknown, where: string, out: Line[] = []): Line[] {
  if (!value || typeof value !== 'object') return out
  const o = value as Record<string, unknown>
  if (typeof o.en === 'string' && typeof o.ko === 'string') out.push({ where, en: o.en, ko: o.ko })
  else for (const [k, v] of Object.entries(o)) linesOf(v, `${where}.${k}`, out)
  return out
}
const LINES = Object.entries(TABLES).flatMap(([name, table]) => linesOf(table, name))

type Reader = 'single' | 'with' | 'young'
/** Who can read a line at all. */
function readersOf(where: string): Reader[] {
  if (/^young|\.young\b|_YOUNG/.test(where)) return ['young']
  if (/^couple|\.with(?:\.|$)|_WITH|TOGETHER|NIGHT_OUT|\.together$/.test(where)) return ['with']
  if (
    /^places|\.single(?:\.|$)|_SINGLE|GO_SCENE|GO_OPEN|^personMore|person\.SEATS|\.reads$/.test(
      where
    )
  )
    return ['single']
  if (/^(?:monthRows|money|later)|\.adult\b|WORK_TEXT/.test(where)) return ['single', 'with']
  return ['single', 'with', 'young']
}
/** A row for a reader of 65 stands in the place of the ordinary one. */
const inPlaceOf = (x: string) => x.replace(/^later\.LATER_PLACES/, 'places.PLACES')
/** Can one reader get both lines? One reader has one place, and the scene replaces its first row. */
function meet(first: string, second: string): boolean {
  const [a, z] = [first, second].map(inPlaceOf)
  if (a === z && first !== second) return false
  // The month about somebody from before replaces the part about them.
  if (/^parts\.BEFORE/.test(a) && /^parts\.BEFORE/.test(z)) return false
  // One text for one, two or three heavy weeks; a later reader gets a row of later.ts or the other one.
  if (/HEAVY_REST/.test(a) || (/LATER_DO/.test(a) && /DO_ROWS/.test(z))) return false
  // One reader has one habit row; ".means" and ".on" are parts of a sentence.
  if (/^habits/.test(a) && /^habits/.test(z)) return false
  if (/\.(means|on)$/.test(a)) return false
  if (!readersOf(a).some((r) => readersOf(z).includes(r))) return false
  const [p, q] = [a, z].map((x) => /^places\.PLACES\.(\w+)\.(scene|rows)\.(\w+)\.(\w+)/.exec(x))
  if (p && q) {
    if (p[1] !== q[1]) return false
    if (p[2] === 'scene' && q[2] === 'scene') return false
    const row = p[2] === 'rows' ? p : q
    if (p[2] !== q[2] && row[4] === '0') return false
  }
  // One of the two wordings of a pair is read, never both.
  const pair = (x: string) => x.replace(/_MORE|More/g, '').replace(/\.\d+(?=\.\w+$)/, '')
  return a === z || pair(a) !== pair(z)
}

describe('text tables of the yearly report', () => {
  it('holds a few thousand lines', () => {
    expect(LINES.length).toBeGreaterThan(1500)
  })

  it.each(['en', 'ko'] as const)('has no empty line and no forbidden word (%s)', (lang) => {
    const bad = LINES.filter((l) => !l[lang].trim() || NEVER[lang].test(l[lang]))
    expect(bad.map((l) => `${l.where}: ${l[lang]}`)).toEqual([])
  })

  it('keeps the two languages apart', () => {
    expect(
      LINES.filter((l) => /[가-힣]/.test(l.en) || !/[가-힣]/.test(l.ko)).map((l) => l.where)
    ).toEqual([])
  })

  it('gives the heavy weeks words that carry out their order, and never two of them', () => {
    const texts = [
      ...Object.values(parts.HEAVY_POINT).flatMap((p) => [p.adult, p.young]),
      ...Object.values(parts.HEAVY_POINT_MORE),
    ]
    for (const { act, say } of texts) {
      for (const l of ['en', 'ko'] as const) {
        if (/".+"/.test(act[l])) expect(say, act[l]).toBeNull()
        if (say) expect(say[l]).toMatch(/^".+"$/)
      }
    }
  })

  it('names the last day of a stretch after "until", like the marks of the year', () => {
    const orders = [...monthRows.WAIT_ROWS, ...later.LATER_WAIT, ...young.YOUNG_WAIT]
    for (const { en, ko } of orders.map((row) => row.order)) {
      expect(en).not.toMatch(/until \{after\}/i)
      expect(ko).not.toContain('{after}까지')
    }
  })

  it('has the same blanks in both languages', () => {
    // "a Goat" and "양" are one blank; "the two" may stand for the seat in English.
    const blanks = (s: string, drop: RegExp) =>
      [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => (m[1] === 'anAnimal' ? 'animal' : m[1])))]
        .filter((x) => !drop.test(x))
        .sort()
        .join()
    const bad = LINES.filter((l) => {
      const drop = /and the two /.test(l.en) ? /^seat$/ : /^$/
      return blanks(l.en, drop) !== blanks(l.ko, drop)
    })
    expect(bad.map((l) => `${l.where}: ${l.en} / ${l.ko}`)).toEqual([])
  })

  it.each(['en', 'ko'] as const)('gives no reader the same sentence twice (%s)', (lang) => {
    const at = new Map<string, string[]>()
    for (const l of LINES)
      for (const s of new Set(sentences(l[lang].replace(/"([^"]*)"/g, '“$1”'))))
        if (s.length > 6) at.set(s, [...(at.get(s) ?? []), l.where])
    const twice = [...at].flatMap(([s, where]) =>
      where.flatMap((a, i) =>
        where
          .slice(i + 1)
          .filter((z) => meet(a, z))
          .map((z) => `${s} [${a}, ${z}]`)
      )
    )
    expect(twice).toEqual([])
  })
})
