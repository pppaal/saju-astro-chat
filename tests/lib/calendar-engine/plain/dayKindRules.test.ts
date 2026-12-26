/**
 * The thirteen kinds of days: what saju and Western astrology say about each. Made-up facts, no ephemeris.
 */
import { describe, expect, it } from 'vitest'
import { getTwelveStage } from '@/lib/saju/shinsal'
import { SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'
import type { DaySky, SkyAngle } from '@/lib/calendar-engine/daySky'
import { houseRulers } from '@/lib/calendar-engine/daySky'
import { inferAspectPolarity } from '@/lib/calendar-engine/aspect-polarity'
import {
  KIND_HOUSE,
  KIND_IDS,
  KIND_PLANET,
  KIND_SIGN,
  canShow,
  dayStars,
  extraSky,
  sajuOf,
  silentOn,
  skyOf,
  type KindDay,
} from '@/lib/calendar-engine/plain/dayKindRules'

const SKY: DaySky = {
  angles: [],
  maybe: new Set(),
  moon: {},
  // Rising Leo.
  rulers: houseRulers('Leo'),
  missing: null,
}
const NO_TIME: DaySky = { ...SKY, moon: null, rulers: null, missing: 'time' }

/** A day on which neither system says anything. */
const day = (over: Partial<KindDay> = {}): KindDay => ({
  k: 'ordinary',
  free: false,
  shut: false,
  minor: false,
  timed: true,
  stem: '甲',
  born: '辰',
  branch: '寅',
  god: null,
  exact: true,
  godSide: 'do',
  godSize: 1,
  stage: null,
  animalElement: null,
  ties: {},
  rubs: false,
  helper: null,
  stars: { charm: false, learning: false, travel: false },
  sky: SKY,
  badSpots: new Set(),
  ...over,
})
const angle = (
  body: string,
  aspect: SkyAngle['aspect'],
  target: string,
  time = '12:00',
  over: Partial<SkyAngle> = {}
): SkyAngle => ({
  body,
  target,
  aspect,
  time,
  house: null,
  polarity: inferAspectPolarity(aspect, body, target),
  ...over,
})
const sky = (...angles: SkyAngle[]): DaySky => ({ ...SKY, angles })

describe('the table', () => {
  it('has thirteen kinds, each with a rule of its own on both sides', () => {
    expect(KIND_IDS).toHaveLength(13)
    expect(new Set(KIND_IDS).size).toBe(13)
    const own = KIND_IDS.map((k) => KIND_PLANET[k] ?? KIND_HOUSE[k])
    expect(own.every((x) => x !== undefined)).toBe(true)
    expect(new Set(own).size).toBe(13)
    // Something in saju speaks for every kind.
    const forIt: Record<string, Partial<KindDay>> = {
      date: { ties: { day: { do: '지지육합', net: 2 } } },
      family: { ties: { year: { do: '반합', net: 2 } } },
      friends: { god: '비견' },
      work: { ties: { month: { do: '지지삼합', net: 2 } } },
      project: { ties: { time: { do: '지지육합', net: 2 } } },
      favor: { helper: 2 },
      talk: { god: '식신' },
      chores: { god: '정재' },
      paper: { god: '정관' },
      study: { god: '정인' },
      sport: { stage: '임관' },
      travel: { stars: { charm: false, learning: false, travel: true } },
      rest: { stage: '묘' },
    }
    for (const k of KIND_IDS) {
      expect(sajuOf(day(forIt[k]), k).side, k).toBe('do')
      for (const other of KIND_IDS)
        if (other !== k) expect(sajuOf(day(forIt[k]), other).side, `${k} ${other}`).toBeNull()
    }
  })

  it('takes the stars from the engine: 도화 and 역마 from the birth day, 문창 from its stem', () => {
    const team = [
      ['申子辰', '酉', '寅'],
      ['寅午戌', '卯', '申'],
      ['巳酉丑', '午', '亥'],
      ['亥卯未', '子', '巳'],
    ] as const
    const learn = {
      甲: '巳',
      乙: '午',
      丙: '申',
      丁: '酉',
      戊: '申',
      己: '酉',
      庚: '亥',
      辛: '子',
      壬: '寅',
      癸: '卯',
    }
    for (const [stem, at] of Object.entries(learn))
      for (const [borns, charm, travel] of team)
        for (const born of borns)
          for (const x of '子丑寅卯辰巳午未申酉戌亥')
            expect(dayStars(stem, born, x), `${stem}${born} ${x}`).toEqual({
              charm: x === charm,
              learning: x === at,
              travel: x === travel,
            })
  })

  it('knows the strong, the weak and the resting animals of every stem', () => {
    const at = (stem: string, stage: string) =>
      [...'子丑寅卯辰巳午未申酉戌亥'].filter((b) => getTwelveStage(stem, b) === stage).join('')
    const table: Record<string, string> = {
      甲: '寅卯申酉未',
      乙: '卯寅酉申戌',
      丙: '巳午亥子戌',
      丁: '午巳子亥丑',
      戊: '巳午亥子戌',
      己: '午巳子亥丑',
      庚: '申酉寅卯丑',
      辛: '酉申卯寅辰',
      壬: '亥子巳午辰',
      癸: '子亥午巳未',
    }
    for (const [stem, row] of Object.entries(table))
      expect(['임관', '왕지', '절', '태', '묘'].map((s) => at(stem, s)).join(''), stem).toBe(row)
  })
})

describe('saju', () => {
  it('파 or 해 alone crosses nothing out; 충, 형 and 원진 do', () => {
    for (const [kind, sign] of Object.entries(KIND_SIGN) as [keyof typeof KIND_SIGN, 'day'][]) {
      const side = (leave: '지지충') =>
        sajuOf(day({ ties: { [sign]: { leave, net: -2 } } }), kind!).side
      for (const t of ['지지충', '지지형', '원진'] as const)
        expect(side(t as '지지충')).toBe('leave')
      for (const t of ['지지파', '지지해'] as const) expect(side(t as '지지충')).toBeNull()
    }
  })

  it('a match that is worth less than one point says nothing, and is not silent either', () => {
    const d = day({ ties: { day: { do: '반합', net: 0.6 } } })
    expect(sajuOf(d, 'date').side).toBeNull()
    expect(silentOn(d, 'date', 'leave')).toBe(false)
    expect(silentOn(d, 'date', 'do')).toBe(true)
  })

  it('exercise: no good day on a hard element or on 양인, not even by Mars alone', () => {
    const mars = sky(angle('Moon', 'trine', 'Mars'))
    expect(sajuOf(day({ stage: '왕지', stem: '乙' }), 'sport').side).toBe('do')
    for (const over of [
      { stage: '임관', animalElement: 'hard' },
      { stage: '왕지', stem: '甲' },
    ] as Partial<KindDay>[]) {
      const d = day({ ...over, sky: mars })
      expect(sajuOf(d, 'sport').side).toBeNull()
      expect(silentOn(d, 'sport', 'do')).toBe(false)
      expect(extraSky(d, 'talk')?.kind).not.toBe('sport')
    }
    // A weak animal whose element helps the reader is nothing against it.
    expect(sajuOf(day({ stage: '절' }), 'sport').side).toBe('leave')
    expect(sajuOf(day({ stage: '절', animalElement: 'helps' }), 'sport').side).toBeNull()
  })

  it('no talk on 양인, and none by Western astrology alone on a hard 비견 day', () => {
    expect(sajuOf(day({ god: '식신', stage: '왕지' }), 'talk').side).toBeNull()
    expect(sajuOf(day({ god: '식신', stage: '왕지', stem: '乙' }), 'talk').side).toBe('do')
    expect(silentOn(day({ god: '겁재', godSide: 'leave' }), 'talk', 'do')).toBe(false)
  })

  it('making things: the birth hour, or 편재 when it is unknown', () => {
    const tie = { ties: { time: { do: '지지육합' as const, net: 2 } } }
    expect(sajuOf(day({ ...tie, god: '정인' }), 'project').why).toMatchObject({ by: 'tie' })
    expect(sajuOf(day({ god: '편재' }), 'project').side).toBeNull()
    expect(sajuOf(day({ ...tie, timed: false, god: '편재' }), 'project').why).toEqual({
      by: 'element',
    })
    expect(sajuOf(day({ ...tie, timed: false, god: '정인' }), 'project').side).toBeNull()
    // 정재 and 편재 cannot be told apart when the day stem itself is not sure.
    expect(sajuOf(day({ timed: false, god: '편재', exact: false }), 'project').side).toBeNull()
    expect(sajuOf(day({ timed: false, god: '정재', exact: false }), 'chores').side).toBeNull()
  })

  it('도화: not on a day that holds anything against the birth-day animal, not under 19', () => {
    const stars = { charm: true, learning: false, travel: false }
    expect(sajuOf(day({ stars }), 'date')).toMatchObject({ side: 'do', star: true })
    for (const leave of ['지지충', '지지형', '원진', '지지파', '지지해'] as const) {
      const d = day({ stars, ties: { day: { leave, net: -0.5 } } })
      expect(sajuOf(d, 'date').side, leave).toBeNull()
      expect(silentOn(d, 'date', 'do'), leave).toBe(false)
    }
    expect(sajuOf(day({ stars, minor: true }), 'date').side).toBeNull()
    // A match is the bigger reason of the two.
    const both = day({ stars, ties: { day: { do: '지지육합', net: 3 } } })
    expect(sajuOf(both, 'date').why).toMatchObject({ by: 'tie' })
  })

  it('문창 and 역마: not on 충, 형 or 원진 with the birth day', () => {
    const learning = { charm: false, learning: true, travel: false }
    const travel = { charm: false, learning: false, travel: true }
    expect(sajuOf(day({ stars: learning }), 'study')).toMatchObject({ side: 'do', star: true })
    expect(sajuOf(day({ stars: learning, rubs: true }), 'study').side).toBeNull()
    expect(sajuOf(day({ stars: travel }), 'travel')).toMatchObject({ side: 'do', star: false })
    const rub = day({ stars: travel, rubs: true, sky: sky(angle('Moon', 'trine', 'Venus')) })
    expect(sajuOf(rub, 'travel').side).toBeNull()
    // Western astrology alone gives no trip on such a day either (Libra on the 3rd house: Venus).
    expect(skyOf(rub, 'travel').word).toBe('help')
    expect(silentOn(rub, 'travel', 'do')).toBe(false)
    // 문창 on a day whose learning element is hard: saju says neither, and is not silent.
    const two = day({ stars: learning, god: '편인', godSide: 'leave' })
    expect(sajuOf(two, 'study').side).toBeNull()
    expect(silentOn(two, 'study', 'do')).toBe(false)
  })

  it('under 19: no friends against the birth day, no study against the birth month', () => {
    const friends = { god: '비견', ties: { day: { leave: '지지충' as const, net: -2 } } }
    const study = { god: '정인', ties: { month: { leave: '원진' as const, net: -2 } } }
    expect(sajuOf(day(friends), 'friends').side).toBe('do')
    expect(sajuOf(day(study), 'study').side).toBe('do')
    expect(sajuOf(day({ ...friends, minor: true }), 'friends').side).toBeNull()
    expect(sajuOf(day({ ...study, minor: true }), 'study').side).toBeNull()
    expect(silentOn(day({ ...friends, minor: true }), 'friends', 'do')).toBe(false)
    expect(silentOn(day({ ...study, minor: true }), 'study', 'do')).toBe(false)
  })
})

describe('Western astrology', () => {
  it('never speaks against favors, paperwork, exercise, trips and rest', () => {
    const hard = ['square', 'opposition'] as const
    for (const kind of ['favor', 'paper', 'sport'] as const)
      for (const a of hard)
        expect(skyOf(day({ sky: sky(angle('Moon', a, KIND_PLANET[kind]!)) }), kind).word).toBe(
          'touch'
        )
    for (const kind of ['travel', 'rest'] as const)
      for (const target of ['Venus', 'Moon'])
        for (const body of ['Moon', 'Mars'])
          for (const a of ['conjunction', ...hard] as const) {
            const d = day({
              sky: sky(angle(body, a, target, '12:00', { house: KIND_HOUSE[kind]! })),
            })
            const moon = day({ sky: { ...d.sky, moon: { [KIND_HOUSE[kind]!]: 1080 } } })
            expect(skyOf(d, kind).word).not.toBe('against')
            expect(skyOf(moon, kind).word).not.toBe('against')
          }
    // Saju never crosses out a favor, a trip or rest.
    for (const kind of ['favor', 'travel', 'rest'] as const)
      for (const god of ['비견', '상관', '정재', '편관', '정인'])
        expect(
          sajuOf(day({ god, godSide: 'leave', stage: '절', rubs: true }), kind).side
        ).toBeNull()
  })

  it('counts from 6 am; a good and a hard angle on one day are mixed', () => {
    const at = (time: string) =>
      skyOf(day({ sky: sky(angle('Moon', 'trine', 'Venus', time)) }), 'date')
    expect(at('05:59').word).toBe('night')
    expect(at('06:00').word).toBe('help')
    const good = angle('Moon', 'trine', 'Venus', '08:00')
    const bad = angle('Mars', 'square', 'Venus', '20:00')
    expect(skyOf(day({ sky: sky(good, bad) }), 'date').word).toBe('mixed')
    expect(skyOf(day({ sky: sky(bad) }), 'date').word).toBe('against')
    expect(skyOf(day({ sky: sky({ ...bad, time: '03:00' }, good) }), 'date').word).toBe('help')
  })

  it('Moon in the house: 8 h 50 min is short, 9 h counts, and it needs an angle to a planet', () => {
    // Rising Leo: the 11th house is Gemini, its ruler Mercury.
    const inside = (minutes: number, ...angles: SkyAngle[]) =>
      skyOf(day({ sky: { ...sky(...angles), moon: { 11: minutes } } }), 'friends')
    const from = { house: 11 }
    expect(inside(530).word).toBe('short')
    expect(inside(540)).toMatchObject({ word: 'place', source: 'moon' })
    expect(inside(540, angle('Moon', 'trine', 'Jupiter', '12:00', from))).toMatchObject({
      word: 'help',
      source: 'moon',
    })
    expect(inside(540, angle('Moon', 'square', 'Jupiter', '12:00', from)).word).toBe('against')
    expect(inside(530, angle('Moon', 'trine', 'Jupiter', '12:00', from)).word).toBe('short')
    // The rising point and the midheaven are no planets.
    for (const target of ['Ascendant', 'MC'])
      expect(inside(1080, angle('Moon', 'sextile', target, '12:00', from)).word).toBe('place')
    // An angle from another house, or of another body, is not the Moon in the house.
    expect(inside(1080, angle('Moon', 'trine', 'Jupiter', '12:00', { house: 10 })).word).toBe(
      'place'
    )
    // Meeting Mars or Saturn says nothing for a house.
    for (const target of ['Mars', 'Saturn'])
      expect(inside(1080, angle('Moon', 'conjunction', target, '12:00', from)).word).toBe('place')
  })

  it('the ruler of the house: all twelve rising signs, traditional rulers', () => {
    const SIGNS =
      'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(
        ' '
      )
    SIGNS.forEach((asc, i) => {
      const rulers = houseRulers(asc)!
      for (let h = 1; h <= 12; h++)
        expect(rulers[h], `${asc} ${h}`).toBe(
          (SIGN_RULERS_BY_SIGN as Record<string, string>)[SIGNS[(i + h - 1) % 12]]
        )
      for (const [kind, house] of Object.entries(KIND_HOUSE) as [
        keyof typeof KIND_HOUSE,
        number,
      ][]) {
        const d = (a: SkyAngle) => day({ sky: { ...sky(a), rulers } })
        expect(skyOf(d(angle('Moon', 'trine', rulers[house])), kind!)).toMatchObject({
          word: 'help',
          source: 'ruler',
        })
      }
    })
    expect(houseRulers('Nowhere')).toBeNull()
  })

  it('what counts with a ruler', () => {
    const w = (ruler: string, body: string, a: SkyAngle['aspect']) =>
      skyOf(
        day({ sky: { ...sky(angle(body, a, ruler)), rulers: { ...SKY.rulers!, 11: ruler } } }),
        'friends'
      ).word
    expect(w('Saturn', 'Moon', 'trine')).toBe('help')
    expect(w('Saturn', 'Moon', 'square')).toBe('against')
    expect(w('Saturn', 'Moon', 'conjunction')).toBe('touch')
    expect(w('Mars', 'Moon', 'conjunction')).toBe('touch')
    expect(w('Venus', 'Moon', 'conjunction')).toBe('help')
    expect(w('Mercury', 'Mars', 'conjunction')).toBe('against')
    expect(w('Jupiter', 'Venus', 'square')).toBe('touch')
  })

  it('Moon in the house and ruler: yes and no together are mixed', () => {
    const d = day({
      sky: {
        ...sky(
          angle('Moon', 'trine', 'Jupiter', '10:00', { house: 11 }),
          angle('Sun', 'square', 'Mercury', '15:00')
        ),
        moon: { 11: 1080 },
      },
    })
    expect(skyOf(d, 'friends').word).toBe('mixed')
  })

  it('exercise does not count a meeting the sentence of the mark calls a bad spot', () => {
    const meet = sky(angle('Moon', 'conjunction', 'Mars'))
    expect(skyOf(day({ sky: meet }), 'sport').word).toBe('help')
    expect(skyOf(day({ sky: meet, badSpots: new Set(['Moon|Mars']) }), 'sport').word).toBe('touch')
  })

  it('no birth time: no houses, no birth Moon, no hour animal, and only angles that stay on the date', () => {
    const d = (over: Partial<DaySky>) => day({ timed: false, sky: { ...NO_TIME, ...over } })
    for (const kind of KIND_IDS) {
      const says = skyOf(d({ angles: [angle('Moon', 'trine', 'Moon')] }), kind).word
      expect(says, kind).toBe(KIND_HOUSE[kind] || kind === 'family' ? 'unknown' : 'none')
    }
    expect(skyOf(d({ maybe: new Set(['Venus']) }), 'date').word).toBe('unknown')
    const safe = { angles: [angle('Moon', 'trine', 'Venus', '07:10', { latest: '19:40' })] }
    expect(skyOf(d(safe), 'date').word).toBe('help')
    const across = { angles: [angle('Moon', 'trine', 'Venus', '04:10', { latest: '07:40' })] }
    expect(skyOf(d(across), 'date').word).toBe('unknown')
    const early = { angles: [angle('Moon', 'trine', 'Venus', '00:10', { latest: '04:40' })] }
    expect(skyOf(d(early), 'date').word).toBe('night')
    // A sure angle meets an opposite one that only some hours of birth have: mixed for them, so not known.
    const loose = (time: string, latest: string, aspect: SkyAngle['aspect'] = 'square') =>
      skyOf(d({ ...safe, loose: [angle('Sun', aspect, 'Venus', time, { latest })] }), 'date').word
    expect(loose('13:30', '15:00')).toBe('unknown')
    expect(loose('02:00', '07:00')).toBe('unknown')
    expect(loose('01:00', '04:00')).toBe('help')
    expect(loose('13:30', '15:00', 'trine')).toBe('help')
    const hard = { angles: [angle('Moon', 'square', 'Venus', '07:10', { latest: '19:40' })] }
    const kind = { loose: [angle('Sun', 'trine', 'Venus', '13:30', { latest: '15:00' })] }
    expect(skyOf(d(hard), 'date').word).toBe('against')
    expect(skyOf(d({ ...hard, ...kind }), 'date').word).toBe('unknown')
    // The same for a sure angle that comes after six for some hours of birth only.
    const split = angle('Sun', 'square', 'Venus', '05:00', { latest: '06:40' })
    expect(skyOf(d({ angles: [split, ...safe.angles] }), 'date').word).toBe('unknown')
    // The place of birth is missing, the time is known: planets yes, houses no.
    const nowhere = day({
      sky: { ...safe, maybe: new Set(), moon: null, rulers: null, missing: 'place' },
    })
    expect(skyOf(nowhere, 'date').word).toBe('help')
    expect(skyOf(nowhere, 'friends').word).toBe('unknown')
  })
})

