// @vitest-environment node
/**
 * Four pillars vs an independent implementation (lunar-javascript EightChar, sect 1 = 子初換日).
 *
 * Guards ST-1 (late 子 hour), ST-2 (day boundary in the hour's solar frame), ST-3 (節 instant), ST-5 (tz
 * history, DST gaps/overlaps), ST-7 (1900-1939). See tests/helpers/pillarCrossCheck.ts for the conventions the
 * reference is fed and the only two allowed exception kinds.
 *
 * CI size: 300 seeded births + 14 named cases (~1 s of work). Nightly: XCHECK_SCALE=10 (3,000 births).
 */
import { describe, it, expect } from 'vitest'
import { calculateSajuData } from '@/lib/saju/saju'
import {
  buildSample,
  NAMED,
  reference,
  verdicts,
  type XBirth,
} from '../../helpers/pillarCrossCheck'

const NOW = new Date('2026-12-06T00:00:00Z') // pillars do not depend on now; pinned for determinism
const SCALE = Number(process.env.XCHECK_SCALE ?? 1)

function enginePillars(b: XBirth): string[] {
  const r = calculateSajuData(
    b.date,
    b.time,
    b.gender,
    'solar',
    b.tz,
    false,
    b.lon ?? undefined,
    NOW
  )
  return [r.yearPillar, r.monthPillar, r.dayPillar, r.timePillar].map(
    (p) => `${p.heavenlyStem.name}${p.earthlyBranch.name}`
  )
}

describe('four pillars — external cross-check (lunar-javascript, 子初換日)', () => {
  it('named audit cases match exactly (no exceptions)', () => {
    for (const b of NAMED) {
      const ref = reference(b).pillars.join(' ')
      expect(ref, `${b.id}: reference drifted from the pinned value`).toBe(b.expect)
      expect(
        enginePillars(b).join(' '),
        `${b.id} ${b.date} ${b.time} ${b.tz} ${b.note ?? ''}`
      ).toBe(b.expect)
    }
  })

  it(`seeded sample (scale ${SCALE}) has no unexplained mismatch`, () => {
    const sample = buildSample(SCALE).filter((b) => b.set !== 'R')
    const tally: Record<string, number> = {}
    const failures: string[] = []
    for (const b of sample) {
      const e = enginePillars(b)
      const ref = reference(b)
      for (const v of verdicts(b, e, ref)) {
        tally[v] = (tally[v] ?? 0) + 1
        if (v.startsWith('FAIL') && failures.length < 25)
          failures.push(
            `${v} ${b.id} ${b.date} ${b.time} ${b.tz} lon=${b.lon ?? 'zoneRef'} engine=${e.join(' ')} ref=${ref.pillars.join(' ')}`
          )
      }
    }
    expect(failures, JSON.stringify(tally)).toEqual([])
    // Allowed exceptions must stay rare: they are sub-minute input-resolution cases, not a rule escape hatch.
    const allowed = (tally['allowed:term-minute'] ?? 0) + (tally['allowed:shichen-rounding'] ?? 0)
    expect(allowed / sample.length, JSON.stringify(tally)).toBeLessThan(0.02)
  })
})
