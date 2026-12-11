/**
 * Month cells keep the hour-window detail (v21 speed step).
 *
 * Month cells are cached without evidence. Before v21 that also dropped the few fields the
 * day sheet's hour rows need (window label, clock span, centre instant, hour stem/branch,
 * ten god), so every day tap ran a one-day build with evidence (cal3 perf: 72.8 ms a day).
 * Now stripEvidence keeps them, and the hour rows built from a month cell must equal the
 * ones built from a full-evidence day cell — so the UI can build every day sheet from the
 * month build.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'
import type { ActiveSignal } from '@/lib/calendar-engine/types'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar, stripEvidence } = await import('@/lib/calendar-engine/index')
const { buildHourCrossings } = await import('@/components/calendar/adapters/toHourCrossings')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

const NOW = new Date('2026-12-11T03:00:00Z')
const DATES = ['2026-12-01', '2026-12-09', '2026-12-20', '2026-12-31']

describeRealEphemeris('month cells keep the hour-window detail', () => {
  it('hour rows from a month cell equal the rows from a full-evidence day cell', async () => {
    const natal = await buildNatalContext({ ...SAMPLE_BIRTH, now: NOW })
    const loc = natal.astro.location
    const month = await buildCalendar(
      natal,
      { start: '2026-12-01T00:00:00.000Z', end: '2026-12-31T23:59:59.999Z', granularity: 'day' },
      { includeEvidence: false }
    )
    for (const date of DATES) {
      const [dayCell] = await buildCalendar(
        natal,
        { start: `${date}T00:00:00.000Z`, end: `${date}T23:59:59.999Z`, granularity: 'day' },
        { includeEvidence: true }
      )
      const monthCell = month.find((c) => c.datetime.slice(0, 10) === date)!
      const fromMonth = buildHourCrossings(monthCell, date, loc)
      const fromDay = buildHourCrossings(dayCell, date, loc)
      expect(fromMonth.length).toBeGreaterThan(0)
      expect(fromMonth).toEqual(fromDay)
      expect(fromMonth.every((r) => r.sibsin !== '' && /\d\d:\d\d/.test(r.whenEn))).toBe(true)
    }
  }, 60_000)

  it('only saju-hour signals keep detail; evidence.sibsin is not kept (patterns read it)', () => {
    const hour = {
      id: 'h',
      source: 'saju',
      kind: 'pillar-sibsin',
      name: '時柱',
      polarity: 1,
      layer: 'hourly',
      active: { start: '', peak: '', end: '' },
      weight: 0.4,
      evidence: {
        module: 'saju-hour',
        sibsin: '정재',
        detail: { hourStem: '甲', hourBranch: '子', windowLabel: '23:32–24:00 (자시)', other: 1 },
      },
    } as unknown as ActiveSignal
    const out = stripEvidence(hour)
    expect(out.evidence).toEqual({
      module: 'saju-hour',
      detail: {
        hourStem: '甲',
        hourBranch: '子',
        windowLabel: '23:32–24:00 (자시)',
        hourSibsin: '정재',
      },
    })
    const other = { ...hour, evidence: { ...hour.evidence, module: 'saju-pillar' }, layer: 'daily' }
    expect(stripEvidence(other as ActiveSignal).evidence).toEqual({
      module: 'saju-pillar',
      detail: {},
    })
  })
})
