/**
 * Couple counselor facts for a birth time that is missing, with astrology on.
 *
 * The route switches astrology off under NODE_ENV=test, so route.noBirthTime.test.ts proves the
 * Saju half only. Here the same steps (request check, person seeds, context) run on the real
 * ephemeris.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { compatibilityCounselorRequestSchema } = await import('@/lib/api/zodValidation')
const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')

const ANN = {
  name: 'Ann',
  date: '1990-05-15',
  time: '08:30',
  timeUnknown: false,
  gender: 'F',
  timeZone: 'America/New_York',
  latitude: 40.7,
  longitude: -74.0,
}
const BOB = {
  name: 'Bob',
  date: '1988-11-02',
  time: '09:10',
  timeUnknown: false,
  gender: 'M',
  timeZone: 'Europe/London',
  latitude: 51.5,
  longitude: -0.13,
}
type Birth = Omit<typeof ANN, 'time' | 'timeUnknown'> & {
  time?: string
  timeUnknown?: boolean
}

async function facts(persons: Birth[], lang: 'en' | 'ko' = 'en'): Promise<string> {
  const parsed = compatibilityCounselorRequestSchema.parse({
    persons,
    lang,
    messages: [{ role: 'user', content: 'What should we watch out for?' }],
  })
  const seed = (i: number) => buildPersonSeed(parsed.persons[i] as Record<string, unknown>)
  const context = await buildCompatCounselorContext({
    persons: parsed.persons,
    seeds: [seed(0), seed(1)],
    viewerTz: 'America/New_York',
    now: new Date('2026-11-19T12:00:00Z'),
    lang,
    sources: { saju: true, astro: true },
    withAstro: true,
  })
  expect(context.unavailable).toBeUndefined()
  return context.cachedUserContext
}

const PICKER = { time: '00:00', timeUnknown: true }

describeRealEphemeris('couple counselor facts: a birth time that is missing (astrology on)', () => {
  it.each([
    ['an empty time with the unknown mark', { time: '', timeUnknown: true }],
    ['an empty time without the mark (left blank)', { time: '', timeUnknown: false }],
  ])('%s gives the same facts as the picker, without an Ascendant', async (_label, blank) => {
    const text = await facts([ANN, { ...BOB, ...blank }])
    expect(text).toBe(await facts([ANN, { ...BOB, ...PICKER }]))
    expect(text).toMatch(/^A: .* · ASC (?!unknown)/m)
    expect(text).toMatch(/^B: .*\/hour unknown · .* · ASC unknown$/m)
  })

  it('a real midnight keeps its hour and its Ascendant', async () => {
    const text = await facts([ANN, { ...BOB, time: '00:00', timeUnknown: false }])
    expect(text).toContain('B (Bob): 1988-11-02 00:00')
    expect(text).not.toMatch(/ASC unknown/)
  })

  it.each([
    ['empty', { time: '', timeUnknown: true }, 'time unknown', '시간 미상'],
    ['not given', { time: undefined, timeUnknown: undefined }, 'time unknown', '시간 미상'],
    ["the picker's unknown", PICKER, 'time unknown', '시간 미상'],
    ['midnight', { time: '00:00', timeUnknown: false }, '00:00', '00:00'],
    ['known', {}, '09:10', '09:10'],
  ])('a third person whose time is %s is described truthfully', async (_label, birth, en, ko) => {
    const persons = [ANN, BOB, { ...BOB, name: 'Zed', date: '1992-06-21', ...birth }]
    expect(await facts(persons)).toContain(`P3 (Zed): 1992-06-21 ${en} (age`)
    expect(await facts(persons, 'ko')).toContain(`P3 (Zed): 1992-06-21 ${ko} (만`)
  })
})
