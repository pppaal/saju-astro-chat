/** The words of the thirteen kinds of days: complete in both languages, honest, and in everybody's words. */
import { describe, expect, it } from 'vitest'
import type { SkyAngle } from '@/lib/calendar-engine/daySky'
import { inferAspectPolarity } from '@/lib/calendar-engine/aspect-polarity'
import { KIND_HOUSE, KIND_IDS, KIND_PLANET } from '@/lib/calendar-engine/plain/dayKindRules'
import {
  KIND_THINGS,
  extraLine,
  heldNote,
  kindName,
  kindThings,
  kindTitle,
  noteLine,
  restNote,
  sajuLine,
  skyLine,
  skyNothing,
  type NoteId,
  type SajuFact,
  type SkyFact,
} from '@/lib/calendar-engine/plain/dayKinds'
import { honestyViolations } from '@/lib/calendar-engine/plain/plainCalendar'
import type { DayKind, KindId } from '@/lib/calendar-engine/plain/plainTypes'
import { ui } from '@/lib/calendar-engine/plain/plainWords'
import { jargonHits } from '../../../helpers/plainEnWords'

const L2 = ['en', 'ko'] as const
const angle = (
  body: string,
  aspect: SkyAngle['aspect'],
  target: string,
  time = '14:10'
): SkyAngle => ({
  body,
  target,
  aspect,
  time,
  house: null,
  polarity: inferAspectPolarity(aspect, body, target),
})

/** Every sentence this module can write, once per kind, age and case: [what, en, ko]. */
function everything(): [string, string, string][] {
  const out: [string, string, string][] = []
  const add = (what: string, f: (L: 'en' | 'ko') => string) => out.push([what, f('en'), f('ko')])
  const base: Omit<SkyFact, 'word'> = { timed: true, missing: null, young: false }
  for (const young of [false, true])
    for (const kind of KIND_IDS) {
      const at = `${kind}${young ? ' under 19' : ''}`
      add(`name ${at}`, (L) => kindName(kind, young, L))
      for (const k of ['best', 'good', 'ordinary'] as DayKind[])
        add(`title ${at} ${k}`, (L) => kindTitle(kind, k, 'do', young, L))
      add(`title ${at} leave`, (L) => kindTitle(kind, 'easy', 'leave', young, L))
      add(`held ${at}`, (L) => heldNote(kind, young, L))
      const targets = KIND_PLANET[kind] ? [KIND_PLANET[kind]!] : ['Sun', 'Moon', 'Venus', 'Saturn']
      const sources = KIND_PLANET[kind] ? (['planet'] as const) : (['moon', 'ruler'] as const)
      for (const target of targets)
        for (const source of sources)
          for (const timed of [true, false])
            for (const [word, body, aspect] of [
              ['help', 'Moon', 'trine'],
              ['help', 'Venus', 'conjunction'],
              ['against', 'Moon', 'square'],
              ['against', 'Mars', 'conjunction'],
              ['touch', 'Moon', 'conjunction'],
              ['touch', 'Sun', 'opposition'],
            ] as const)
              for (const more of [{}, { over: true }, { marked: true }])
                add(`sky ${at} ${source} ${word} ${target}`, (L) =>
                  skyLine(
                    kind,
                    {
                      ...base,
                      ...more,
                      young,
                      timed,
                      word,
                      source,
                      angle: angle(body, aspect, target),
                    },
                    L
                  )
                )
      for (const word of ['mixed', 'none', 'unknown'] as const)
        add(`sky ${at} ${word}`, (L) => skyLine(kind, { ...base, young, word, missing: 'time' }, L))
      add(`sky ${at} place`, (L) =>
        skyLine(kind, { ...base, word: 'unknown', missing: 'place' }, L)
      )
      if (KIND_HOUSE[kind])
        for (const word of ['short', 'place'] as const)
          add(`sky ${at} ${word}`, (L) =>
            skyLine(kind, { ...base, young, word, source: 'moon' }, L)
          )
      for (const timed of [true, false])
        for (const count of [1, 2])
          add(`sky ${at} night`, (L) =>
            skyLine(
              kind,
              {
                ...base,
                young,
                timed,
                count,
                word: 'night',
                angle: angle('Moon', 'trine', 'Venus', '03:12'),
              },
              L
            )
          )
      if (kind !== 'rest')
        for (const side of ['do', 'leave'] as const)
          if (side === 'do' || !['favor', 'paper', 'sport', 'travel'].includes(kind))
            for (const timed of [true, false])
              add(`extra ${at} ${side}`, (L) =>
                extraLine(kind, { angle: angle('Moon', 'trine', 'Mercury'), timed, young, side }, L)
              )
    }
  const tie = { x: '寅', y: '申', sign: 'year', tie: '지지충' } as const
  const facts: SajuFact[] = [
    { by: 'tie', fact: tie, twins: [] },
    { by: 'tie', fact: tie, twins: [{ ...tie, sign: 'day' }] },
    {
      by: 'element',
      day: '수',
      own: '금',
      means: ['Words come easier', '말이 잘 나와요'],
      standIn: false,
    },
    {
      by: 'element',
      day: '금',
      own: '금',
      means: ['Words come easier', '말이 잘 나와요'],
      standIn: true,
    },
    { by: 'helper' },
    { by: 'strong', own: '목' },
    { by: 'weak', own: '목' },
    { by: 'resting' },
    { by: 'charm', from: '辰' },
    { by: 'travel', from: '辰' },
    { by: 'learning', stem: '甲', own: '목' },
    { by: 'nothing' },
    { by: 'none', side: 'do' },
    { by: 'none', side: 'leave' },
  ]
  for (const f of facts) add(`saju ${f.by}`, (L) => sajuLine('寅', f, L))
  for (const id of [
    'both',
    'trip',
    'resting',
    'strong',
    'any',
    'nothingGood',
    'nothingToLeave',
  ] as NoteId[])
    add(`note ${id}`, (L) => noteLine(id, L))
  for (const side of ['do', 'leave'] as const)
    for (const missing of [null, 'time', 'place'] as const)
      add(`nothing ${side} ${missing}`, (L) => skyNothing(side, missing, L))
  for (const k of ['best', 'good'] as DayKind[])
    add(`any ${k}`, (L) => kindTitle('any', k, 'do', false, L))
  add('rest note', restNote)
  for (const kind of KIND_IDS)
    for (const [en, ko] of KIND_THINGS[kind]) out.push([`thing ${kind}`, en, ko])
  return out
}
const ALL = everything()

