/**
 * What the couple report knows about two births. The six people were worked out a second time by
 * hand and with another star table; the rest is checked against the engine on made-up people.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
import { dayTurnOf } from '@/lib/compatibility/coupleReport/facts/dayTurn'
import { PICTURE_OF_STEM } from '@/lib/compatibility/coupleReport/facts/letters'
import { moneyHabit } from '@/lib/compatibility/coupleReport/facts/habits'
import { letterTie } from '@/lib/compatibility/coupleReport/facts/letterTies'
import { readPerson, seatLetter } from '@/lib/compatibility/coupleReport/facts/person'
import { rareFacts } from '@/lib/compatibility/coupleReport/facts/rare'
import { PLANETS, type Planet } from '@/lib/compatibility/coupleReport/facts/sky'
import type { CouplePersonInput } from '@/lib/compatibility/coupleReport/types'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { DANA, ETHAN, LUIS, MAYA, OMAR, OPTIONS, randomPair, RUTH } from './people'

const read = (person: CouplePersonInput) => readPerson(person, OPTIONS)
const signs = (person: CouplePersonInput) => {
  const { sky } = read(person)
  return PLANETS.map((planet) => (sky[planet].signSure ? sky[planet].sign : '?')).join(' ')
}
const PEOPLE = Array.from({ length: 40 }, (_, i) => randomPair(i)).flat()

describeRealEphemeris('the six people of the samples', () => {
  it.each([
    [MAYA, 'mountain', 'dragon', 'rooster', 'Aries Pisces Aries Aries Cancer Libra Aquarius'],
    [ETHAN, 'flower', 'snake', 'goat', 'Libra Leo Libra Leo Libra Virgo Aquarius'],
    [
      DANA,
      'mountain',
      'rat',
      'rabbit',
      'Sagittarius Gemini Sagittarius Capricorn Scorpio Aries Sagittarius',
    ],
    [LUIS, 'rain', 'snake', 'ox', 'Cancer ? Cancer Taurus Cancer Aquarius Scorpio'],
    [RUTH, 'sun', 'dog', 'snake', 'Scorpio Capricorn Scorpio Scorpio Aquarius Cancer Gemini'],
    [OMAR, 'tree', 'dog', 'horse', 'Taurus Pisces Gemini Gemini Gemini Cancer Gemini'],
  ] as const)('$0.name', (person, picture, animal, yearAnimal, sky) => {
    expect(read(person)).toMatchObject({ picture, animal, yearAnimal })
    expect(signs(person)).toBe(sky)
  })

  it('reads six letters without a birth time, and never the element that helps most', () => {
    expect(read(DANA)).toMatchObject({ hour: null, helpful: null, timeKnown: false })
    expect(read(DANA).pillars).toHaveLength(3)
    expect(read(MAYA).pillars).toHaveLength(4)
    expect(read(MAYA).helpful).not.toBeNull()
  })

  it('knows how their birth days stand to each other', () => {
    const tie = (a: CouplePersonInput, b: CouplePersonInput) => letterTie(read(a), read(b))
    expect(tie(MAYA, ETHAN)).toEqual({ kind: 'holds', from: 1 })
    expect(tie(DANA, LUIS)).toEqual({ kind: 'match' })
    expect(tie(RUTH, OMAR)).toEqual({ kind: 'feeds', from: 1 })
    // The strongest sample: half of Dana's birth day holds rain, and Luis is the Rain.
    expect(PICTURE_OF_STEM[seatLetter(read(DANA))]).toBe('rain')
  })
})

describeRealEphemeris('what a chart says about money', () => {
  const STEMS = '甲乙丙丁戊己庚辛壬癸'
  const MAIN: Readonly<Record<string, string>> = {
    ...{ 子: '癸', 丑: '己', 寅: '甲', 卯: '乙', 辰: '戊', 巳: '丙' },
    ...{ 午: '丁', 未: '己', 申: '庚', 酉: '辛', 戌: '戊', 亥: '壬' },
  }

  it('is "mostly" one kind only when more than one letter is that kind', () => {
    let mostly = 0
    let dropped = 0
    for (let i = 0; i < 400; i++) {
      for (const one of randomPair(3000 + i).map(read)) {
        const me = STEMS.indexOf(one.day.stem)
        /** Money is the element that the one of the birth day holds: two steps on in the circle. */
        const isMoney = (letter: string) =>
          (Math.floor(STEMS.indexOf(letter) / 2) - Math.floor(me / 2) + 5) % 5 === 2
        const isSteady = (letter: string) => STEMS.indexOf(letter) % 2 !== me % 2
        const letters = one.pillars
          .flatMap(({ stem, branch }) => [stem, MAIN[branch]])
          .filter(isMoney)
        const steady = letters.filter(isSteady).length
        const quick = letters.length - steady
        const habit = moneyHabit(one)
        if (!habit) {
          // One letter on top and the other kind hidden below: too little for any sentence.
          expect(Math.max(steady, quick)).toBe(1)
          dropped += 1
          continue
        }
        if (habit.allAgree || !['steady', 'quick'].includes(habit.type)) continue
        expect(habit.type === 'steady' ? steady : quick).toBeGreaterThan(1)
        mostly += 1
      }
    }
    expect(mostly).toBeGreaterThan(20)
    expect(dropped).toBeGreaterThan(20)
  })
})

