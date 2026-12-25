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
/** The old rule: the same element, fire with air, earth with water. */
const GET_ALONG = new Set(FRIENDLY.map((pair) => pair.replace('+', ' ')))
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

/** What takes work is the headline itself where it is a scene of its own, and then not said again. */
const workOf = ({ inShort, lead }: CoupleReport) =>
  inShort!.work ?? (lead.id.startsWith('lead.contrast') ? lead : null)

describeRealEphemeris('what is easy and what takes work', () => {
  it('stands in every report for two, and is never one planet twice', () => {
    for (const { report } of made) {
      expect(report.inShort).not.toBeNull()
      const { easy, work } = report.inShort!
      expect(easy.title.en).toMatch(/^Easy: /)
      expect(work?.title.en ?? 'Takes work: ').toMatch(/^Takes work: /)
      if (report.lead.id.startsWith('lead.contrast')) expect(work).toBeNull()
      const planets = [easy, workOf(report)].map(
        (half) => /Mercury|Venus|Mars/.exec(half?.id ?? '')?.[0]
      )
      if (planets[0]) expect(planets[1]).not.toBe(planets[0])
    }
    // Sometimes nothing in the two births says so, and then nothing is said.
    const silent = made.filter(({ report }) => workOf(report) === null)
    expect(silent.length / made.length).toBeLessThan(0.07)
  })

  it('gives every line its own reason, true and pointing the same way', () => {
    let checked = 0
    let silent = 0
    for (const { couple, report } of made) {
      const { easy } = report.inShort!
      for (const line of [easy, workOf(report)]) {
        if (!line) continue
        const planet = /Mercury|Venus|Mars/.exec(line.id)?.[0]
        // The headline has said the same reason already: then the line has none of its own.
        if (!line.why) {
          silent++
          continue
        }
        const text = line.why.text.en
        if (!planet) {
          expect(text).toMatch(
            / birth days?[ ,]|born on (a big|the same kind of) day|Mars is in a (quick|slow) sign|half quick, half slow/
          )
          continue
        }
        const [job] = Object.entries(JOBS).find(([, name]) => name === planet)!
        const how = howOf(couple, job as Job)
        expect(how, text).toMatch(line === easy ? /^(sign|kind|friendly)$/ : /^hard$/)
        /** "Fire signs say it right away", and it is the kind of sign that person has. */
        const kinds = [
          ...text.matchAll(
            /(Fire|Earth|Air|Water)(?= (?:and|signs))|(fire|earth|air|water)(?= signs)/g
          ),
        ]
        const own = couple.people.map(
          ({ sky }) => KIND_OF_SIGN[sky[planet as 'Mercury' | 'Venus' | 'Mars'].sign]
        )
        const named = kinds.map(([kind]) => kind.toLowerCase())
        expect(new Set(named), text).toEqual(new Set(own))
        checked++
      }
    }
    expect(checked).toBeGreaterThan(350)
    expect(silent / made.length).toBeLessThan(0.25)
  })

  it('never explains with one fact what is easy for one pair and hard for another', () => {
    const said = { easy: new Map<string, Set<string>>(), work: new Map<string, Set<string>>() }
    for (const { report } of made) {
      const halves = { easy: report.inShort!.easy, work: workOf(report) }
      for (const [half, line] of Object.entries(halves)) {
        const planet = /Mercury|Venus|Mars/.exec(line?.id ?? '')?.[0]
        if (!line?.why || !planet) continue
        for (const { en, ko } of [line.why.text]) {
          for (const [, kind, words] of en.matchAll(
            /((?:(?:Fire|Earth|Air|Water) and )?(?:fire|earth|air|water)) signs ([^,.]+)/gi
          )) {
            const seen = said[half as 'easy' | 'work']
            const key = `${planet} ${kind.toLowerCase().split(' and ').sort()}`
            seen.set(key, (seen.get(key) ?? new Set()).add(words))
          }
          expect(ko).toMatch(half === 'easy' ? /별자리(끼리)?는 둘 다 / : /별자리는 (?!둘 다)/)
        }
      }
    }
    expect(said.easy.size).toBeGreaterThan(8)
    expect(said.work.size).toBeGreaterThan(8)
    const words = (half: 'easy' | 'work') => [...said[half].values()].flatMap((all) => [...all])
    // Each half says one thing about one kind of sign, and never the same thing as the other half.
    expect(words('easy')).toHaveLength(said.easy.size)
    expect(words('work')).toHaveLength(said.work.size)
    expect(words('easy').filter((one) => words('work').includes(one))).toEqual([])
    for (const one of words('easy')) expect(one).toMatch(/^both /)
  })

  it('speaks of the pull between two adults as Venus and Mars have it', () => {
    let both = 0
    for (const { couple, report } of made) {
      const { pull } = report.inShort!
      const [a, b] = couple.people
      const sure = [a, b].every(({ sky }) => sky.Venus.signSure && sky.Mars.signSure)
      if (couple.form !== 'couple' || couple.under18 || !sure) {
        expect(pull).toBeNull()
        continue
      }
      const fits = (one: typeof a, other: typeof a) => {
        const [x, y] = [KIND_OF_SIGN[one.sky.Venus.sign], KIND_OF_SIGN[other.sky.Mars.sign]]
        return x === y || GET_ALONG.has(`${x} ${y}`)
      }
      const ways = [fits(a, b), fits(b, a)].filter(Boolean).length
      const better = couple.names[fits(a, b) ? 1 : 0]
      expect(pull!.title.en).toBe(
        [
          'The pull: it takes a while',
          `The pull: ${better} flirts better`,
          'The pull: from both sides',
        ][ways]
      )
      both += Number(ways === 2)
    }
    expect(both).toBeGreaterThan(20)
  })

  it('tells at most one joke before the argument is over', () => {
    const jokes = (text: string) => /\bjokes?\b|gets funny|funny card/i.test(text)
    for (const { report } of made) {
      const short = [report.inShort!.easy, report.inShort!.work].map((half) => half?.text.en ?? '')
      const starts = report.argument?.starts.text.en ?? ''
      const told = [...short, ...starts.split(' Or when ')].filter(jokes)
      expect(told.length, told.join(' / ')).toBeLessThan(2)
    }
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
        // A moment. "Somebody who ..." reads as if a husband were still looking.
        expect(keeps.text.en).not.toMatch(/\b[Ss]omebody who\b/)
        expect(keeps.text.ko).toMatch(/때\.$/)
        expect(note.en && note.ko).toBeTruthy()
      }
    }
  })

  it('reads the sign of Venus and the half of the birth day that are really theirs', () => {
    let unsure = 0
    for (const { couple, report } of couples()) {
      for (const { who, gets, missing, keeps, note } of report.pulls!) {
        const { sky, day, timeKnown } = couple.people[who]
        expect(keeps.id.split('.')[2]).toBe(seatOf(day))
        if (!sky.Venus.signSure) {
          unsure++
          expect(gets).toBeNull()
          // The card says why its first half is empty and what would fill it.
          expect(missing!.en).toContain(`the birth ${timeKnown ? 'city' : 'time'}`)
          expect(missing!.ko).toContain(timeKnown ? '도시를 넣으면' : '시간을 넣으면')
          continue
        }
        expect(missing).toBeNull()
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

  it('never says the same about both, and never promises something', () => {
    for (const { report } of couples()) {
      const [one, other] = report.pulls!
      if (one.gets && other.gets) expect(one.gets.text.en).not.toBe(other.gets.text.en)
      expect(one.keeps.text.en).not.toBe(other.keeps.text.en)
      expect(one.note.en).not.toBe(other.note.en)
      for (const { gets, keeps } of report.pulls!) {
        for (const text of [gets?.text.en ?? '', keeps.text.en]) {
          expect(text).not.toMatch(/meant for|will|always|soul|destin/i)
        }
      }
    }
  })
})
