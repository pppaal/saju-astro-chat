/**
 * 상담 자료를 나눈 자리 — 늘 가는 것(본명 · 타이밍 · 달마다 · 고른 때), 날짜를 묻는 턴에만 가는 하루하루의 표,
 * 행성을 묻는 턴에만 가는 행성만의 줄. 나눈 셋을 합치면 빠진 줄이 없고, 늘 가는 쪽에는 하루하루가 없다.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildDestinyContext, counselorDayAnchor } = await import('@/lib/destiny/counselorContext')

const NOW = counselorDayAnchor({ year: 2026, month: 12, day: 26 }, 'America/Chicago')
const PERSON = {
  birthDate: '1988-06-21',
  birthTime: '10:15',
  gender: 'female' as const,
  timezone: 'America/Chicago',
  latitude: 39.7684,
  longitude: -86.1581,
}
const build = (lang: 'en' | 'ko', sources: { saju: boolean; astro: boolean }) =>
  buildDestinyContext(PERSON, NOW, lang, undefined, sources)
const heads = (text = '') => text.split('\n').filter((l) => l.startsWith('## '))
/** 하루 한 줄('2026-12-26 Sat (today) …'). */
const DAY_ROW = /^\d{4}-\d{2}-\d{2} (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|[월화수목금토일]) /m

describeRealEphemeris('the counselor context in three parts (real ephemeris)', () => {
  it('both systems: every turn has the timing, the months and the picked times, and no day rows', async () => {
    for (const lang of ['en', 'ko'] as const) {
      const { daily, dayTables, skyDetail } = await build(lang, { saju: true, astro: true })
      expect(heads(daily).join('\n')).toMatch(
        lang === 'en'
          ? /^## TIMING.*\n## MONTHS AHEAD[^]*## PICKED BY THE CALCULATION/
          : /^## 타이밍[^]*## 계산이 고른 때/
      )
      expect(daily).not.toMatch(DAY_ROW)
      expect(dayTables?.match(new RegExp(DAY_ROW, 'gm'))).toHaveLength(14)
      // 빠른 천체는 하루하루의 표에, 느린 천체는 늘 가는 쪽에.
      expect(daily).not.toMatch(
        /^ {2}(?:Sun|Moon|Mercury|Venus|Mars|태양|달|수성|금성|화성)\((?:t|현재)\)/m
      )
      expect(dayTables).toMatch(/^ {2}\S+\((?:t|현재)\)/m)
      // 행성만의 줄은 셋 중 한 곳에만.
      const eclipses = lang === 'en' ? /^eclipses/m : /^(?:일·월식|식) ?\(/m
      expect(skyDetail).toMatch(eclipses)
      expect(daily).not.toMatch(eclipses)
    }
  })

  it('one system: saju has no planet lines; astrology keeps its planet lines in every turn', async () => {
    const saju = await build('en', { saju: true, astro: false })
    expect(saju.skyDetail ?? '').toBe('')
    expect(heads(saju.dayTables)).toEqual([expect.stringMatching(/^## DAILY/)])
    const astro = await build('en', { saju: false, astro: true })
    expect(astro.skyDetail ?? '').toBe('')
    expect(astro.daily).toMatch(/^eclipses/m)
    expect(heads(astro.dayTables)).toEqual([expect.stringMatching(/^## PLANETS DAY BY DAY/)])
  })
})