describeRealEphemeris('a missing birth time', () => {
  it('leaves only signs that hold for the whole day', () => {
    let sure = 0
    for (const person of PEOPLE) {
      const day = read({ ...person, birthTime: null })
      for (const birthTime of ['00:05', '06:30', '15:10', '23:50']) {
        const hour = read({ ...person, birthTime })
        for (const planet of PLANETS) {
          if (!day.sky[planet].signSure) continue
          expect(hour.sky[planet].sign).toBe(day.sky[planet].sign)
          sure += 1
        }
      }
    }
    expect(sure).toBeGreaterThan(1_500)
  })

  it('leaves only meetings that hold for the whole day', () => {
    const inTheSky = /-signs$|[.]|moon|sky/i
    let found = 0
    for (let i = 0; i < 160; i++) {
      const pair = randomPair(i)
      const [a, b] = pair.map(read)
      const [c, d] = pair.map((person) => read({ ...person, birthTime: null }))
      const known = new Set(rareFacts(a, b).map(({ id }) => id))
      for (const { id } of rareFacts(c, d)) {
        if (!inTheSky.test(id)) continue
        expect(known).toContain(id)
        found += 1
      }
    }
    expect(found).toBeGreaterThan(20)
  }, 120_000)

  it('never uses the hour of the other one alone', () => {
    for (let i = 0; i < 100; i++) {
      const [a, b] = randomPair(i, { times: 'first' }).map(read)
      const ids = rareFacts(a, b).map(({ id }) => id)
      expect(ids).not.toContain('most-helpful-each')
      expect(ids).not.toContain('helpful-day-each')
      expect(ids).not.toContain('missing-each')
    }
  })
})

describeRealEphemeris('the minute the saju day changes', () => {
  it('is the minute where the engine changes the letter of the day', () => {
    for (const person of PEOPLE) {
      const { side, minute } = dayTurnOf(read(person))
      const at = (m: number) => {
        const two = (n: number) => String(n).padStart(2, '0')
        return read({ ...person, birthTime: `${two(Math.floor(m / 60))}:${two(m % 60)}` }).day.stem
      }
      const noon = read({ ...person, birthTime: '12:00' }).day.stem
      const label = `${person.birthDate} ${person.place?.label} ${side} ${minute}`
      if (side === 'after') {
        expect(minute, label).toBeLessThan(1440)
        if (minute < 1439) expect(at(minute + 1), label).not.toBe(noon)
        expect(at(minute - 2), label).toBe(noon)
      } else {
        if (minute > 1) expect(at(minute - 2), label).not.toBe(noon)
        expect(at(minute + 1), label).toBe(noon)
      }
    }
  })
})

describeRealEphemeris('rare facts', () => {
  it('are the same whoever is named first', () => {
    for (let i = 0; i < 300; i++) {
      const [a, b] = randomPair(i).map(read)
      const one = rareFacts(a, b).map(({ id, a: first, b: second }) => `${id} ${first}${second}`)
      const other = rareFacts(b, a).map(({ id, a: first, b: second }) => {
        const [x, y] = id.split('.')[0].split('-') as Planet[]
        const turned = (id.includes('.') && x !== y) || id === 'full-and-new-moon'
        return `${id} ${turned ? `${second}${first}` : `${first}${second}`}`
      })
      expect(other.sort()).toEqual(one.sort())
    }
  })
})
