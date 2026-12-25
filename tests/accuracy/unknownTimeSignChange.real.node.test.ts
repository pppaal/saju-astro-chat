/**
 * Unknown birth time — a planet that changes sign during the birth day is named with both signs
 * (calc fix 2). The noon chart used to state one sign as a fact: "Sun Taurus" for a birth on
 * 1964-04-20 in Berlin, where the Sun was still in Aries until 02:28.
 *
 * Reference: Skyfield + JPL DE421, apparent ecliptic longitude of date, signs at 00:00 and 23:59 of
 * the birth place's day and the first minute in the new sign. No Swiss Ephemeris, no engine code.
 * Synthetic births. A known birth time must not change at all.
 *
 * @vitest-environment node
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

vi.mock('next/navigation', () => ({
  usePathname: () => '/integrated-report',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { collectAstroFacts } = await import('@/lib/destiny/astroFacts')
const { buildDestinyContext } = await import('@/lib/destiny/counselorContext')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { deriveLifetimeFlow } = await import('@/lib/calendar-engine/derivers/lifetimeFlow')
const { buildPlainMonth } = await import('@/lib/calendar-engine/plain/buildPlainMonth')
const { plainNatalOf } = await import('@/app/calendar/plainMonthServer')
const { buildReportContext } = await import('@/app/(main)/integrated-report/buildReportContext')
const { buildCrossRows, natalToReportData } = await import('@/components/report/integrated/adapter')
const { ReportView } = await import('@/components/report/paper/ReportView')
const { ToastProvider } = await import('@/components/ui/Toast')
const { I18nProvider } = await import('@/i18n/I18nProvider')
const { CoupleWheel } = await import('@/app/compatibility/counselor/CoupleWheel')
const { generateChartSummary } = await import('@/lib/report/local-report-generator')
const { buildYearReportFacts } = await import('@/lib/destiny/yearReport/facts')
const { formatYearReportFacts } = await import('@/lib/destiny/yearReport/format')
const { signsAroundNoon } = await import('@/lib/astrology/unknownTimeSign')

const NOW = new Date('2026-12-23T12:00:00Z')

type Change = [from: string, to: string, at: string]
const DE421: Array<[string, string, number, number, Record<string, Change>]> = [
  ['1964-04-20', 'Europe/Berlin', 52.52, 13.405, { Sun: ['Aries', 'Taurus', '02:28'] }],
  [
    '1989-05-20',
    'Pacific/Honolulu',
    21.3069,
    -157.8583,
    { Sun: ['Taurus', 'Gemini', '15:54'], Moon: ['Scorpio', 'Sagittarius', '08:52'] },
  ],
  [
    '1989-08-03',
    'America/Los_Angeles',
    34.0522,
    -118.2437,
    { Moon: ['Leo', 'Virgo', '00:19'], Mars: ['Leo', 'Virgo', '06:36'] },
  ],
  ['1970-11-13', 'Europe/Berlin', 52.52, 13.405, { Mercury: ['Scorpio', 'Sagittarius', '02:17'] }],
  [
    '1956-11-19',
    'Australia/Sydney',
    -33.8688,
    151.2093,
    { Mercury: ['Scorpio', 'Sagittarius', '07:42'] },
  ],
  [
    '1994-02-19',
    'Asia/Seoul',
    37.566,
    126.9784,
    { Sun: ['Aquarius', 'Pisces', '06:22'], Moon: ['Taurus', 'Gemini', '03:06'] },
  ],
  [
    '1980-04-15',
    'Australia/Sydney',
    -33.8688,
    151.2093,
    { Moon: ['Aries', 'Taurus', '21:11'], Mercury: ['Pisces', 'Aries', '01:59'] },
  ],
  ['1979-03-29', 'Asia/Seoul', 37.566, 126.9784, { Venus: ['Aquarius', 'Pisces', '12:18'] }],
  ['1975-02-23', 'Asia/Seoul', 37.566, 126.9784, { Venus: ['Pisces', 'Aries', '18:53'] }],
  [
    '1951-01-20',
    'America/New_York',
    40.7128,
    -74.006,
    { Sun: ['Capricorn', 'Aquarius', '15:52'], Moon: ['Gemini', 'Cancer', '08:06'] },
  ],
  ['1959-10-21', 'Europe/Berlin', 52.52, 13.405, { Mars: ['Libra', 'Scorpio', '10:41'] }],
  ['1997-08-29', 'Asia/Seoul', 37.566, 126.9784, {}],
  ['1982-03-17', 'Australia/Sydney', -33.8688, 151.2093, {}],
  ['1990-11-03', 'America/New_York', 40.7128, -74.006, {}],
]

const BERLIN = { latitude: 52.52, longitude: 13.405 }
const TZ = 'Europe/Berlin'
const DATE = '1964-04-20'
const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')

/** The words of the full report, folded parts too, as /integrated-report draws them. */
const reportText = (ctx: Record<string, unknown>, lang: 'en' | 'ko') => {
  const data = natalToReportData(ctx, lang, NOW)
  const view = React.createElement(ReportView, {
    data,
    cross: buildCrossRows(ctx, lang, NOW),
    lang,
    query: '',
  })
  return text(
    renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: lang } as never,
        React.createElement(ToastProvider, null as never, view)
      )
    )
  ).replace(/\u2060/g, '')
}

