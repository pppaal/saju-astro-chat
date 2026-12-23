/**
 * /integrated-report as the server sends it, on the real sky (destiny release gate): the values pinned in
 * integratedReport.real.test.ts are the ones a visitor reads on the page, in folds that nobody has opened yet.
 *
 * @vitest-environment node
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/integrated-report',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { openReport } = await import('../../app/integrated-report/openReport')
const { ToastProvider } = await import('@/components/ui/Toast')
const { I18nProvider } = await import('@/i18n/I18nProvider')

async function sent(who: Record<string, string>) {
  const inToast = { children: await openReport({ lang: 'en', ...who }) }
  const inPage = { initialLocale: 'en' as const, children: createElement(ToastProvider, inToast) }
  const html = renderToStaticMarkup(createElement(I18nProvider, inPage))
  const words = html
    .slice(html.indexOf('<main'), html.indexOf('</main>'))
    .replace(/<style.*?<\/style>|<[^>]+>/gs, '\n')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\u2060/g, '')
  return words
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

describeRealEphemeris('/integrated-report on the real sky', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-24T03:00:00Z') })
  })
  afterAll(() => {
    vi.useRealTimers()
  })

  it('says what the engine worked out, each value where it belongs', async () => {
    const page = await sent({
      date: '1992-03-15',
      time: '09:20',
      gender: 'female',
      place: 'Seoul',
      lat: '37.5665',
      lng: '126.978',
      tz: 'Asia/Seoul',
    })
    const after = (title: string) => page.slice(page.indexOf(title) + 1)

    // Under each part of the birth time its two characters, in the order of the page.
    const pillars = after('Your four pillars')
    const pair = (name: string) =>
      pillars
        .slice(pillars.indexOf(name))
        .filter((line) => /^\p{Script=Han}$/u.test(line))
        .slice(0, 2)
        .join('')
    expect(['Year', 'Month', 'Day', 'Hour'].map(pair)).toEqual(['壬申', '癸卯', '庚寅', '庚辰'])

    // Under each name its sign and its house.
    const sky = after('Your birth sky')
    const place = (name: string) =>
      sky.slice(sky.indexOf(name) + 1, sky.indexOf(name) + 3).join(' ')
    expect(sky.join(' ')).toContain('First Point of Contact · Taurus 21°57′')
    expect(sky.join(' ')).toContain('Public Identity · Aquarius 2°33′')
    const seen = {
      Sun: ['Pisces', 11],
      Moon: ['Leo', 4],
      Mercury: ['Aries', 12],
      Venus: ['Pisces', 11],
      Mars: ['Aquarius', 10],
      Jupiter: ['Virgo', 5],
      Saturn: ['Aquarius', 10],
      Uranus: ['Capricorn', 9],
      Neptune: ['Capricorn', 9],
      Pluto: ['Scorpio', 7],
      'North Node': ['Capricorn', 8],
    }
    for (const [name, [sign, house]] of Object.entries(seen))
      expect(place(name), name).toMatch(new RegExp(`· ${sign} \\d+°\\d\\d′ · ${house}th house`))

    // The two systems next to each other: 16 of the 18 rows, the two about karma have a place of their own.
    const [same, helping, against, apart] = [
      'Both say the same',
      'Different, but they help each other',
      'They pull two ways',
      'Not related',
    ].map((tone) => Number(page[page.indexOf(tone) - 1]))
    expect([same, helping, against, apart]).toEqual([6, 8, 1, 1])
  })
})
