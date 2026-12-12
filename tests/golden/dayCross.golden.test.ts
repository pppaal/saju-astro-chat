/**
 * Day cross v2 golden — 5 synthetic people x Dec 2026 + Jan 2027 (310 person-days).
 *
 * The reference rows (tests/golden/day-cross-golden.json) come from an independent
 * replica of the rule in cal3 cross-v2-spec §3 (Python, astronomy-engine for the exact
 * contacts), fed with the engine's grade. This test runs the real path the calendar uses:
 * buildCalendar (month cells, no evidence) attaches dayFacts, deriveLayeredScores grades,
 * reconcileCellOneLine sets the tone, dayCrossOfCell picks, renderDayCross words it.
 *
 * Per day: case, area, texture, sheet line and caption must match exactly; the clock times
 * in the Why panel may differ by up to 2 minutes (Swiss Ephemeris vs astronomy-engine and
 * minute rounding). On top, the spec's ship bars: no line points against the grade,
 * quiet at most 5%, at least 15 distinct line+caption per person-month, and the shown saju
 * side is an engine top-8 driver on at least 90% of saju days.
 *
 * Rule v23 (cal4 evidence plan §3): BOTH only when the sky contact is one of the day's top-8
 * signals, so the sentence never says 'both' while the card says nothing from astrology
 * counted. BOTH fell from ~45% to ~10% of days (the old 35-55% bar is gone), and with the
 * caption off the sheet (the 'Why this mark' card replaced it) the distinct-text bar is 15.
 * The reference rows that v23 changes were re-derived from the engine (see the JSON _about).
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeAll } from 'vitest'
import golden from './day-cross-golden.json'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { deriveLayeredScores } = await import('@/lib/calendar-engine/derivers/layeredScore')
const { reconcileCellOneLine } = await import('@/components/calendar/adapters/toDay')
const { dayCrossNatalOf, dayCrossOfCell } =
  await import('@/lib/calendar-engine/plain/dayCrossOfCell')
const { renderDayCross } = await import('@/lib/calendar-engine/plain/dayCrossWords')
const { resolveBirthTimeAnchor } = await import('@/lib/saju/birthTimeAnchor')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

type GoldenRow = (typeof golden.rows)[number]
interface Got {
  person: string
  date: string
  score: number
  tone: string
  case: string | null
  area: string | null
  texture: string | null
  line: string
  caption: string
  times: string[]
  sajuShown: boolean
  sajuDriver: boolean
  skyDriver: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')
const lastDom = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const clockTimes = (why: string[]) =>
  why.flatMap((w) =>
    [...w.matchAll(/(\d+):(\d+) (am|pm)/g)].map((m) => {
      const h = (Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)
      return `${pad(h)}:${m[2]}`
    })
  )

function birthOf(id: string) {
  const p = golden.people[id as keyof typeof golden.people] as Record<string, unknown>
  if (p.preview) return { ...SAMPLE_BIRTH }
  const anchor = resolveBirthTimeAnchor(p.birthTime as string | null, p.birthTime === null)
  return {
    birthDate: p.birthDate as string,
    birthTime: anchor.time,
    birthTimeUnknown: anchor.timeUnknown,
    gender: p.gender as 'male' | 'female',
    latitude: p.latitude as number,
    longitude: p.longitude as number,
    timeZone: p.timeZone as string,
    birthCityUnknown: false,
  }
}

const got = new Map<string, Got>()
/** v21 invariants on the real month cells (layer by real window length, time-unknown Moon). */
const cellIssues: string[] = []

