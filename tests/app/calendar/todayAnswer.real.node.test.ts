/**
 * The main screen says the same about today as the calendar, for 20 made-up people over two months:
 * the same day, the same mark, the same words. The calendar's side is its own Today card, rendered with the
 * month from loadPlainMonth(), which is also where /api/calendar/today takes its answer from.
 *
 * @vitest-environment node
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.mock('@/lib/db/prisma', () => {
  const model = () => ({ findUnique: async () => null, upsert: async () => null })
  return { prisma: { natalContextCache: model(), calendarBuildCache: model() }, Prisma: {} }
})

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { loadPlainMonth, natalLoader } = await import('@/app/calendar/plainMonthServer')
const { TodayCard } = await import('@/components/calendar/fortune/TodayCard')
const { todayAnswer } = await import('@/components/calendar/fortune/todayAnswer')
const { drawnTitle, indexMonths } = await import('@/components/calendar/fortune/calendarView')
const { lunarYearAnimal } = await import('@/lib/calendar-engine/plain/lunarYearAnimal')

const NOW = new Date('2026-12-11T18:00:00Z')
const MONTHS = ['2026-12', '2027-01']
const PLACES = [
  { latitude: 41.8781, longitude: -87.6298, timeZone: 'America/Chicago' },
  { latitude: 34.0522, longitude: -118.2437, timeZone: 'America/Los_Angeles' },
  { latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' },
  { latitude: 37.5665, longitude: 126.978, timeZone: 'Asia/Seoul' },
]
const two = (n: number) => String(n).padStart(2, '0')
/** Nobody's birthdays: counted out, not looked up. */
const PEOPLE = Array.from({ length: 20 }, (_, i) => ({
  birthDate: `${1962 + i * 2}-${two(1 + ((i * 5) % 12))}-${two(1 + ((i * 11) % 28))}`,
  birthTime: i % 5 === 4 ? '00:00' : `${two((i * 7) % 24)}:${two((i * 13) % 60)}`,
  birthTimeUnknown: i % 5 === 4,
  birthCityUnknown: false,
  gender: i % 2 ? ('male' as const) : ('female' as const),
  ...PLACES[i % PLACES.length],
}))

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replaceAll('&#x27;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')

describeRealEphemeris('the main screen and the calendar agree about today', () => {
  it('on 62 days of 20 people: mark, title, sentence and next good day', async () => {
    const seen = new Set<string>()
    let days = 0
    for (const birth of PEOPLE) {
      const natal = natalLoader(birth, NOW)
      const animal = lunarYearAnimal(birth.birthDate) ?? undefined
      for (const ym of MONTHS) {
        const month = await loadPlainMonth({
          birth,
          natal,
          ym,
          locale: 'en',
          timeUnknown: birth.birthTimeUnknown,
          now: NOW,
        })
        const idx = indexMonths({ [ym]: month })
        for (const day of month.days) {
          const today = todayAnswer(month, day.iso, 'en', animal)
          const card = renderToStaticMarkup(
            createElement(TodayCard, {
              day,
              month,
              locale: 'en',
              todayIso: day.iso,
              idx,
              lunarYearAnimal: animal,
              onOpen: () => {},
            })
          )
          const sentence = plain(/data-engine-text="">(.*?)<\/span>/.exec(card)?.[1] ?? '')
          const next = /data-next-good="[^"]+"[^>]*>(.*?)<\/button>/.exec(card)?.[1]
          const nextLine = next ? `${plain(next).trim()}.` : null
          expect(today?.date).toBe(day.iso)
          // The calendar calls a day without a mark "In-between day" as well.
          if (today?.kind === 'plain' || today?.kind === 'easy') {
            expect(today.title).toBe(drawnTitle(day.k, 'en'))
          }
          // The calendar offers the next good day only on a day that is not one itself.
          if (next) expect(['plain', 'easy']).toContain(today?.kind)
          expect(today?.line).toBe(today?.kind === 'plain' && nextLine ? nextLine : sentence)
          expect(sentence.length).toBeGreaterThan(5)
          seen.add(today!.kind)
          days += 1
        }
      }
    }
    expect(days).toBe(20 * 62)
    expect([...seen].sort()).toEqual(['best', 'easy', 'good', 'plain'])
  }, 600_000)
})