const factsOf = (birthDate: string, timezone: string, latitude: number, longitude: number) =>
  collectAstroFacts(
    { birthDate, birthTime: '', timezone, latitude, longitude, birthTimeUnknown: true },
    NOW
  )

beforeAll(() => {
  vi.useRealTimers()
})

describeRealEphemeris('unknown birth time — signs that change during the birth day', () => {
  it('finds the same changes and minutes as DE421', async () => {
    for (const [date, tz, lat, lon, want] of DE421) {
      const f = await factsOf(date, tz, lat, lon)
      const got = f!.natal.signChanges ?? {}
      expect(Object.keys(got).sort(), date).toEqual(Object.keys(want).sort())
      for (const [name, [from, to, at]] of Object.entries(want)) {
        expect(got[name], `${date} ${name}`).toMatchObject({ from, to })
        expect(Math.abs(minutes(got[name].at) - minutes(at)), `${date} ${name}`).toBeLessThan(2)
      }
      // The browser-side estimate (compatibility pop-up) agrees: only longitude and speed at noon.
      for (const p of f!._chart.planets) {
        if (!['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'].includes(p.name)) continue
        const est = signsAroundNoon(p.longitude, p.speed)
        const w = want[p.name]
        expect(est, `${date} ${p.name}`).toEqual(w ? { from: w[0], to: w[1] } : null)
      }
    }
  })

  it('a known birth time carries no change field', async () => {
    const f = await collectAstroFacts(
      { birthDate: DATE, birthTime: '02:00', timezone: TZ, ...BERLIN },
      NOW
    )
    expect('signChanges' in f!.natal).toBe(false)
    expect(f!.natal.planets.find((p) => p.name === 'Sun')!.sign).toBe('Aries')
  })

  it('counselor context: both signs with the time, no dignity picked from the noon sign', async () => {
    const birth = {
      birthDate: DATE,
      birthTime: '',
      birthTimeUnknown: true,
      gender: 'female' as const,
      timezone: TZ,
      ...BERLIN,
    }
    const src = { saju: false, astro: true }
    const en = (await buildDestinyContext(birth, NOW, 'en', undefined, src)).stable
    expect(en).toMatch(
      /^ {2}Sun~ Aries or Taurus \(entered Taurus about 02:2\d on the birth day; depends on the birth time\)$/m
    )
    expect(en).not.toMatch(/^ {2}Sun Taurus/m)
    expect(en).toMatch(/^ {2}Venus Gemini/m) // did not change that day
    const ko = (await buildDestinyContext(birth, NOW, 'ko', undefined, src)).stable
    expect(ko).toMatch(
      /^ {2}태양~ 양 또는 황소 \(출생일 02:2\d쯤 황소로 넘어감; 출생시각에 달림\)$/m
    )
  })

  // Independent times: Lilith from Meeus' mean lunar apogee (09:26), the True Node from the DE421
  // lunar orbit (11:15). The South Node is the point opposite, so it changes at the same minute.
  it('Lilith, Chiron and the lunar nodes: both signs in the counselor context and the full report', async () => {
    const birth = {
      birthDate: '1952-03-28',
      birthTime: '',
      birthTimeUnknown: true,
      gender: 'female' as const,
      timezone: TZ,
      ...BERLIN,
    }
    const src = { saju: false, astro: true }
    const en = (await buildDestinyContext(birth, NOW, 'en', undefined, src)).stable
    expect(en).toMatch(/^ {2}True Node~ Pisces or Aquarius \(entered Aquarius about 11:1\d /m)
    expect(en).toMatch(
      /^ {2}points: Chiron \w+ · Lilith Cancer or Leo \(changed about 09:2\d on the birth day\) · South Node Virgo or Leo \(changed about 11:1\d on the birth day\)$/m
    )
    const ko = (await buildDestinyContext(birth, NOW, 'ko', undefined, src)).stable
    expect(ko).toMatch(/릴리스 게 또는 사자 \(출생일 09:2\d쯤 넘어감\) · 남교점 처녀 또는 사자 \(/)

    const chiron = await factsOf('1951-06-18', TZ, 52.52, 13.405)
    expect(chiron!.natal.signChanges).toMatchObject({
      Chiron: { from: 'Capricorn', to: 'Sagittarius' },
    })

    const ctx = (await buildReportContext({
      ...birth,
      birthTime: '12:00',
      timeZone: TZ,
      now: NOW,
    })) as unknown as Record<string, unknown>
    ctx.input = { ...(ctx.input as object), birthTimeUnknown: true, name: 'X', timeZone: TZ }
    const data = natalToReportData(ctx, 'en', NOW)
    expect(data.astro.extraPoints.find((p) => p.name === 'Lilith')!.signs).toMatchObject({
      from: 'Can',
      to: 'Leo',
    })
    const html = reportText(ctx, 'en')
    expect(html).toContain('Cancer or Leo')
    expect(html).toMatch(/your .*North Node.* and .* changed sign on the day you were born/)
  })

  it('calendar page: the chart in plain words and the life intro name both Sun signs', async () => {
    const birth = {
      birthDate: DATE,
      birthTime: '',
      birthTimeUnknown: true,
      gender: 'female' as const,
      timeZone: TZ,
      ...BERLIN,
    }
    const natal = await buildNatalContext({ ...birth, now: NOW })
    const month = { ym: '2026-12', calendar: [] }
    const chart = (locale: 'en' | 'ko') =>
      buildPlainMonth({
        locale,
        month,
        cells: [],
        dayMasterStem: natal.saju.dayMaster.name,
        timeZone: TZ,
        timeUnknown: true,
        natal: plainNatalOf(natal, birth as never, true),
        lunations: [],
      } as never).chart!.rows.map((r) => r.text)
    expect(chart('en').join('\n')).toMatch(
      /Sun in Aries or Taurus\. It changed sign at about 2:2\d am that day, so it depends on your birth time\./
    )
    expect(chart('ko').join('\n')).toMatch(/태양 양자리 또는 황소자리\. 그날 .*2:2\d쯤/)
    expect(deriveLifetimeFlow(natal, 'en', undefined, NOW)!.intro).toContain(
      'Sun in Aries or Taurus'
    )
    expect(deriveLifetimeFlow(natal, 'ko', undefined, NOW)!.intro).toContain(
      '태양 양자리 또는 황소자리'
    )
  })

  it('full report: both signs in the table and card, and no cross row judged on the Sun sign', async () => {
    const ctx = (await buildReportContext({
      birthDate: DATE,
      birthTime: '12:00',
      gender: 'female',
      timeZone: TZ,
      ...BERLIN,
      birthTimeUnknown: true,
      now: NOW,
    })) as unknown as Record<string, unknown>
    ctx.input = { ...(ctx.input as object), birthTimeUnknown: true, name: 'X', timeZone: TZ }
    const data = natalToReportData(ctx, 'en', NOW)
    const sun = data.astro.planets.find((p) => p.name === 'Sun')!
    expect(sun.signs).toMatchObject({ from: 'Ari', to: 'Tau' })
    expect(data.astro.dignities.some((d) => d.planet === 'Sun')).toBe(false)
    const cross = buildCrossRows(ctx, 'en', NOW)
    expect(cross.rows.some((r) => /Sun in|Taurus Sun|Aries Sun/i.test(JSON.stringify(r)))).toBe(
      false
    )
    expect(cross.rows.length).toBeGreaterThan(3)
    for (const lang of ['en', 'ko'] as const) {
      const html = reportText(ctx, lang)
      if (lang === 'en') {
        expect(html).toContain('Aries or Taurus')
        expect(html).toMatch(/Your Sun moved from Aries to Taurus at about 2:2\d AM on the day/)
        expect(html).toContain('your Sun changed sign on the day you were born')
        expect(html).toContain('we show both signs instead of picking one')
      } else {
        expect(html).toContain('양자리 또는 황소자리')
        expect(html).toMatch(/2:2\d쯤 태양의 자리가 양자리에서 황소자리로 옮겨 갔어요/)
      }
    }
  })

  it('year report: both signs in the facts, and the changed planet is not counted as an element', async () => {
    const f = await buildYearReportFacts(
      {
        birthDate: DATE,
        birthTimeUnknown: true,
        gender: 'female',
        timezone: TZ,
        userTimezone: TZ,
        ...BERLIN,
      },
      { now: NOW }
    )
    const { buildCrossTimeline } = await import('@/lib/destiny/yearReport/crossTimeline')
    expect(f.astro!.natal.points.find((p) => p.name === 'Sun')!.signs).toMatchObject({
      from: 'Aries',
      to: 'Taurus',
    })
    expect(formatYearReportFacts(f, 'en')).toMatch(
      /~Sun Aries or Taurus \(entered Taurus about 02:2\d on the birth day\)/
    )
    expect(formatYearReportFacts(f, 'ko')).toMatch(
      /~태양 양 또는 황소 \(출생일 02:2\d쯤 황소로 넘어감\)/
    )
    expect(buildCrossTimeline(f).signature.sky!.counted).not.toContain('Sun')
  }, 60_000)

  it('compatibility pop-up: both signs for the person without a birth time, one for the other', async () => {
    const f = await factsOf(DATE, TZ, 52.52, 13.405)
    const astro = { planets: f!._chart.planets }
    const saju = {}
    expect(generateChartSummary(saju, astro, 'en', { timeUnknown: true })).toContain(
      'Sun in Aries or Taurus, Moon in Leo.'
    )
    expect(generateChartSummary(saju, astro, 'ko', { timeUnknown: true })).toContain('또는')
    expect(generateChartSummary(saju, astro, 'en')).toContain('Sun in Taurus, Moon in Leo.')
    expect(generateChartSummary(saju, astro, 'en', { timeUnknown: false })).toBe(
      generateChartSummary(saju, astro, 'en')
    )
    const legend = (timeUnknownA: boolean) =>
      text(
        renderToStaticMarkup(
          React.createElement(CoupleWheel, {
            astroA: astro,
            astroB: astro,
            nameA: 'Mia',
            nameB: 'Theo',
            timeUnknownA,
            locale: 'en',
          })
        )
      )
    expect(legend(true).match(/Aries or Taurus/g)).toHaveLength(1)
    expect(legend(false)).not.toContain('Aries or Taurus')
  })
})