describeRealEphemeris('day cross v2 golden (5 synthetic people x 2 months)', () => {
  beforeAll(async () => {
    for (const id of Object.keys(golden.people)) {
      const now = new Date((golden.people as Record<string, { now: string }>)[id].now)
      const natal = await buildNatalContext({ ...birthOf(id), now })
      const crossNatal = dayCrossNatalOf(natal)
      const tz = natal.astro.location.timeZone
      for (const ym of golden.months) {
        const [y, m] = ym.split('-').map(Number)
        const cells = await buildCalendar(
          natal,
          {
            start: `${ym}-01T00:00:00.000Z`,
            end: `${ym}-${pad(lastDom(y, m))}T23:59:59.999Z`,
            granularity: 'day',
          },
          { includeEvidence: false }
        )
        const layered = deriveLayeredScores(cells)
        const timeUnknown = natal.saju.timeUnknown === true
        for (const c of cells) {
          for (const s of c.signals) {
            const tag = `${id} ${c.datetime.slice(0, 10)} ${s.id}`
            if (s.id.startsWith('astro.transit.')) {
              const [planet, point] = s.id.slice('astro.transit.'.length).split('|')
              if ((s.layer === 'daily') !== (planet === 'Moon')) cellIssues.push(`layer ${tag}`)
              if (timeUnknown && point === 'Moon') cellIssues.push(`natal Moon ${tag}`)
            }
            // Time unknown: no eclipse, progression, solar arc or lunar return on the natal Moon
            // (month cells carry no evidence, so read the signal id: astro.eclipse.<date>.<point>,
            // astro.progression.<planet>.<month>.<aspect>.<point>, astro.solar-arc.<arc>.<natal>...).
            if (timeUnknown && s.source === 'astro') {
              const parts = s.id.split('.')
              const moonTarget =
                (s.kind === 'eclipse' && parts.at(-1) === 'Moon') ||
                (s.kind === 'progression' && parts.at(-1) === 'Moon') ||
                (s.kind === 'solar-arc' && (parts[2] === 'Moon' || parts[3] === 'Moon')) ||
                s.kind === 'progressed-moon' ||
                s.kind === 'lunar-return'
              if (moonTarget) cellIssues.push(`natal Moon ${s.kind} ${tag}`)
            }
            if (s.id.startsWith('astro.arabic-part.')) {
              const planet = s.id.split('.')[3]
              if ((s.layer === 'daily') !== (planet === 'Moon')) cellIssues.push(`lot ${tag}`)
            }
            if (s.kind === 'zodiacal-releasing' && s.layer === 'daily') cellIssues.push(`zr ${tag}`)
            if (s.kind === 'moon-phase' && s.polarity !== 0) cellIssues.push(`phase ${tag}`)
          }
        }
        for (const c of cells) {
          const date = c.datetime.slice(0, 10)
          const score = layered.daily.get(date)?.score ?? 50
          const tone = reconcileCellOneLine(c, score).dayTone.tone
          const x = dayCrossOfCell(c, crossNatal, layered.rates, tone, score)
          const r = x ? renderDayCross(x, 'en', { timeZone: tz }) : null
          got.set(`${id}|${date}`, {
            person: id,
            date,
            score,
            tone,
            case: x?.case ?? null,
            area: x?.area ?? null,
            texture: x?.texture ?? null,
            line: r?.line ?? '',
            caption: r?.caption ?? '',
            times: r ? clockTimes(r.why) : [],
            sajuShown: !!x?.saju,
            sajuDriver: x?.saju?.driverRank != null,
            skyDriver: x?.sky?.driverRank != null,
          })
        }
      }
    }
  }, 240_000)

  it('covers every reference day', () => {
    expect(got.size).toBe(golden.rows.length)
    for (const row of golden.rows) expect(got.has(`${row.person}|${row.date}`)).toBe(true)
  })

  it('only Moon transits and Moon lot contacts are daily; no ZR day layer; phases carry no sign; no natal-Moon signal when the birth time is unknown', () => {
    expect(cellIssues).toEqual([])
  })

  it('grade and tone are the ones the reference was fed', () => {
    const diffs: string[] = []
    for (const row of golden.rows) {
      const g = got.get(`${row.person}|${row.date}`)!
      if (g.score !== row.score || g.tone !== row.tone)
        diffs.push(`${row.person} ${row.date}: ${g.score}/${g.tone} vs ${row.score}/${row.tone}`)
    }
    expect(diffs).toEqual([])
  })

  it('case, area, texture, sheet line and caption match the reference on every day', () => {
    const diffs: string[] = []
    const keys: Array<keyof GoldenRow & keyof Got> = ['case', 'area', 'texture', 'line', 'caption']
    for (const row of golden.rows) {
      const g = got.get(`${row.person}|${row.date}`)!
      for (const k of keys) {
        if (g[k] !== row[k]) diffs.push(`${row.person} ${row.date} ${k}: ${g[k]} vs ${row[k]}`)
      }
    }
    expect(diffs.slice(0, 10)).toEqual([])
  })

  it('exact times in the Why panel are within 2 minutes of the reference', () => {
    const diffs: string[] = []
    for (const row of golden.rows) {
      const g = got.get(`${row.person}|${row.date}`)!
      if (g.times.length !== row.times.length) {
        diffs.push(`${row.person} ${row.date}: ${g.times} vs ${row.times}`)
        continue
      }
      g.times.forEach((t, i) => {
        const d = Math.abs(toMinutes(t) - toMinutes(row.times[i]))
        if (Math.min(d, 1440 - d) > 2)
          diffs.push(`${row.person} ${row.date}: ${t} vs ${row.times[i]}`)
      })
    }
    expect(diffs).toEqual([])
  })

  describe('ship bars (cross-v2-spec §3.6, §6)', () => {
    const all = () => [...got.values()]

    it('never points against the grade', () => {
      const bad = all().filter(
        (g) =>
          (g.tone === 'positive' && (g.texture === '-' || g.texture === 'mix')) ||
          (g.tone === 'caution' && (g.texture === '+' || g.texture === 'mix')) ||
          (g.tone === 'mixed' && g.score >= 50 && g.texture === '-') ||
          (g.tone === 'mixed' && g.score < 50 && g.texture === '+')
      )
      expect(bad.map((g) => `${g.person} ${g.date}`)).toEqual([])
    })

    it('says both only when the astrology side counted in the grade; quiet at most 5%', () => {
      const n = all().length
      const both = all().filter((g) => g.case === 'both')
      const quiet = all().filter((g) => g.case === 'quiet').length
      expect(both.length).toBeGreaterThan(0)
      expect(both.filter((g) => !g.skyDriver).map((g) => `${g.person} ${g.date}`)).toEqual([])
      expect(quiet / n).toBeLessThanOrEqual(0.05)
    })

    it('at least 15 distinct line+caption per person-month', () => {
      const by = new Map<string, Set<string>>()
      for (const g of all()) {
        const k = `${g.person}|${g.date.slice(0, 7)}`
        const s = by.get(k) ?? new Set<string>()
        s.add(`${g.line}|${g.caption}`)
        by.set(k, s)
      }
      for (const [k, s] of by) expect(s.size, k).toBeGreaterThanOrEqual(15)
    })

    it('the shown saju side is an engine top-8 driver on at least 90% of saju days', () => {
      const saju = all().filter((g) => g.sajuShown)
      const driver = saju.filter((g) => g.sajuDriver).length
      expect(driver / saju.length).toBeGreaterThanOrEqual(0.9)
    })
  })
})