describe('the extra line', () => {
  const venus = angle('Moon', 'trine', 'Venus', '21:10')
  it('names the first true Western reason for another kind', () => {
    expect(extraSky(day({ sky: sky(venus) }), 'travel')).toMatchObject({
      kind: 'date',
      word: 'help',
    })
    expect(extraSky(day({ sky: sky(venus) }), 'date')?.kind).not.toBe('date')
    const easy = day({ k: 'easy', sky: sky(angle('Moon', 'square', 'Venus')) })
    expect(extraSky(easy, 'rest')).toMatchObject({ kind: 'date', word: 'against' })
  })
  it('shows no office, no form and no chore on Christmas and the like, and no rest on a good day', () => {
    const on = (x: Parameters<typeof day>[0]) => KIND_IDS.filter((k) => !canShow(day(x), k))
    expect(on({})).toEqual([])
    expect(on({ free: true })).toEqual(['work'])
    expect(on({ free: true, shut: true })).toEqual(['work', 'chores', 'paper'])
    expect(on({ k: 'good' })).toEqual(['rest'])
  })

  it('never tells anybody to put the family off on Christmas and the like', () => {
    const off = { free: true, shut: true } as const
    expect(canShow(day({ ...off, k: 'easy' }), 'family')).toBe(false)
    expect(canShow(day({ ...off, k: 'good' }), 'family', 'leave')).toBe(false)
    // A good day for family stays one, and so does a day off that is not a family holiday.
    expect(canShow(day({ ...off, k: 'good' }), 'family')).toBe(true)
    expect(canShow(day({ ...off, k: 'easy' }), 'family', 'do')).toBe(true)
    expect(canShow(day({ free: true, k: 'easy' }), 'family')).toBe(true)
    const moon = sky(angle('Moon', 'square', 'Moon'))
    expect(extraSky(day({ k: 'easy', sky: moon }), 'rest')?.kind).toBe('family')
    expect(extraSky(day({ ...off, k: 'easy', sky: moon }), 'rest')?.kind).not.toBe('family')
  })

  it('stays quiet when saju holds something against it, on a day off and where offices are closed', () => {
    const tie = { day: { leave: '지지파' as const, net: -0.4 } }
    const got = extraSky(day({ sky: sky(venus), ties: tie }), 'talk')
    expect(got?.kind).not.toBe('date')
    // Rising Cancer: Mars rules the 10th house and nothing else here.
    const work = {
      ...sky(angle('Moon', 'trine', 'Venus')),
      rulers: { ...SKY.rulers!, 3: 'Sun', 10: 'Venus' },
    }
    const none = { ties: tie, sky: work }
    expect(extraSky(day(none), 'talk')?.kind).toBe('work')
    expect(extraSky(day({ ...none, free: true }), 'talk')).toBeNull()
    const saturn = sky(angle('Moon', 'trine', 'Saturn'))
    const bare = {
      ...saturn,
      rulers: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, 'Sun'])),
    }
    expect(extraSky(day({ sky: bare }), 'talk')?.kind).toBe('paper')
    expect(extraSky(day({ sky: bare, shut: true }), 'talk')).toBeNull()
  })
})
