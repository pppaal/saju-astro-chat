/**
 * The example on the form page: its facts are the real ones for its two birthdays, and none of its
 * sentences is ever in the report somebody gets.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
import { EXAMPLE, EXAMPLE_BIRTHDAYS } from '@/components/compatibility/couple/example'
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import {
  ANIMAL_NAME,
  animalTie,
  elementOfStem,
  ELEMENT_NAME,
  FEEDS,
  PICTURE_NAME,
} from '@/lib/compatibility/coupleReport/facts/letters'
import type { CoupleKind } from '@/lib/compatibility/coupleReport/types'
import { readCouple } from '@/lib/compatibility/coupleReport/write/couple'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { inputOf, OPTIONS, randomPair } from '../../../lib/compatibility/coupleReport/people'

const { people, lead, inShort, turn } = EXAMPLE
const SIGNS = {
  Capricorn: '염소자리',
  Sagittarius: '사수자리',
  Taurus: '황소자리',
  Virgo: '처녀자리',
} as const
type Sign = keyof typeof SIGNS

const lines = [lead, inShort.pull!, inShort.easy, inShort.work!]
const sentencesOf = (text: string) =>
  text
    .replace(/^(Why|근거): /, '')
    .split(/(?<=[.?!]”?) /)
    .filter((sentence) => sentence.length > 5)
const shown = (language: 'en' | 'ko') =>
  [
    ...lines.flatMap(({ text, why }) => [text, why!.text]),
    ...[inShort.pull!, inShort.easy, inShort.work!].map(({ title }) => title),
    turn.says,
    turn.hears,
  ].flatMap((text) => sentencesOf(text[language]))

describeRealEphemeris('the example on the form page', () => {
  it('tells the real facts of its two birthdays', () => {
    const couple = readCouple(
      {
        kind: 'dating',
        people: [
          { name: 'Paula', birthDate: EXAMPLE_BIRTHDAYS.paula },
          { name: 'Sam', birthDate: EXAMPLE_BIRTHDAYS.sam },
        ],
      },
      OPTIONS
    )
    const [paula, sam] = couple.people
    expect(people.map(({ picture }) => picture)).toEqual([paula.picture, sam.picture])
    for (const { picture, pictureName } of people) {
      expect(pictureName.en.toLowerCase()).toBe(PICTURE_NAME[picture].en.toLowerCase())
    }
    const has = (text: { en: string; ko: string }, en: string, ko: string) => {
      expect(text.en).toContain(en)
      expect(text.ko).toContain(ko)
    }
    // Who gives and who gets: the element of one birth day feeds the one of the other.
    const elements = [paula, sam].map(({ day }) => elementOfStem(day.stem))
    expect(FEEDS[elements[0]]).toBe(elements[1])
    for (const element of elements) {
      has(lead.why.text, ELEMENT_NAME[element].en, ELEMENT_NAME[element].ko)
    }
    // Two animals of one team.
    expect(animalTie(paula.day.branch, sam.day.branch)).toBe('team')
    for (const { animal } of [paula, sam]) {
      has(inShort.easy.why!.text, `a ${ANIMAL_NAME[animal].en} day`, ANIMAL_NAME[animal].ko)
    }
    // The planets are where the reasons say, in this order.
    const signs = (text: string) =>
      [...text.matchAll(/Capricorn|Sagittarius|Taurus|Virgo/g)].map(([sign]) => sign as Sign)
    const pull = signs(inShort.pull!.why!.text.en)
    expect(pull).toEqual([paula.sky.Venus.sign, sam.sky.Mars.sign])
    const work = signs(inShort.work!.why!.text.en)
    expect(work).toEqual([paula.sky.Mercury.sign, sam.sky.Mercury.sign])
    for (const sign of pull) expect(inShort.pull!.why!.text.ko).toContain(SIGNS[sign])
    for (const sign of work) expect(inShort.work!.why!.text.ko).toContain(SIGNS[sign])
  })

  it('shows no sentence that a real report has', async () => {
    const [en, ko] = [shown('en'), shown('ko')]
    expect(en.length).toBeGreaterThan(12)
    const kinds: CoupleKind[] = ['dating', 'married', 'friends', 'crush']
    for (let i = 0; i < 400; i += 1) {
      const [a, b] = randomPair(5000 + i, { times: i % 2 ? 'none' : 'both' })
      const named = (names: [string, string]) =>
        inputOf(kinds[i % 4], [
          { ...a, name: names[0] },
          { ...b, name: names[1] },
        ])
      const real = JSON.stringify(await buildCoupleReport(named(['Paula', 'Sam']), OPTIONS))
      const realKo = JSON.stringify(await buildCoupleReport(named(['폴라', '샘']), OPTIONS))
      expect(en.filter((sentence) => real.includes(sentence))).toEqual([])
      expect(ko.filter((sentence) => realKo.includes(sentence))).toEqual([])
    }
  }, 60_000)
})