/** The one word the old lists forbid and the thirteenth kind is called by. */
const TRAVEL = { en: /^Travel$/, ko: /여행/g }

describe('the words of the kinds', () => {
  it('every kind has a name, all titles and three things, in both languages, for both ages', () => {
    for (const L of L2)
      for (const young of [false, true]) {
        const names = KIND_IDS.map((k) => kindName(k, young, L))
        expect(new Set(names).size).toBe(13)
        for (const kind of KIND_IDS)
          for (const free of [false, true])
            for (const side of ['do', 'leave'] as const)
              for (let turn = 0; turn < 9; turn++) {
                const three = kindThings(kind, { young, free, side, turn }, L)
                expect(three, `${kind} ${L} ${young} ${free} ${side}`).toHaveLength(3)
                expect(new Set(three).size).toBe(3)
              }
      }
    expect(kindTitle('date', 'good', 'do', false, 'en')).toBe('Good day for a date')
    expect(kindTitle('sport', 'best', 'do', false, 'ko')).toBe('운동하기 가장 좋은 날')
    expect(kindTitle('travel', 'mixed', 'do', false, 'en')).toBe('Okay day for a trip')
    expect(kindTitle('family', 'easy', 'leave', false, 'ko')).toBe('가족 모임은 다른 날에')
    expect(kindTitle('rest', 'easy', 'do', false, 'en')).toBe('Good day for rest')
  })

  it('a thing stands under one kind only', () => {
    for (const i of [0, 1]) {
      const seen = new Map<string, KindId>()
      for (const kind of KIND_IDS)
        for (const t of KIND_THINGS[kind]) {
          const word = String(t[i]).toLowerCase()
          expect(seen.get(word) ?? kind, word).toBe(kind)
          seen.set(word, kind)
        }
    }
    // Trips are not also a family plan or a day with friends.
    const others = KIND_IDS.filter((k) => k !== 'travel').flatMap((k) => KIND_THINGS[k])
    for (const [en, ko] of others) {
      expect(en).not.toMatch(/\btrips?\b|travel|train/i)
      expect(ko).not.toMatch(/여행|당일치기/)
    }
  })

  it('a thing never holds the dot that stands between the three things', () => {
    for (const kind of KIND_IDS)
      for (const t of KIND_THINGS[kind]) expect(`${t[0]}|${t[1]}`).not.toMatch(/·/)
  })

  it('golf is always the first word of exercise', () => {
    expect(kindThings('sport', { young: false, free: true, side: 'do', turn: 5 }, 'en')).toEqual([
      'golf',
      'the gym',
      'a hike',
    ])
    expect(kindThings('sport', { young: true, free: true, side: 'do', turn: 5 }, 'ko')).toEqual([
      '골프',
      '등산',
      '달리기',
    ])
  })

  it('a trip on a working day needs no day off, and one on a day off uses it', () => {
    for (let turn = 0; turn < 6; turn++) {
      const week = kindThings('travel', { young: false, free: false, side: 'do', turn }, 'en')
      const free = kindThings('travel', { young: false, free: true, side: 'do', turn }, 'en')
      for (const w of week) expect(KIND_THINGS.travel.find((t) => t[0] === w)).not.toContain('free')
      for (const w of free) expect(KIND_THINGS.travel.find((t) => t[0] === w)).toContain('free')
    }
  })

  it('names no office on a day it is closed', () => {
    for (let turn = 0; turn < 8; turn++)
      for (const L of L2) {
        const o = { young: false, side: 'do', turn } as const
        const office = L === 'en' ? 'renewing a passport' : '여권 갱신'
        expect(kindThings('paper', { ...o, free: true }, L)).not.toContain(office)
      }
    const week = [0, 1, 2].flatMap((turn) =>
      kindThings('paper', { young: false, side: 'do', turn, free: false }, 'en')
    )
    expect(week).toContain('renewing a passport')
  })

  it('under 19: a close friend and school, and nothing meant for grown-ups', () => {
    for (const L of L2)
      for (const kind of KIND_IDS)
        for (const free of [false, true])
          for (let turn = 0; turn < 9; turn++)
            for (const w of kindThings(kind, { young: true, free, side: 'do', turn }, L)) {
              const t = KIND_THINGS[kind].find((x) => x[L === 'ko' ? 1 : 0] === w)!
              expect(t, w).not.toContain('grown')
            }
    const said = ALL.filter(([w]) => /under 19/.test(w))
    for (const [w, en, ko] of said) {
      if (/ date /.test(` ${w} `)) {
        expect(en, w).not.toMatch(/\bdates?\b|\blove\b/i)
        expect(ko, w).not.toMatch(/데이트|사랑/)
      }
      expect(ko, w).not.toMatch(/회사/)
    }
  })
})

