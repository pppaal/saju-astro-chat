/**
 * One clock (LEAN+ review): the viewer's timezone never moves the destiny context's date basis.
 *
 * Case A (Seoul birth) seen from Los Angeles at the pinned instant 2026-12-07T03:00Z — Seoul
 * 12:00 on 12-07, LA 19:00 on 12-06 — eight minutes after 大雪 (Sun 255°, 2026-12-07T02:52Z),
 * which opens the 庚子 month. The # Today header claims Seoul dates, so every dated row must be
 * the Seoul reading of that instant:
 *  - today = 2026-12-07 and the monthly pillar is 庚子 from 2026-12-07, not 己亥;
 *  - every astro row (snapshot, exact windows, stations, eclipses) is byte-identical to the
 *    same instant seen by a Seoul viewer;
 *  - the viewer's own date is printed beside it, and DAILY starts at that earlier date; the
 *    (today)/(tomorrow) tags follow the viewer's date (H4), so "today?" from LA finds 12-06.
 *    The other relative markers follow it too (H4 follow-up): the month that began on the Seoul
 *    date 12-07 (the LA viewer's tomorrow) prints no "(began today)", and the transit Moon row is
 *    labelled with the date it was measured on instead of "(today)". The today's-planets line (V2) is
 *    the viewer's own today too: LA reads the 12-06 sky, Seoul the 12-07 sky.
 *
 * @vitest-environment node
 */
import '../helpers/rulesForm'
import { describe, it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const gates = await import('./lib/gates')
const sky = await import('./lib/sky')
const { CASES, PINNED_NOW } = await import('./lib/cases')
const { parseDestiny } = await import('./lib/parseLeanPlus')
const { wholeDaily } = await import('../helpers/wholeContext')

const run = gates.LEAN_PLUS_DESTINY ? describeRealEphemeris : describe.skip

async function build(userTimezone: string, tag: string) {
  const { ensureCounselorContext } = await import('@/lib/destiny/counselorContextCache')
  const body = { ...CASES.destiny.A_seoul_known.body, userTimezone }
  const r = await ensureCounselorContext(
    body,
    `acc-mixed-${tag}`,
    'en',
    { saju: true, astro: true },
    PINNED_NOW
  )
  // The rows a question calls for (day by day, planet lines) are read back in place.
  return { ...r, dailyContext: wholeDaily({ ...r, daily: r.dailyContext }) }
}

/**
 * The daily block without what legitimately follows the viewer: the header, the DAILY count, the
 * extra 12-06 row, the (today)/(tomorrow) tags (H4 — they mark the viewer's date), the monthly
 * "(began today)" marker, the transit Moon row's "(today)"/date label (H4 follow-up), the reasons
 * on a DAILY verdict (chat10: printed on the viewer's today/tomorrow rows only) and the
 * today's-planets line, which reads the viewer's own today.
 */
const withoutViewer = (daily: string) =>
  daily
    .split('\n')
    .filter(
      (l) =>
        !l.startsWith('# Today:') &&
        !l.startsWith('## DAILY (') &&
        !l.startsWith('2026-12-06 Sun ') &&
        !l.startsWith("today's planets (") &&
        // the glance's next-days line follows the DAILY rows from the viewer's date
        !l.startsWith('next ')
    )
    .map((l) => l.replace(/^(\d{4}-\d{2}-\d{2} \w{3}) \((?:today|tomorrow)\) /, '$1 '))
    // a DAILY verdict's reasons ride on the viewer's today/tomorrow rows, like the tags (chat10)
    .map((l) =>
      /^\d{4}-\d{2}-\d{2} \w{3} /.test(l)
        ? l.replace(
            / \[(\w+)(?:: [^\]]*?)?(; weak for new starts|: weak for new starts)?\]/,
            (_, tone, weak) => (weak ? ` [${tone}: weak for new starts]` : ` [${tone}]`)
          )
        : l
    )
    .map((l) => (l.startsWith('Monthly ') ? l.replace(' (began today)', '') : l))
    .map((l) => l.replace(/^(  Moon\(t\) .*) \((?:today|\d{4}-\d{2}-\d{2})\)$/, '$1'))
    .join('\n')

run('one clock: Seoul birth seen from Los Angeles near 大雪', () => {
  it('the pinned instant is just after 大雪 in both zones', () => {
    // 大雪 = Sun at 255°; the Sun is past it at the pinned instant, not 8 minutes earlier.
    const sunAt = (ms: number) => sky.lonAt('Sun', ms)
    expect(sky.signedArc(sunAt(PINNED_NOW.getTime()), 255)).toBeGreaterThan(0)
    expect(sky.signedArc(sunAt(PINNED_NOW.getTime() - 9 * 60_000), 255)).toBeLessThan(0)
    expect(sky.ymdIn(PINNED_NOW.getTime(), 'Asia/Seoul')).toBe('2026-12-07')
    expect(sky.ymdIn(PINNED_NOW.getTime(), 'America/Los_Angeles')).toBe('2026-12-06')
  })

  it('header, monthly pillar and DAILY use the Seoul date; the LA date is printed beside it', async () => {
    const la = await build('America/Los_Angeles', 'la')
    const d = parseDestiny(la.stableContext, la.dailyContext)
    expect(d.header).toBe(
      "# Today: 2026-12-07 (dates: Asia/Seoul) · viewer's local date: 2026-12-06 (America/Los_Angeles)"
    )
    expect(d.today).toBe('2026-12-07')
    expect(d.viewer).toEqual({ ymd: '2026-12-06', tz: 'America/Los_Angeles' })
    expect(d.monthly?.pillar).toBe('庚子')
    expect(d.monthly?.from).toBe('2026-12-07')
    // 12-07 is the LA viewer's tomorrow — the date stays, the relative marker does not.
    expect(d.monthly?.beganToday).toBe(false)
    expect(d.daily.length).toBe(15)
    expect(d.daily[0]).toMatchObject({ ymd: '2026-12-06', today: true, tomorrow: false })
    expect(d.daily[1]).toMatchObject({ ymd: '2026-12-07', today: false, tomorrow: true })
    expect(d.daily.at(-1)?.ymd).toBe('2026-12-20')
  })

  it('every other row equals the same instant seen from Seoul (no stale astro rows)', async () => {
    const la = await build('America/Los_Angeles', 'la')
    const seoul = await build('Asia/Seoul', 'seoul')
    expect(seoul.dailyContext).toContain('# Today: 2026-12-07 (dates: Asia/Seoul)\n')
    expect(seoul.dailyContext).not.toContain("viewer's")
    expect(la.dailyContext).toMatch(/^today's planets \(2026-12-06\): /m)
    expect(seoul.dailyContext).toMatch(/^today's planets \(2026-12-07\): /m)
    expect(withoutViewer(la.dailyContext)).toBe(withoutViewer(seoul.dailyContext))
    expect(la.stableContext).toBe(seoul.stableContext)
  })
})
