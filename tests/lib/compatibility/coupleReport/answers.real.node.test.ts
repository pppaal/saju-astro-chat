/**
 * The two parts after the headline: what is easy and what takes work, and what wins each of the two
 * over. Worked out a second time here, by hand, and compared with what the report says.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import { NOTES } from '@/lib/compatibility/coupleReport/text/notes'
import type { CoupleKind, CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { readCouple, type Couple } from '@/lib/compatibility/coupleReport/write/couple'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { inputOf, OPTIONS, randomPair } from './people'

interface Made {
  couple: Couple
  report: CoupleReport
}
const made: Made[] = []
const COUPLES: readonly CoupleKind[] = ['dating', 'married']
const couples = () => made.filter(({ couple }) => COUPLES.includes(couple.kind))

beforeAll(async () => {
  const kinds: CoupleKind[] = ['dating', 'married', 'friends']
  for (let i = 0; i < 300; i++) {
    const input = inputOf(kinds[i % 3], randomPair(1000 + i, { times: i % 2 ? 'both' : 'none' }))
    made.push({
      couple: readCouple(input, OPTIONS),
      report: await buildCoupleReport(input, OPTIONS),
    })
  }
})

const KIND_OF_SIGN: Readonly<Record<string, string>> = {
  Aries: 'fire',
  Leo: 'fire',
  Sagittarius: 'fire',
  Taurus: 'earth',
  Virgo: 'earth',
  Capricorn: 'earth',
  Gemini: 'air',
  Libra: 'air',
  Aquarius: 'air',
  Cancer: 'water',
  Scorpio: 'water',
  Pisces: 'water',
}
const FRIENDLY = ['fire+air', 'air+fire', 'earth+water', 'water+earth']
const JOBS = { messages: 'Mercury', affection: 'Venus', temper: 'Mars' } as const
type Job = keyof typeof JOBS

/** How the same planet of two people gets along, from the two signs alone. */
function howOf({ people }: Couple, job: Job): 'sign' | 'kind' | 'friendly' | 'hard' | 'unsure' {
  const [a, b] = people.map(({ sky }) => sky[JOBS[job]])
  if (!a.signSure || !b.signSure) return 'unsure'
  if (a.sign === b.sign) return 'sign'
  const [x, y] = [KIND_OF_SIGN[a.sign], KIND_OF_SIGN[b.sign]]
  if (x === y) return 'kind'
  return FRIENDLY.includes(`${x}+${y}`) ? 'friendly' : 'hard'
}

const SAID = {
  'in the same sign for you both': 'sign',
  'in the same kind of sign for you both': 'kind',
  'in two signs that get along': 'friendly',
  'in two signs that don’t get along': 'hard',
} as const

describeRealEphemeris('what is easy and what takes work', () => {
  it('stands in every report for two, and is never one planet twice', () => {
    for (const { report } of made) {
      expect(report.inShort).not.toBeNull()
      const { easy, work } = report.inShort!
      expect(easy.title.en).toMatch(/^Easy: /)
      expect(work?.title.en ?? 'Takes work: ').toMatch(/^Takes work: /)
      const planets = [easy, work].map((half) => /Mercury|Venus|Mars/.exec(half?.id ?? '')?.[0])
      if (planets[0]) expect(planets[1]).not.toBe(planets[0])
    }
    // Sometimes nothing in the two births says so, and then nothing is said.
    const silent = made.filter(({ report }) => report.inShort!.work === null)
    expect(silent.length / made.length).toBeLessThan(0.07)
  })

  it('names a reason that is true and points the same way as the line', () => {
    let checked = 0
    for (const { couple, report } of made) {
      const { easy, why } = report.inShort!
      const text = why.text.en
      const easyJob = /[Tt]he planet of (messages|affection|temper) was (in [^.]+)\./.exec(text)
      if (easyJob && /Mercury|Venus|Mars/.test(easy.id)) {
        const [, job, said] = easyJob
        expect(howOf(couple, job as Job), text).toBe(SAID[said as keyof typeof SAID])
        expect(said).not.toContain('don’t')
        checked++
      }
      const hard =
        /The planet of (messages|affection|temper) (?:wasn’t|was in two signs that don’t)/
      const hardJob = hard.exec(text)
      if (hardJob) {
        expect(howOf(couple, hardJob[1] as Job), text).toBe('hard')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(400)
  })
})

const STEMS = '甲乙丙丁戊己庚辛壬癸'
/** The main letter inside each animal. */
const INSIDE: Readonly<Record<string, string>> = {
  子: '癸',
  丑: '己',
  寅: '甲',
  卯: '乙',
  辰: '戊',
  巳: '丙',
  午: '丁',
  未: '己',
  申: '庚',
  酉: '辛',
  戌: '戊',
  亥: '壬',
}
const TEN = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인']

/** The old name of the lower letter of a birth day, counted on the wheel of the five kinds. */
function seatOf({ stem, branch }: { stem: string; branch: string }): string {
  const [me, other] = [STEMS.indexOf(stem), STEMS.indexOf(INSIDE[branch])]
  const steps = (Math.floor(other / 2) - Math.floor(me / 2) + 5) % 5
  return TEN[steps * 2 + (me % 2 === other % 2 ? 0 : 1)]
}

describeRealEphemeris('what wins each of the two over', () => {
  it('has two cards for every adult couple, with what keeps the person and a text to send', () => {
    expect(couples().length).toBe(200)
    for (const { report } of couples()) {
      expect(report.pulls?.map(({ who }) => who)).toEqual([0, 1])
      expect(report.notes).toBeNull()
      for (const { keeps, note } of report.pulls!) {
        expect(keeps.text.en).toMatch(/^Somebody who(’s)? /)
        expect(keeps.text.ko).toMatch(/사람\.$/)
        expect(note.en && note.ko).toBeTruthy()
      }
    }
  })

  it('reads the sign of Venus and the half of the birth day that are really theirs', () => {
    let unsure = 0
    for (const { couple, report } of couples()) {
      for (const { who, gets, keeps, note } of report.pulls!) {
        const { sky, day } = couple.people[who]
        expect(keeps.id.split('.')[2]).toBe(seatOf(day))
        if (!sky.Venus.signSure) {
          unsure++
          expect(gets).toBeNull()
          continue
        }
        const [, , sign, version] = gets!.id.split('.')
        expect(sign).toBe(sky.Venus.sign)
        // The line on the card and the text are one scene: both come from the row with one number.
        const row = NOTES[sky.Venus.sign][Number(version)]
        const rows = couple.voice === 'married' ? [row.married ?? row.couple] : [row.couple]
        expect(rows.map(([en]) => en)).toContain(note.en)
      }
    }
    expect(unsure).toBeGreaterThan(3)
  })

  it('never says the same about both, and never what the other one does', () => {
    for (const { couple, report } of couples()) {
      const [one, other] = report.pulls!
      if (one.gets && other.gets) expect(one.gets.text.en).not.toBe(other.gets.text.en)
      expect(one.keeps.text.en).not.toBe(other.keeps.text.en)
      expect(one.note.en).not.toBe(other.note.en)
      for (const { who, gets, keeps } of report.pulls!) {
        const theirName = report.people[who === 0 ? 1 : 0].name!
        for (const text of [gets?.text.en ?? '', keeps.text.en]) {
          expect(text).not.toContain(theirName)
          expect(text).not.toMatch(/meant for|will|always|soul|destin/i)
        }
      }
    }
  })
})