describe('the sentences', () => {
  const KO_BAN =
    /기운|흐름|결(?=[이을은])|에너지|같은 말|별자리|확인해 ?주|증명|돈|재물|투자|대출|건강|병원|질병|수면|소송|법적|계약|안전|사고|위험|반드시|틀림없|확실|경고|재앙|오늘/
  const EN_BAN =
    /\bagree|both say|proof|\bprove|\bconfirm|back each other|guarantee|definitely|energy|\bflow\b|the stars|the sky|\btoday\b|\bscore|\bhealth|\binjur|\btee time/i
  const LEFT = [
    /(?<!\()\bsaju\b(?! (?:hour )?pillars?\b)/i,
    /\bastrology\b(?<!Korean astrology)(?<!Western astrology)/,
    /\byour chart\b/,
    /[가-힣]|[㐀-鿿]/,
  ]
  it('use no banned word, no promise and no jargon', () => {
    const bad = ALL.flatMap(([w, en, ko]) => {
      const e = TRAVEL.en.test(en) ? '' : en
      const hits = [
        ...honestyViolations(e),
        ...jargonHits(e),
        ...(EN_BAN.exec(e) ?? []),
        ...LEFT.filter((r) => r.test(e)).map(String),
        ...(KO_BAN.exec(ko) ?? []),
      ]
      return hits.length ? [`${w} | ${en} | ${ko} | ${hits.join(', ')}`] : []
    })
    expect([...new Set(bad)]).toEqual([])
  })

  it('no birth planet without a word right behind it that says what it stands for, or its house', () => {
    // The same rule as RESIDUE in e2e/calendar-plain-words.spec.ts.
    for (const [w, en] of ALL.filter(([w]) => w.startsWith('sky'))) {
      expect(en, w).not.toMatch(/your birth [A-Z]\w+\b(?! \([a-z])/)
      if (/in your birth chart/.test(en)) expect(en, w).toContain('your house of')
    }
  })

  it('without a birth time no minute is told', () => {
    const f = {
      timed: false,
      missing: null,
      young: false,
      angle: angle('Moon', 'trine', 'Venus'),
    } as const
    for (const L of L2) {
      expect(skyLine('date', { ...f, word: 'help', source: 'planet' }, L)).not.toMatch(/\d/)
      expect(extraLine('date', { ...f, side: 'do' }, L)).not.toMatch(/\d/)
      expect(skyLine('date', { ...f, word: 'night', count: 1 }, L)).toMatch(
        L === 'ko' ? /6시 전/ : /before 6 am/
      )
    }
  })

  it('calls every reason a good angle or a meeting, also Mars and Saturn, which are mild with each other', () => {
    // 120 degrees between the two counts as nothing for the mark of a day (aspect-polarity.ts), and as help here.
    const mild = angle('Mars', 'trine', 'Saturn')
    expect(mild.polarity).toBe(0)
    const f = { word: 'help', angle: mild, source: 'ruler', timed: true, missing: null } as const
    expect(skyLine('travel', { ...f, young: false }, 'en')).toBe(
      'Western astrology: Mars makes a good angle to your birth Saturn (in charge of short trips) at 2:10 pm.'
    )
    expect(skyLine('travel', { ...f, young: false }, 'ko')).toContain('좋은 각도예요')
    // Venus at 90 degrees to Venus is neither.
    const flat = { ...f, word: 'touch', source: 'planet', angle: angle('Venus', 'square', 'Venus') }
    expect(skyLine('date', { ...flat, young: false } as SkyFact, 'en')).toMatch(
      /Venus makes an angle to your birth Venus \(love\).* We don’t count that either way\.$/
    )
  })

  it('names the thing it did not count, because the next line may speak for another one', () => {
    const f = { timed: true, missing: null, young: false } as const
    const early = angle('Moon', 'trine', 'Moon', '03:04')
    expect(skyLine('family', { ...f, word: 'night', count: 1, angle: early }, 'en')).toBe(
      'Western astrology: the only angle for family time was at 3:04 am, too early for us to count.'
    )
    expect(skyLine('family', { ...f, word: 'night', count: 1, angle: early }, 'ko')).toBe(
      '서양 점성술: 가족과 이어지는 각도는 오전 3:04에 지나가서 세지 않았어요.'
    )
    expect(skyLine('date', { ...f, young: true, word: 'night', count: 2 }, 'en')).toBe(
      'Western astrology: the only angles for seeing a close friend were before 6 am, too early for us to count.'
    )
    expect(skyLine('work', { ...f, word: 'mixed', angle: early }, 'en')).toBe(
      'Western astrology: good and hard angles for work on the same day, so we don’t count them.'
    )
    expect(skyLine('work', { ...f, word: 'mixed', angle: early }, 'ko')).toBe(
      '서양 점성술: 회사 일과 이어지는 좋은 각도와 나쁜 각도가 같이 있어서 세지 않았어요.'
    )
  })

  it('says plainly that there is nothing, the same words on the page and in the engine', () => {
    const none = { word: 'none', timed: true, missing: null, young: false } as const
    for (const L of L2) expect(skyLine('travel', none, L)).toBe(ui('skyNone', L))
    expect(ui('skyNone', 'en')).toBe('Western astrology: nothing for or against it that day.')
    expect(sajuLine('寅', { by: 'nothing' }, 'en')).toBe(
      'Korean astrology (saju): nothing on it that day.'
    )
  })

  it('an angle that lowers the day a little is not counted for the thing, and says so', () => {
    const f = { word: 'touch', source: 'planet', timed: true, missing: null, young: false } as const
    const hard = angle('Moon', 'square', 'Mars')
    expect(skyLine('sport', { ...f, angle: hard, marked: true }, 'en')).toMatch(
      / It lowers the day a little, but we don’t count it against exercise\.$/
    )
    const flat = angle('Venus', 'square', 'Venus')
    expect(skyLine('date', { ...f, angle: flat, marked: true }, 'en')).toMatch(
      / It lowers the day a little, but we don’t count it for or against a date\.$/
    )
  })

  it('reads like this', () => {
    const f = { timed: true, missing: null, young: false } as const
    const saturn = angle('Moon', 'trine', 'Saturn', '19:17')
    expect(skyLine('travel', { ...f, word: 'help', source: 'ruler', angle: saturn }, 'en')).toBe(
      'Western astrology: the Moon makes a good angle to your birth Saturn (in charge of short trips) at 7:17 pm.'
    )
    expect(skyLine('travel', { ...f, word: 'help', source: 'ruler', angle: saturn }, 'ko')).toBe(
      '서양 점성술: 오후 7:17에 달이 태어난 때의 토성(짧은 여행 담당)과 좋은 각도예요.'
    )
    const venus = angle('Moon', 'trine', 'Venus', '09:24')
    expect(skyLine('friends', { ...f, word: 'help', source: 'moon', angle: venus }, 'en')).toBe(
      'Western astrology: the Moon is in your house of friends and makes a good angle to Venus in your birth chart (9:24 am).'
    )
    // The Sun and the Moon keep their "the" at both ends of the sentence.
    const moon = angle('Moon', 'trine', 'Moon', '20:18')
    expect(skyLine('rest', { ...f, word: 'help', source: 'moon', angle: moon }, 'en')).toBe(
      'Western astrology: the Moon is in your house of rest and makes a good angle to the Moon in your birth chart (8:18 pm).'
    )
    const mars = angle('Moon', 'conjunction', 'Mars', '10:20')
    expect(skyLine('sport', { ...f, word: 'help', source: 'planet', angle: mars }, 'ko')).toBe(
      '서양 점성술: 오전 10:20에 달이 태어난 때의 화성(몸 쓰는 일)과 만나요.'
    )
    expect(sajuLine('寅', { by: 'travel', from: '辰' }, 'en')).toBe(
      'Korean astrology (saju): it’s a Tiger day. For someone born on a Dragon day, the Tiger stands for being on the move.'
    )
    expect(sajuLine('巳', { by: 'learning', stem: '甲', own: '목' }, 'ko')).toBe(
      '사주: 뱀의 날이에요. 나무(甲) 날에 태어난 사람에게 뱀은 읽기와 쓰기를 뜻해요 (문창).'
    )
    const twins = { x: '寅', y: '申', sign: 'day', tie: '지지충' } as const
    expect(
      sajuLine('寅', { by: 'tie', fact: { ...twins, sign: 'year' }, twins: [twins] }, 'en')
    ).toBe(
      'Korean astrology (saju): it’s the day of the Tiger, the opposite of your two Monkeys (family and love).'
    )
    const talk = angle('Moon', 'sextile', 'Mercury', '14:10')
    expect(extraLine('talk', { ...f, angle: talk, side: 'do' }, 'ko')).toBe(
      '서양 점성술로는 대화하기에도 좋은 날이에요 (오후 2:10, 달과 수성).'
    )
    expect(extraLine('talk', { ...f, angle: talk, side: 'leave' }, 'en')).toBe(
      'By Western astrology a hard talk is better another day, too (Moon and Mercury, 2:10 pm).'
    )
    // The same planet twice: which one is the birth planet has to be said ('달과 달' says nothing).
    const moons = angle('Moon', 'trine', 'Moon', '14:10')
    expect(extraLine('family', { ...f, angle: moons, side: 'do' }, 'ko')).toBe(
      '서양 점성술로는 가족과 보내기에도 좋은 날이에요 (오후 2:10, 달과 태어난 때의 달).'
    )
    expect(extraLine('family', { ...f, angle: moons, side: 'do' }, 'en')).toBe(
      'By Western astrology it is also a good day for family time (Moon and your birth Moon, 2:10 pm).'
    )
  })
})
