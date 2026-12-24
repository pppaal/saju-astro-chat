/**
 * Every "why" of the report. `plain` says what a reader sees at once, in everyday words. `exact` names
 * the rule with its technical words and stands behind the second tap.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { Bi, Span, VersionId, Why } from '../types'
import type { ReportFacts } from '../facts'
import { signIndex, signOf } from '../facts/context'
import type { DayReason, GoodDay } from '../facts/days'
import { monthOf } from '../facts/dates'
import { roleOf, type LoveSignId, type RoleId, type SajuMonth } from '../facts/months'
import type { HeavyBody, HeavyWeek } from '../facts/heavy'
import type { PathStep } from '../facts/path'
import { middleOf, type ReturnFacts, type SeatLink } from '../facts/around'
import { skyHolds, type MeetingWindow } from '../facts/windows'
import type { AskSky } from '../facts/work'
import type { MoneyStretch } from '../facts/money'
import { STEM_IMAGE } from '../text/habits'
import { ROLE_MEANS } from '../text/monthRows'
import { HEAVY_BODY, YEAR_SEAT, YEAR_SEAT_MORE } from '../text/parts'
import { NO_WORK_KNOWN, SEATS, WORK_OF_PLANET } from '../text/person'
import { PLACES, type Place } from '../text/places'
import { LATER_AGE, LATER_PLACES } from '../text/later'
import { anElement, elementAct, MONEY_OF } from '../text/elements'
import {
  anAnimal,
  ANIMAL,
  b,
  BRANCH,
  cap,
  capBi,
  dateWords,
  ELEMENT,
  fill,
  listBi,
  join,
  monthWord,
  pillarName,
  PLANET,
  PLANET_FOR,
  POINT,
  POINT_LATER,
  POINT_YOUNG,
  ROLE_NAME,
  SAJU_BRANCHES,
  SIGN,
  STEM,
  STEM_ELEMENT,
  TECH_POINT,
  why,
} from '../words'
import { mostOf, type Reach } from './month'
import { pickOf } from './pick'

/** Somebody of this age may have stopped working: nothing speaks of a boss or a career. */
export const isLater = (f: ReportFacts): boolean => f.context.ageOnJan1 >= LATER_AGE
const ageOf = (f: ReportFacts): 'young' | 'adult' | 'later' =>
  f.context.minor ? 'young' : isLater(f) ? 'later' : 'adult'
/** The table of the place, with other examples for somebody who may have stopped working. */
export function placeOf(f: ReportFacts): Place {
  if (!f.partner) throw new Error('no partner facts')
  return (isLater(f) && LATER_PLACES[f.partner.place]) || PLACES[f.partner.place]
}

export const seatOf = (f: ReportFacts): string => f.context.natal.dayBranch
/** 0 to 11: spreads the rows of a table over readers without any chance in it. */
export const seatIndex = (f: ReportFacts): number => SAJU_BRANCHES.indexOf(seatOf(f))

/** "Yang Fire" / "병화(丙)" */
const stemName = (stem: string): Bi => b(STEM[stem].en, `${STEM[stem].ko}(${stem})`)
const animalOf = (branch: string): Bi => ANIMAL[branch]
const anOf = (branch: string): Bi => b(anAnimal(branch), ANIMAL[branch].ko)

const HOW_NAMES: Readonly<Record<string, Bi>> = {
  천간합: b('upper letters combine', '천간합'),
  천간충: b('upper letters clash', '천간충'),
  지지육합: b('pair', '육합'),
  반합: b('half trio', '반합'),
  지지삼합: b('trio', '삼합'),
  지지충: b('clash', '충'),
  지지형: b('friction', '형'),
  지지파: b('break', '파'),
  지지해: b('harm', '해'),
  원진: b('dislike', '원진'),
}
/** Technical names in a row. "The Sun" at the front of a sentence is "the Sun" inside a list. */
const listOf = (items: readonly Bi[], sep = ', '): Bi =>
  b(items.map((x) => x.en.replace(/^The /, 'the ')).join(sep), items.map((x) => x.ko).join(', '))
const kindsText = (kinds: readonly string[]): Bi => {
  const known = [...new Set(kinds)].map((k) => HOW_NAMES[k]).filter(Boolean)
  return b(known.map((k) => k.en).join(', '), known.map((k) => k.ko).join(', '))
}

// ── the birth day and the year ─────────────────────────────────────

const BORN_ON: readonly [Bi, Bi] = [
  b(
    'You were born on {anSeat} day. Saju, the Korean way to read a birthday, reads your partner from that animal: {partner}.',
    '{seat}의 날에 태어났어요. 사주에서는 그 동물이 내 짝의 모습인데, {partner:이에요}.'
  ),
  b(
    'Your birthday was {anSeat} day. Saju, the Korean way to read a birthday, takes the partner from that animal: {partner}.',
    '태어난 날이 {seat}의 날이에요. 사주에서는 그 동물로 짝을 보는데, {partner:으로} 읽어요.'
  ),
]

/** How the animal of the year stands to the one of the birthday. */
export const yearLink = (f: ReportFacts): SeatLink | 'same' =>
  f.year.seat === 'none' && seatOf(f) === f.year.branch ? 'same' : f.year.seat

const linkName = (f: ReportFacts): Bi => {
  const link = yearLink(f)
  const relation: Readonly<Record<SeatLink | 'same', Bi>> = {
    join: b('pair', '육합'),
    half: f.year.seatKinds.includes('지지삼합') ? HOW_NAMES.지지삼합 : HOW_NAMES.반합,
    apart: b('trio without its middle', '삼합에서 가운데 글자가 빠짐'),
    clash: b('clash', '충'),
    rub: kindsText(f.year.seatKinds),
    same: b('same letter', '같은 글자'),
    none: b('no relation', '관계 없음'),
  }
  return relation[link]
}

export function yearWhy(f: ReportFacts, together = false): Why {
  const { year, branch } = f.year
  const seat = seatOf(f)
  const link = yearLink(f)
  const row = (pickOf(f, 'yearSeat', 2) ? YEAR_SEAT_MORE : YEAR_SEAT)[link]
  const v = {
    year: b(String(year), String(year)),
    anAnimal: anOf(branch),
    animal: animalOf(branch),
    seat: animalOf(seat),
    anSeat: anOf(seat),
    partner: SEATS[seat].partner,
    middle: animalOf(middleOf(seat, branch) ?? branch),
  }
  return why(
    join(
      fill(BORN_ON[pickOf(f, 'bornOn', 2)], v),
      fill(row.how, v),
      together ? row.together : row.reads
    ),
    fill(
      b(
        'Partner seat {seat} (lower letter of the birth day) and {branch}, the lower letter of {year}: {relation}.',
        '짝 자리인 일지 {seat:과} {year}년의 지지 {branch}: {relation}.'
      ),
      { ...v, seat: BRANCH[seat], branch: BRANCH[branch], relation: linkName(f) }
    )
  )
}

/** Why the year is of this kind: its element beside the one of the birthday, and for love the animals. */
export function kindWhy(f: ReportFacts, version: VersionId, animalsTold: boolean): Why {
  const { year, stem, branch, role } = f.year
  const { dayStem, dayBranch } = f.context.natal
  const link = yearLink(f)
  const v = {
    year: b(String(year), String(year)),
    theirs: anElement(STEM_ELEMENT[stem]),
    mine: anElement(STEM_ELEMENT[dayStem]),
    act: elementAct(STEM_ELEMENT[stem], STEM_ELEMENT[dayStem]),
    role: ROLE_MEANS[role],
    anAnimal: anOf(branch),
    animal: animalOf(branch),
    seat: animalOf(dayBranch),
    middle: animalOf(middleOf(dayBranch, branch) ?? branch),
  }
  const love = version !== 'young' && link !== 'none' && !animalsTold
  return why(
    join(
      fill(
        pickOf(f, 'kindWhy', 2)
          ? b(
              'Your birthday is {mine} day, and {year} is {theirs} year. {act}: in saju that makes it a year of {role}.',
              '내 생일은 {mine}의 날, {year}년은 {theirs}의 해예요. {act} 사주는 {role:을} 한 해의 주제로 봐요.'
            )
          : b(
              '{year} is {theirs} year, and you were born on {mine} day. {act}, so saju reads it as a year of {role}.',
              '{year}년은 {theirs}의 해이고, 나는 {mine}의 날에 태어났어요. {act} 사주에서는 {role:이} 주제인 해로 읽어요.'
            ),
        v
      ),
      love
        ? fill(
            b(
              'Love is read from the animal of your birthday, the {seat}.',
              '사랑은 태어난 날의 동물인 {seat:으로} 봐요.'
            ),
            v
          )
        : null,
      love ? fill((pickOf(f, 'yearSeat', 2) ? YEAR_SEAT_MORE : YEAR_SEAT)[link].how, v) : null
    ),
    join(
      fill(
        b(
          'Upper letter of {year}: {letter}, for the day letter {day} that is {role}.',
          '{year}년 천간 {letter}, 일간 {day} 기준으로 {role}.'
        ),
        { ...v, letter: stemName(stem), day: stemName(dayStem), role: ROLE_NAME[role] }
      ),
      love
        ? fill(
            b(
              'Lower letters {seat} and {branch}: {relation}.',
              '일지 {seat:과} 지지 {branch}: {relation}.'
            ),
            {
              seat: BRANCH[dayBranch],
              branch: BRANCH[branch],
              relation: linkName(f),
            }
          )
        : null
    )
  )
}

const TOUCHY: readonly [Bi, Bi] = [
  b(
    '{when} starts {anAnimal} month. It clashes with the partner spot in your chart. Old books read that as a month of friction, not as an ending.',
    '{when}부터 {animal}의 달이라 차트의 짝 자리와 부딪혀요. 옛 책은 끝이 아니라 티격태격하는 달로 읽어요.'
  ),
  b(
    '{anAnimal} month starts on {when}. That animal stands across from your {seat}, the partner spot. Old books read that as friction for a few weeks.',
    '{when}에 {animal}의 달이 시작돼요. 짝 자리인 내 {seat}의 맞은편 동물이에요. 옛 책은 몇 주 동안 티격태격하는 때로 읽어요.'
  ),
]

/** Why two people should go easy in these weeks. */
export function touchyWhy(f: ReportFacts, touchy: { from: string; branch: string }): Why {
  const seat = seatOf(f)
  return why(
    capBi(
      fill(TOUCHY[pickOf(f, 'touchyMonth', 2)], {
        when: dateWords.plain(touchy.from),
        anAnimal: anOf(touchy.branch),
        animal: animalOf(touchy.branch),
        seat: animalOf(seat),
      })
    ),
    fill(
      b(
        'Partner seat {seat} and month letter {branch}: clash.',
        '짝 자리인 일지 {seat:과} 월지 {branch}: 충.'
      ),
      { seat: BRANCH[seat], branch: BRANCH[touchy.branch] }
    )
  )
}

// ── place and person ───────────────────────────────────────────────

export function placeWhy(f: ReportFacts): Why {
  const p = f.partner
  if (!p) throw new Error('no partner facts')
  const place = placeOf(f)
  if (p.west && p.place.startsWith('h'))
    return why(
      fill(
        b(
          'In your chart {planet} stands for a partner. It sits in the area of {means}.',
          '내 차트에서 짝을 뜻하는 건 {planet:이에요}. {means}의 자리에 있어요.'
        ),
        { planet: PLANET[p.west.ruler], means: place.means }
      ),
      fill(
        b(
          'Sign on the 7th house: {sign}. Its ruler, {planet}, stands in house {house} (whole signs).',
          '7하우스의 별자리: {sign}. 그 주인인 {planet:이} {house}하우스에 있어요(홀사인).'
        ),
        {
          sign: SIGN[p.west.sign],
          planet: PLANET[p.west.ruler],
          house: b(String(p.west.house), String(p.west.house)),
        }
      )
    )
  const letter = p.introducer.letter
  const exact = letter
    ? fill(
        b(
          'Letter hidden in {seat}: {letter}. It also stands as an upper letter in your {pillar} pillar.',
          '{seat} 속에 숨은 글자 {letter:이} 내 {pillar} 기둥의 윗글자로도 나와 있어요.'
        ),
        {
          seat: BRANCH[p.seat],
          letter: stemName(letter),
          pillar: {
            older: b('year', '태어난 해'),
            friend: b('month', '태어난 달'),
            self: b('day', '태어난 날'),
            newer: b('hour', '태어난 시간'),
            nobody: b('', ''),
          }[p.introducer.id],
        }
      )
    : fill(
        b(
          'None of the letters hidden in {seat} stands as an upper letter in your chart.',
          '{seat} 속에 숨은 글자가 내 사주의 윗글자에는 없어요.'
        ),
        { seat: BRANCH[p.seat] }
      )
  if (!letter)
    return why(
      b(
        'Saju looks for the person who introduces you. Your chart names no one, so telling two friends does that job.',
        '사주는 누가 이어 주는지를 봐요. 내 차트엔 정해진 사람이 없어서, 친구 둘에게 말하는 걸로 대신해요.'
      ),
      exact
    )
  return why(
    fill(
      b(
        'Saju looks for the person who brings you together. In your chart that is {means}.',
        '사주는 누가 이어 주는지를 봐요. 내 차트에서는 {means:이에요}.'
      ),
      { means: place.means }
    ),
    exact
  )
}

/** The one job of the report: our example out of the planet's old list. */
export function whoOf(f: ReportFacts): Bi {
  const work = f.partner?.west?.work
  return work ? WORK_OF_PLANET[work].who[seatIndex(f) % 4] : NO_WORK_KNOWN
}

export function personWhy(f: ReportFacts): Why {
  const p = f.partner
  if (!p) throw new Error('no partner facts')
  const seat = { anSeat: anOf(p.seat), seat: animalOf(p.seat) }
  if (!p.west)
    return why(
      fill(
        b(
          'The manner and the build come from the {seat} of your birth day. A face needs the time and the place you were born.',
          '성격과 체격은 태어난 날의 {seat}에서 나와요. 얼굴은 태어난 시간과 장소가 있어야 알 수 있어요.'
        ),
        seat
      ),
      fill(b('Lower letter of the birth day: {seat}.', '일지: {seat}.'), { seat: BRANCH[p.seat] })
    )
  return why(
    fill(
      b(
        'The face comes from {sign}, the sign across from your rising sign. The build comes from your birth day, the work from {planet}.',
        '얼굴은 상승 별자리 맞은편의 {sign}에서, 체격은 태어난 날에서, 직업은 {planet}에서 나와요.'
      ),
      { sign: SIGN[p.west.sign], planet: PLANET[p.west.work] }
    ),
    fill(
      p.west.also.length
        ? b(
            '7th house: {sign}. {planet} and {also} stand in it, and {planet} is closest to the setting point. Day letter: {seat}.',
            '7하우스: {sign}. 그 안에 {also:과} 함께 {planet:이} 있고, {planet:이} 하강점에 가장 가까워요. 일지: {seat}.'
          )
        : p.west.workFrom === 'seventh'
          ? b(
              '7th house: {sign}. {planet} stands in it. Day letter: {seat}.',
              '7하우스: {sign}. 그 안에 {planet:이} 있어요. 일지: {seat}.'
            )
          : b(
              '7th house: {sign}, no planet in it, so its ruler {planet} counts. Day letter: {seat}.',
              '7하우스: {sign}. 그 안에 행성이 없어서 주인인 {planet:을} 봐요. 일지: {seat}.'
            ),
      {
        sign: SIGN[p.west.sign],
        planet: PLANET[p.west.work],
        also: listBi(p.west.also.map((x) => PLANET[x])),
        seat: BRANCH[p.seat],
      }
    )
  )
}

// ── days ───────────────────────────────────────────────────────────

const POINTS = { young: POINT_YOUNG, adult: POINT, later: POINT_LATER } as const
export const target = (f: ReportFacts, name: string): Bi =>
  POINTS[ageOf(f)][name] ??
  b(
    `the ${PLANET[name].en.replace(/^the /, '')} of your birth chart`,
    `태어날 때의 ${PLANET[name].ko}`
  )

type SkyReason = Extract<DayReason, { id: 'sky' }>
/** `on` is "On August 3" or "That day". */
function skySentence(f: ReportFacts, r: SkyReason, on: Bi, body: Bi): Bi {
  const v = { on, body, target: target(f, r.target) }
  const right = r.aspect === 'conjunction'
  const across = r.aspect === 'opposition'
  return fill(
    right
      ? b('{on} {body} stands right on {target}.', '{on} {body:이} {target}에 딱 와 있어요.')
      : across
        ? b(
            '{on} {body} stands across from {target}, on the partner side.',
            '{on} {body:이} {target}의 맞은편, 짝의 자리에 와 있어요.'
          )
        : b(
            '{on} {body} is at a friendly angle to {target}.',
            '{on} {body:이} {target:과} 좋은 각도에 있어요.'
          ),
    v
  )
}

const PAIR_DAY: Readonly<Record<'join' | 'half', readonly [Bi, Bi]>> = {
  join: [
    b(
      '{date} is {anAnimal} day, and the {animal} is the pair of your {seat}.',
      '{date:은} {animal}의 날이고, {animal:은} 내 {seat:과} 짝이에요.'
    ),
    b(
      '{date} belongs to the {animal}, the one that pairs up with your {seat}.',
      '{date:은} {animal}의 날인데, 내 {seat}의 짝이 되는 동물이에요.'
    ),
  ],
  half: [
    b(
      '{date} is {anAnimal} day, and the {animal} gets along with your {seat}.',
      '{date:은} {animal}의 날이고, {animal:은} 내 {seat:과} 사이가 좋아요.'
    ),
    b(
      'The animal of {date} is the {animal}, a good friend of your {seat}.',
      '{date}의 동물은 {animal:이고}, 내 {seat:과} 잘 지내는 동물이에요.'
    ),
  ],
}

/** The sentence before it already told how this animal and the reader's get along. */
const SAME_AS_MONTH = b(
  'The day itself is {anAnimal} day, too.',
  '그날은 {animal}의 날이기도 해요.'
)

/**
 * Reasons for days, in turn: the rule of a charm day is explained once and only named after that, and so
 * is an animal that the sentence before has just explained.
 */
export function dayWhys(f: ReportFacts): (day: GoodDay, explained?: string) => Why {
  const seat = seatOf(f)
  const start = pickOf(f, 'goodDays', 2)
  let pairs = 0
  let charms = 0
  const named = new Set<string>()
  const said = new Set<string>()
  // The first time a planet is named, its meaning stands beside it.
  const bodyOf = (name: string): Bi => {
    const first = !named.has(name)
    named.add(name)
    return (first && PLANET_FOR[name]) || PLANET[name]
  }
  return (day, explained) => {
    const p = dayPillarOf(day.date)
    const v = {
      date: dateWords.plain(day.date),
      anAnimal: anOf(p.branch),
      animal: animalOf(p.branch),
      seat: animalOf(seat),
    }
    const way = start + pairs
    if (day.reasons.slice(0, 2).some((r) => r.id === 'join' || r.id === 'half')) pairs += 1
    // A second planet adds nothing for the reader. It stands behind the tap.
    const told = day.reasons
      .slice(0, 2)
      .filter((r, i, all) => !i || r.id !== 'sky' || all[0].id !== 'sky')
    const plain = told.map((r, i) => {
      if ((r.id === 'join' || r.id === 'half') && p.branch === explained)
        return fill(SAME_AS_MONTH, v)
      if (r.id === 'join') return fill(PAIR_DAY.join[way % 2], v)
      if (r.id === 'half') return fill(PAIR_DAY.half[way % 2], v)
      if (r.id === 'charm') {
        charms += 1
        if (charms > 1) return fill(b('{date} is a charm day too.', '{date}도 도화일이에요.'), v)
        return fill(
          i === 0
            ? b(
                '{date} is a charm day for you. Old books say that people notice you more on such days.',
                '{date:은} 내 도화일이에요. 옛 책에서 사람들 눈에 잘 띈다고 하는 날이에요.'
              )
            : b(
                'It is also a charm day for you. Old books say that people notice you more on such days.',
                '내 도화일이기도 해요. 옛 책에서 사람들 눈에 잘 띈다고 하는 날이에요.'
              ),
          v
        )
      }
      const body = bodyOf(r.body)
      const dated = b(`On ${v.date.en}`, `${v.date.ko}엔`)
      const short = skySentence(f, r, b('That day', '그날'), body)
      if (i === 0 || said.has(short.en)) return skySentence(f, r, dated, body)
      said.add(short.en)
      return short
    })
    const exact = day.reasons.map((r) =>
      r.id === 'join'
        ? b('pair with the partner seat', '짝 자리와 육합')
        : r.id === 'half'
          ? b('half trio with the partner seat', '짝 자리와 반합')
          : r.id === 'charm'
            ? b('peach blossom day', '도화')
            : contactName(r.body, r.aspect, r.target)
    )
    return why(
      join(...plain),
      fill(b('{date}, day pillar {pillar}: {rest}.', '{date} 일진 {pillar}: {rest}.'), {
        date: v.date,
        pillar: pillarName(p.stem, p.branch),
        rest: listOf(exact, '; '),
      })
    )
  }
}
// ── months ─────────────────────────────────────────────────────────

/** Two ways to say each of the six signs: two good windows of one year never read the same. */
const LOVE: Readonly<Record<LoveSignId, { plain: readonly [Bi, Bi]; exact: Bi }>> = {
  joinBoth: {
    plain: [
      b(
        'The whole month, its animal and its element, pairs up with your birth day.',
        '{animal}의 달은 위아래 글자가 모두 내가 태어난 날과 짝이에요.'
      ),
      b(
        'Its element and its animal are both the pair of your birth day.',
        '{animal}의 달은 위 글자도 아래 글자도 내가 태어난 날의 짝이에요.'
      ),
    ],
    exact: b('day pillar combined above and below', '일주와 천간합·육합'),
  },
  join: {
    plain: [
      b('The {animal} is the pair of your {seat}.', '{animal}의 달은 내 {seat:과} 짝이에요.'),
      b(
        'The {animal} and your {seat} are one of the six old pairs.',
        '{animal:과} 내 {seat:은} 옛날부터 정해진 여섯 짝 가운데 하나예요.'
      ),
    ],
    exact: b('pair with the partner seat', '짝 자리와 육합'),
  },
  half: {
    plain: [
      b('The {animal} and your {seat} get along.', '{animal}의 달은 내 {seat:과} 사이가 좋아요.'),
      b(
        'The {animal} and your {seat} belong to the same three.',
        '{animal:과} 내 {seat:은} 잘 맞는 세 동물 가운데 둘이에요.'
      ),
    ],
    exact: b('half trio with the partner seat', '짝 자리와 반합'),
  },
  self: {
    plain: [
      b('Its element is the pair of yours.', '{animal}의 달은 위 글자가 내 글자와 짝이에요.'),
      b(
        'Its element pairs up with the one that stands for you.',
        '{animal}의 달은 위 글자가 나를 뜻하는 글자와 맞아요.'
      ),
    ],
    exact: b('upper letter combines with the day stem', '일간과 천간합'),
  },
  charm: {
    plain: [
      b(
        'It is the month of the year in which people notice you most.',
        '{animal}의 달은 한 해 가운데 내가 사람들 눈에 제일 잘 띄는 때예요.'
      ),
      b(
        'For your birth day that is the charm month, when people look twice.',
        '내가 태어난 날로 보면 {animal}의 달이 도화의 달이에요. 사람들이 한 번 더 봐요.'
      ),
    ],
    exact: b('peach blossom month', '도화의 달'),
  },
  clash: {
    plain: [
      b(
        'It clashes with your {seat}, so somebody can turn up all of a sudden.',
        '{animal}의 달은 내 {seat:과} 부딪혀서, 누가 갑자기 나타날 수 있어요.'
      ),
      b(
        'The {animal} stands across from your {seat}. Old books read that as a sudden meeting.',
        '{animal:은} 내 {seat}의 맞은편이에요. 옛 책은 갑작스러운 만남으로 읽어요.'
      ),
    ],
    exact: b('clash with the partner seat', '짝 자리와 충'),
  },
}
/** A couple is not looking for somebody new: the two signs about that are read for the two of them. */
const LOVE_TOGETHER: Partial<Record<LoveSignId, readonly [Bi, Bi]>> = {
  charm: [
    b(
      'It is your charm month: people like to be around you, and that includes yours.',
      '{animal}의 달은 내 도화의 달이에요. 사람들이 나와 있고 싶어 하고, 그 사람도 그래요.'
    ),
    b(
      'For your birth day that is the charm month, a good time to be looked at again.',
      '내가 태어난 날로 보면 {animal}의 달이 도화의 달이에요. 서로 다시 보기 좋은 때예요.'
    ),
  ],
  clash: [
    b(
      'It clashes with your {seat}, so change the evening on purpose: another place, another hour.',
      '{animal}의 달은 내 {seat:과} 부딪혀요. 그러니 일부러 다른 장소, 다른 시간으로 바꾸세요.'
    ),
    b(
      'The {animal} stands across from your {seat}, so an evening away from home is better than one at home.',
      '{animal:은} 내 {seat}의 맞은편이에요. 그러니 집보다 밖에서 보내는 저녁이 나아요.'
    ),
  ],
}
const IN_MONTH = [
  'In the old calendar these days belong to {anAnimal} month.',
  'These days fall in {anAnimal} month.',
] as const
const VENUS_IN: readonly [Bi, Bi] = [
  b(
    '{when} Venus, the planet for liking somebody, is in the part of your chart for {area}.',
    '{when} 호감을 뜻하는 금성이 차트의 {area} 자리에 있어요.'
  ),
  b(
    'Venus helps too: {when} it is in the part of your chart for {area}.',
    '{when} 금성도 차트의 {area} 자리에 있어요.'
  ),
]
/** A second month inside the same stay of Venus. */
const VENUS_STILL = b(
  'Venus is still in that part of your chart, so these days count as well.',
  '금성이 아직 차트의 그 자리에 있어서 이때도 좋아요.'
)
/** "From July 7 to August 6"; what reaches into another year is named by its one end in this year. */
function venusWhen(year: number, s: { from: string; to: string }): Bi {
  const own = (d: string) => d.startsWith(String(year))
  if (own(s.from) && own(s.to)) {
    const range = dateWords.range(s)
    return b(`from ${range.en}`, `${range.ko}에`)
  }
  return own(s.to)
    ? b(`until ${dateWords.plain(s.to).en}`, `${dateWords.plain(s.to).ko}까지`)
    : b(`from ${dateWords.plain(s.from).en}`, `${dateWords.plain(s.from).ko}부터`)
}
const VENUS_AREA: Readonly<Record<5 | 7 | 11, Bi>> = {
  5: b('fun and dating', '놀이와 데이트'),
  7: b('partners', '짝'),
  11: b('friends', '친구'),
}

/**
 * Why the weeks around a day are good ones. The day itself is explained in the scene. `seen` holds the
 * stays of Venus that a month before has told already.
 */
const NO_PLANET: readonly Bi[] = [
  b('No planet helps here, so count it as a maybe.', '도와주는 행성이 없으니 절반만 믿으세요.'),
  b(
    'Only saju points to these weeks, so it is a maybe.',
    '이때도 사주만 가리키니 절반만 믿으세요.'
  ),
  b('The planets add nothing here. A maybe.', '여기도 행성은 더하는 게 없어요. 절반만 믿으세요.'),
]

/** The planet that helps on the one day only, or none at all. Never "no planet" beside a day that has one. */
function maybeWhy(windows: readonly MeetingWindow[], w: MeetingWindow): Bi {
  const sky = w.day.reasons.find((r) => r.id === 'sky')
  if (sky && sky.id === 'sky')
    return fill(
      b(
        '{body} helps on {nth} only, so count it as a maybe.',
        '{body:은} {nth} 하루만 도와주니 절반만 믿으세요.'
      ),
      { body: capBi(PLANET[sky.body]), nth: dateWords.nth(w.day.date) }
    )
  return NO_PLANET[windows.filter((x) => x.strength === 'maybe' && x.from < w.from).length]
}

export function windowWhy(
  f: ReportFacts,
  windows: readonly MeetingWindow[],
  w: MeetingWindow,
  seen: Set<string>,
  together = false
): Why {
  const { date } = w.day
  const earlier = windows.filter((x) => x.from < w.from)
  // The same sign or the same planet can stand behind two windows: the second one is worded anew.
  const sign = (pickOf(f, 'windows', 2) + earlier.filter((x) => x.love[0] === w.love[0]).length) % 2
  const way = pickOf(f, 'pair', 2)
  const branch = w.pillar.charAt(1)
  const first = (together && LOVE_TOGETHER[w.love[0]]) || LOVE[w.love[0]].plain
  const v = {
    anAnimal: anOf(branch),
    animal: animalOf(branch),
    seat: animalOf(seatOf(f)),
    range: dateWords.range(w),
  }
  // Only what holds on the day that is named.
  const sky = w.sky.filter((s) => skyHolds(s, date))
  const house = sky.find((s) => s.id === 'venusHouse')
  const contact = sky.find((s) => s.id === 'contact')
  const second: Bi | null =
    house && house.id === 'venusHouse'
      ? seen.has(house.from)
        ? VENUS_STILL
        : capBi(
            fill(VENUS_IN[seen.size ? 1 : 0], {
              ...v,
              when: venusWhen(f.year.year, house),
              area: VENUS_AREA[house.house],
            })
          )
      : contact && contact.id === 'contact'
        ? fill(
            earlier.some((x) => x.sky.some((k) => k.id === 'contact' && k.date === contact.date))
              ? b(
                  'The good day for {body}, {date}, falls close to these days too.',
                  '{body:이} 좋은 {date:은} 이때와도 가까워요.'
                )
              : contact.aspect === 'conjunction'
                ? b(
                    'Around {date} {body} meets {target}.',
                    '{date} 무렵 {body:이} {target:과} 만나요.'
                  )
                : contact.aspect === 'opposition'
                  ? b(
                      'Around {date} {body} stands across from {target}.',
                      '{date} 무렵 {body:이} {target}의 맞은편에 와요.'
                    )
                  : b(
                      'Around {date} {body} makes a good angle to {target}.',
                      '{date} 무렵 {body:이} {target:과} 이루는 각도도 좋아요.'
                    ),
            {
              date: dateWords.plain(contact.date),
              body: PLANET[contact.body],
              target: target(f, contact.target),
            }
          )
        : null
  if (house && house.id === 'venusHouse') seen.add(house.from)
  return why(
    join(
      fill(b(`${IN_MONTH[way]} ${first[sign].en}`, first[sign].ko), v),
      second,
      w.strength === 'maybe' ? maybeWhy(windows, w) : null
    ),
    fill(b('{range}, month pillar {pillar}: {signs}.', '{range}, 월주 {pillar}: {signs}.'), {
      ...v,
      pillar: pillarName(w.pillar.charAt(0), branch),
      signs: listOf([
        ...w.love.map((x) => LOVE[x].exact),
        ...(!house && contact && contact.id === 'contact'
          ? [contactName(contact.body, contact.aspect, contact.target)]
          : []),
      ]),
    })
  )
}

/**
 * Why the headline names this month, on screen 1 and on the free page. The free page never says a day, so
 * it says "most of March" where the bought report says "from March 6".
 */
const TOP_TIE: Readonly<Record<LoveSignId, { single: Bi; with: Bi }>> = {
  joinBoth: {
    single: b(
      'You were born on {anSeat} day. In saju, the Korean way to read a birthday, that month is its full pair: the animal and the element both match.',
      '나는 {seat}의 날에 태어났어요. 사주에서 그달은 동물도 글자도 내 날과 꼭 맞는 짝이에요.'
    ),
    with: b(
      'You were born on {anSeat} day. In saju, the Korean way to read a birthday, that month is its full pair, and pairs are good for the two of you.',
      '나는 {seat}의 날에 태어났어요. 사주에서 그달은 내 날과 꼭 맞는 짝이라 둘이 보내기 좋아요.'
    ),
  },
  join: {
    single: b(
      'You were born on {anSeat} day, and in saju, the Korean way to read a birthday, the {animal} and the {seat} are a pair.',
      '나는 {seat}의 날에 태어났고, 사주에서 {animal:과} {seat:은} 짝이에요.'
    ),
    with: b(
      'You were born on {anSeat} day, and in saju, the Korean way to read a birthday, the {animal} and the {seat} are a pair. That is a good month for two.',
      '나는 {seat}의 날에 태어났고, 사주에서 {animal:과} {seat:은} 짝이에요. 둘이 보내기 좋은 달이에요.'
    ),
  },
  half: {
    single: b(
      'You were born on {anSeat} day, and in saju, the Korean way to read a birthday, the {animal} and the {seat} are friends.',
      '나는 {seat}의 날에 태어났고, 사주에서 {animal:과} {seat:은} 사이가 좋아요.'
    ),
    with: b(
      'You were born on {anSeat} day, and in saju, the Korean way to read a birthday, the {animal} and the {seat} are friends. Easy weeks for two.',
      '나는 {seat}의 날에 태어났고, 사주에서 {animal:과} {seat:은} 사이가 좋아요. 둘이 편한 때예요.'
    ),
  },
  self: {
    single: b(
      'You were born on {mine} day. In saju, the Korean way to read a birthday, the element of that month is the pair of yours.',
      '나는 {mine}의 날에 태어났어요. 사주에서 그달의 글자는 내 글자의 짝이에요.'
    ),
    with: b(
      'You were born on {mine} day. In saju, the Korean way to read a birthday, the element of that month is the pair of yours, a good sign for two.',
      '나는 {mine}의 날에 태어났어요. 사주에서 그달의 글자는 내 글자의 짝이라 둘에게 좋은 표시예요.'
    ),
  },
  charm: {
    single: b(
      'You were born on {anSeat} day. For you saju, the Korean way to read a birthday, calls that the month in which people look twice.',
      '나는 {seat}의 날에 태어났어요. 사주에서는 그달을 사람들이 나를 한 번 더 보는 달이라고 해요.'
    ),
    with: b(
      'You were born on {anSeat} day. For you saju, the Korean way to read a birthday, calls that the month in which people look twice. Yours does, too.',
      '나는 {seat}의 날에 태어났어요. 사주에서는 그달을 사람들이 나를 한 번 더 보는 달이라고 해요. 그 사람도요.'
    ),
  },
  clash: {
    single: b(
      'You were born on {anSeat} day. In saju, the Korean way to read a birthday, the {animal} stands across from the {seat}, and that is read as a sudden meeting.',
      '나는 {seat}의 날에 태어났어요. 사주에서 {animal:은} {seat}의 맞은편이라, 갑작스러운 만남으로 읽어요.'
    ),
    with: b(
      'You were born on {anSeat} day. In saju, the Korean way to read a birthday, the {animal} stands across from the {seat}, so do something you two never do.',
      '나는 {seat}의 날에 태어났어요. 사주에서 {animal:은} {seat}의 맞은편이라, 둘이 안 하던 걸 하기 좋아요.'
    ),
  },
}

/** The ties above that name both animals. */
const ANIMAL_TIES: ReadonlySet<LoveSignId> = new Set(['joinBoth', 'join', 'half'])
/** The animal that the reason for a headline month explains, for the reason of the day right after it. */
export const animalTold = (w: MeetingWindow) =>
  ANIMAL_TIES.has(w.love[0]) ? w.pillar.charAt(1) : undefined

/** Where a helping planet stands, said as it is: right on the point, across from it or at a friendly angle. */
const placeOfAspect = (aspect: string): 'on' | 'across' | 'angle' =>
  aspect === 'conjunction' ? 'on' : aspect === 'opposition' ? 'across' : 'angle'
const STANDS: Readonly<Record<'on' | 'across' | 'angle', Bi>> = {
  on: b('{body} also comes to {target} then.', '그때 {body}도 {target}에 와요.'),
  across: b(
    '{body} also stands across from {target} then.',
    '그때 {body}도 {target}의 맞은편에 와요.'
  ),
  angle: b(
    '{body} is also at a friendly angle to {target} then.',
    '그때 {body}도 {target:과} 좋은 각도예요.'
  ),
}

export function topWhy(
  f: ReportFacts,
  w: MeetingWindow,
  reach: Reach,
  together: boolean,
  dayWhy: (day: GoodDay) => Why
): Why {
  const { date } = w.day
  const month = monthOf(date)
  const branch = w.pillar.charAt(1)
  // A saju month starts around the 6th, so the first days of a calendar month belong to the one before.
  const early = !f.months.some(
    (m) => m.branch === branch && m.from <= date && date <= m.to && monthOf(m.from) === month
  )
  const v = {
    month: monthWord(month),
    date: dateWords.plain(date),
    anAnimal: anOf(branch),
    animal: animalOf(branch),
    seat: animalOf(seatOf(f)),
    anSeat: anOf(seatOf(f)),
    mine: anElement(STEM_ELEMENT[f.context.natal.dayStem]),
  }
  const when =
    reach === 'day'
      ? b('{date} falls in {anAnimal} month.', '{date:은} {animal}의 달 안에 있어요.')
      : early
        ? b(
            'The first days of {month} still belong to {anAnimal} month.',
            '{month} 초는 아직 {animal}의 달이에요.'
          )
        : b('Most of {month} is {anAnimal} month.', '{month:은} 거의 {animal}의 달이에요.')
  const sky = w.sky.filter((s) => skyHolds(s, date))
  const house = sky.find((s) => s.id === 'venusHouse')
  const contact = sky.find((s) => s.id === 'contact')
  const helper: Bi | null =
    reach === 'day'
      ? dayWhy(w.day).plain
      : house && house.id === 'venusHouse'
        ? fill(
            b(
              'Venus, the planet for liking somebody, is in the part of your chart for {area} then.',
              '그때 호감을 뜻하는 금성도 차트의 {area} 자리에 있어요.'
            ),
            { area: VENUS_AREA[house.house] }
          )
        : contact && contact.id === 'contact'
          ? fill(STANDS[placeOfAspect(contact.aspect)], {
              body: capBi(PLANET_FOR[contact.body] ?? PLANET[contact.body]),
              target: target(f, contact.target),
            })
          : null
  const signs = b(
    w.love.map((x) => LOVE[x].exact.en).join(', '),
    w.love.map((x) => LOVE[x].exact.ko).join(', ')
  )
  return why(
    join(fill(when, v), fill(TOP_TIE[w.love[0]][together ? 'with' : 'single'], v), helper),
    join(
      fill(b('Month pillar {pillar}: {signs}.', '월주 {pillar}: {signs}.'), {
        pillar: pillarName(w.pillar.charAt(0), branch),
        signs,
      }),
      reach === 'day' ? dayWhy(w.day).exact : null
    )
  )
}

/** Three ways to say it, in turn: the element of the month, the one of the reader, and what that stands for. */
const MEANS: readonly Bi[] = [
  b(
    '{month} is {theirs} month, and you were born on {mine} day. {act}, so old books read it as {role}.',
    '{month:은} {theirs}의 달이고, 나는 {mine}의 날에 태어났어요. {act} 옛 책은 {role:으로} 읽어요.'
  ),
  b(
    'Your birthday is {mine} day, {month} {theirs} month. {act}: for you that stands for {role}.',
    '내 생일은 {mine}의 날, {month:은} {theirs}의 달이에요. {act} 나에게는 {role:을} 뜻해요.'
  ),
  b(
    '{act}. That is {month}, {theirs} month, beside your birthday, {mine} day. In saju it means {role}.',
    '{act} {theirs}의 달인 {month:은} {mine}의 날에 태어난 나에게 {role:을} 뜻해요.'
  ),
]
/** Which of the ways comes next, and what was said already: two months of one role never read the same. */
export interface Telling {
  turn: number
  told: Set<string>
}
const meaningOf = (
  f: ReportFacts,
  month: number,
  m: { stem: string; role: RoleId },
  telling: Telling
): Bi => {
  const [mine, theirs] = [STEM_ELEMENT[f.context.natal.dayStem], STEM_ELEMENT[m.stem]]
  // "The two are alike" needs to come after the two.
  const ways = mine === theirs ? 2 : MEANS.length
  const act = elementAct(theirs, mine)
  // The last way opens with the act alone, and two roles can share one act.
  const key = (way: number) => (way === 2 ? act.en : `${m.role} ${way}`)
  let way = telling.turn % ways
  for (let i = 1; i < ways && telling.told.has(key(way)); i++) way = (way + 1) % ways
  telling.told.add(key(way))
  telling.turn += 1
  return capBi(
    fill(MEANS[way], {
      month: monthWord(month),
      mine: anElement(mine),
      theirs: anElement(theirs),
      act,
      role: ROLE_MEANS[m.role],
    })
  )
}

/** The reason of an ordinary month: its element beside the one of the birthday. */
export const doWhy = (
  f: ReportFacts,
  { month, segment }: { month: number; segment: SajuMonth },
  telling: Telling
): Why => why(meaningOf(f, month, segment, telling), roleExact(month, segment))

/** Why a month is called free: its letters leave the birthday alone. */
export function restWhy(
  f: ReportFacts,
  { month, segment }: { month: number; segment: SajuMonth }
): Why {
  return why(
    fill(
      b(
        '{month} is {anAnimal} month, and the {animal} has no tie to your birthday, good or bad.',
        '{month:은} {animal}의 달인데, 내 생일과 좋은 쪽으로도 나쁜 쪽으로도 이어지지 않아요.'
      ),
      { month: monthWord(month), anAnimal: anOf(segment.branch), animal: animalOf(segment.branch) }
    ),
    fill(
      b(
        '{month}, month pillar {pillar}: no pair, clash or friction with your pillars.',
        '{month} 월주 {pillar}: 내 사주의 기둥과 합도 충도 형도 없음.'
      ),
      { month: monthWord(month), pillar: pillarName(segment.stem, segment.branch) }
    )
  )
}
const roleExact = (
  month: number,
  m: { stem: string; branch: string; role: RoleId; topic: RoleId }
): Bi =>
  fill(
    b(
      '{month}, month pillar {pillar}: upper letter {role}, lower letter {topic}.',
      '{month} 월주 {pillar}: 천간 {role}, 지지 {topic}.'
    ),
    {
      month: monthWord(month),
      pillar: pillarName(m.stem, m.branch),
      role: ROLE_NAME[m.role],
      topic: ROLE_NAME[m.topic],
    }
  )

/** {part} and {point} are said in other words under 19 and over 65: see WORK_WORDS. */
const ASK_SKY: Readonly<Record<AskSky, Bi>> = {
  venusCareer: b(
    'Venus, the planet for being liked, is in the {career} of your chart {range}.',
    '{range}에 호감을 뜻하는 금성이 차트의 {career}에 있어요.'
  ),
  sunCareer: b(
    'The Sun is in the {career} of your chart {range}, so people see what you do.',
    '{range}에 태양이 차트의 {career}에 있어서 내가 하는 일이 잘 보여요.'
  ),
  venusDaily: b(
    'Venus, the planet for being liked, is in the {daily} {range}.',
    '{range}에 호감을 뜻하는 금성이 {daily}에 있어요.'
  ),
  jupiterCareer: b(
    'Jupiter, the planet for good luck, is close to {point} {range}.',
    '{range}에 행운을 뜻하는 목성이 {point} 가까이에 있어요.'
  ),
  jupiterAngle: b(
    'Jupiter, the planet for good luck, is at a friendly angle to {point} {range}.',
    '{range}에 행운을 뜻하는 목성이 {point:과} 좋은 각도에 있어요.'
  ),
}
/** The birth month and the tenth house stand for work. Under 19 that is school, later the day somebody has. */
const WORK_WORDS: Readonly<
  Record<'young' | 'adult' | 'later', { work: Bi; year: Bi; career: Bi; daily: Bi }>
> = {
  young: {
    work: b('school', '학교'),
    year: b('plans', '계획'),
    career: b('part for plans', '계획 자리'),
    daily: b('part for school days', '학교생활의 자리'),
  },
  adult: {
    work: b('work', '일'),
    year: b('career', '직업'),
    career: b('career part', '직업 자리'),
    daily: b('part for daily work', '매일 하는 일의 자리'),
  },
  later: {
    work: b('what you do', '하는 일'),
    year: b('public life', '바깥 활동'),
    career: b('part for public life', '바깥 활동 자리'),
    daily: b('part for daily life', '일상의 자리'),
  },
}
export const workWords = (f: ReportFacts) => WORK_WORDS[ageOf(f)]
const workWord = (f: ReportFacts): Bi => workWords(f).work

export function askWhy(
  f: ReportFacts,
  step: Extract<PathStep, { rule: 'ask' }>,
  telling: Telling
): Why {
  const { ask } = step
  const month = monthWord(step.month)
  const main = meaningOf(f, step.month, { stem: ask.pillar.charAt(0), role: ask.role }, telling)
  const second = ask.sky
    ? fill(ASK_SKY[ask.sky], {
        ...workWords(f),
        point: target(f, 'MC'),
        range: b(`from ${dateWords.range(ask).en}`, dateWords.range(ask).ko),
      })
    : ask.reasons.includes('join')
      ? fill(
          b(
            '{month} also pairs up with your birth month, which stands for {work}.',
            '{month}의 글자는 {work:을} 뜻하는 태어난 달의 글자와도 짝이에요.'
          ),
          { month, work: workWord(f) }
        )
      : fill(
          b(
            'No planet speaks for {month}, so count it as a maybe.',
            '{month:은} 도와주는 행성이 없으니 절반만 믿으세요.'
          ),
          { month }
        )
  return why(
    join(main, second),
    roleExact(step.month, {
      stem: ask.pillar.charAt(0),
      branch: ask.pillar.charAt(1),
      role: ask.role,
      topic: ask.topic,
    })
  )
}

type Hold = Extract<PathStep, { rule: 'wait' }>['hold']
export function waitWhy(f: ReportFacts, { hold }: { hold: Hold }): Why {
  if (hold.reason.id === 'monthClash') {
    const { stem, branch, lower } = hold.reason
    const own = f.context.natal.pillars.month
    return why(
      fill(
        lower
          ? b(
              'From {from} it is {anAnimal} month, and the {animal} clashes with the {own} of your birth month, which stands for {work}.',
              '{from}부터 {animal}의 달이고, {animal:은} {work:을} 뜻하는 태어난 달의 {own:과} 부딪혀요.'
            )
          : b(
              'From {from} the element of the month clashes with the one of your birth month, which stands for {work}.',
              '{from}부터 한 달은 내가 태어난 달과 위 글자가 부딪혀요. 태어난 달은 {work:을} 뜻해요.'
            ),
        {
          from: dateWords.plain(hold.from),
          anAnimal: anOf(branch),
          animal: animalOf(branch),
          own: animalOf(own.branch),
          work: workWord(f),
        }
      ),
      fill(
        b(
          'Month letter {letter} and birth month letter {own}: clash.',
          '이달의 글자 {letter:과} 태어난 달의 글자 {own}: 충.'
        ),
        lower
          ? { letter: BRANCH[branch], own: BRANCH[own.branch] }
          : { letter: stemName(stem), own: stemName(own.stem) }
      )
    )
  }
  const { body, aspect, date } = hold.reason
  const v = { body: capBi(PLANET[body]), date: dateWords.plain(date), point: target(f, 'MC') }
  return why(
    fill(
      aspect === 'conjunction'
        ? b(
            '{body} stands right on {point} on {date}. In the ten days before and after, big requests take longer.',
            '{date}에 {body:이} {point}에 딱 와요. 앞뒤로 열흘은 큰 부탁이 오래 걸려요.'
          )
        : b(
            '{body} makes a hard angle to {point} on {date}. In the ten days before and after, big requests take longer.',
            '{date}에 {body:이} {point:과} 어려운 각도가 돼요. 앞뒤로 열흘은 큰 부탁이 오래 걸려요.'
          ),
      v
    ),
    fill(b('{contact}, exact on {date}.', '{contact}, {date}에 정확히 맞아요.'), {
      ...v,
      contact: contactName(body, aspect, 'MC'),
    })
  )
}

/** What a slow planet on the career point does to a request; the planet itself is named behind the tap. */
const HOLD_SHORT: Readonly<Record<HeavyBody, Bi>> = {
  Saturn: b('Answers take longer.', '답이 늦게 와요.'),
  Uranus: b('Plans change on short notice.', '계획이 갑자기 바뀌어요.'),
  Neptune: b('Nobody gives you a clear answer.', '똑 부러진 답이 안 나와요.'),
  Pluto: b('One other matter fills the room.', '다른 일 하나에 다들 매달려 있어요.'),
}

/** The same reason in half a line, beside the dates in the part about work. */
export function holdShort(f: ReportFacts, hold: Hold): Bi {
  if (hold.reason.id === 'monthClash') {
    const { branch, lower } = hold.reason
    const own = f.context.natal.pillars.month
    return fill(
      lower
        ? b(
            'The {animal} clashes with the {own} of your birth month.',
            '{animal:이} 태어난 달의 {own:과} 부딪히는 때예요.'
          )
        : b('The month clashes with your birth month.', '태어난 달과 부딪히는 때예요.'),
      { animal: animalOf(branch), own: animalOf(own.branch) }
    )
  }
  return HOLD_SHORT[hold.reason.body]
}

/** The planets behind those half lines. The clashing months name their animals in the open. */
export function holdExact(f: ReportFacts, holds: readonly Hold[]): Bi[] {
  return holds.flatMap(({ reason }) =>
    reason.id === 'planet'
      ? [
          fill(
            b(
              '{body} presses on {point}: {contact}, exact on {date}.',
              '{body:이} {point:을} 눌러요({contact}, 정확한 날은 {date}).'
            ),
            {
              body: capBi(PLANET[reason.body]),
              point: target(f, 'MC'),
              contact: contactName(reason.body, reason.aspect, 'MC'),
              date: dateWords.plain(reason.date),
            }
          ),
        ]
      : []
  )
}

/** The ways to tell a heavy month: the first one, a new contact, the same contact again, and once more. */
const HEAVY_ROWS: Readonly<Record<'on' | 'angle', readonly [Bi, Bi, Bi, Bi]>> = {
  on: [
    b(
      '{body} stands right on {point} on {date}. Old books read that as {means}.',
      '{date}에 {body:이} {point}에 딱 와요. 옛 책은 {means:으로} 읽어요.'
    ),
    b(
      'On {date} {body} stands right on {point} as well, so keep this month short, too.',
      '{date}엔 {body:이} {point}에도 딱 와서, 이번 달도 천천히 가야 해요.'
    ),
    b(
      '{body} comes back to {point} on {date}, so keep the month short.',
      '{date}에 {body:이} {point}에 다시 와서, 이번 달도 가볍게 가는 게 좋아요.'
    ),
    b(
      'On {date} {body} is on {point} one more time.',
      '{date}에 {body:이} 한 번 더 {point}에 와요.'
    ),
  ],
  angle: [
    b(
      '{body} makes a hard angle to {point} on {date}. Old books read that as {means}.',
      '{date}에 {body:이} {point:과} 어려운 각도가 돼요. 옛 책은 {means:으로} 읽어요.'
    ),
    b(
      'On {date} {body} makes a hard angle to {point} as well, so keep this month short, too.',
      '{date}엔 {body:이} {point:과}도 어려운 각도라, 이번 달도 천천히 가야 해요.'
    ),
    b(
      '{body} is back at a hard angle to {point} on {date}, so keep the month short.',
      '{date}에 {body:이} {point:과} 다시 어려운 각도라, 이번 달도 가볍게 가는 게 좋아요.'
    ),
    b(
      'On {date} {body} makes that angle to {point} one more time.',
      '{date}에 {body:이} {point:과} 한 번 더 그 각도가 돼요.'
    ),
  ],
}

/** A month in which the heavy planet is exact. `seen` holds the contacts of the months before. */
export function lessWhy(f: ReportFacts, hit: HeavyWeek, seen: string[], day: GoodDay | null): Why {
  const { heavy } = f
  if (!heavy) throw new Error('no heavy week')
  const contact = contactName(heavy.body, hit.aspect, hit.point)
  const v = {
    date: dateWords.plain(hit.date),
    body: capBi(PLANET[heavy.body]),
    point: target(f, hit.point),
    means: HEAVY_BODY[heavy.body].means,
  }
  const on = hit.aspect === 'conjunction' || hit.point === 'Descendant' || hit.point === 'IC'
  const before = seen.filter((x) => x === contact.en).length
  const row = seen.length ? Math.min(1 + before, 3) : 0
  seen.push(contact.en)
  const dayLine = day ? shortDayWhy(f, day) : null
  return why(
    join(fill(HEAVY_ROWS[on ? 'on' : 'angle'][row], v), dayLine),
    fill(b('{contact}, exact on {date}.', '{contact}, {date}에 정확히 맞아요.'), { ...v, contact })
  )
}

/** One line on why this evening and not another. */
function shortDayWhy(f: ReportFacts, day: GoodDay): Bi {
  const p = dayPillarOf(day.date)
  const v = {
    nth: dateWords.nth(day.date),
    anAnimal: anOf(p.branch),
    animal: animalOf(p.branch),
    seat: animalOf(seatOf(f)),
  }
  const ids = day.reasons.map((r) => r.id)
  if (ids.includes('charm'))
    return fill(
      b(
        'Why {nth}: it is your charm day, when people tend to notice you more.',
        '{nth:인} 이유는 사람들 눈에 잘 띄는 날, 도화일이라서예요.'
      ),
      v
    )
  if (ids.includes('join') || ids.includes('half'))
    return fill(
      b(
        'Why {nth}: it is {anAnimal} day, and that animal gets along with your {seat}.',
        '{nth:인} 이유는 {animal}의 날이라 내 {seat:과} 잘 맞아서예요.'
      ),
      v
    )
  const sky = day.reasons.find((r) => r.id === 'sky')
  return sky && sky.id === 'sky'
    ? fill(
        b(
          'Why {nth}: that day {body} touches {target}.',
          '{nth:인} 이유는 그날 {body:이} {target:과} 이어져서예요.'
        ),
        {
          ...v,
          body: PLANET[sky.body],
          target: target(f, sky.target),
        }
      )
    : fill(
        b('{nth} is the best day of the month for it.', '{nth:이} 그달에 제일 좋은 날이에요.'),
        v
      )
}

const SLOW_AREA = {
  year: b('family', '가족'),
  self: b('you', '나'),
  day: b('the person closest to you', '가장 가까운 사람'),
  time: b('your own projects', '따로 하는 일'),
} as const
const PILLAR_WORD = {
  year: b('birth year', '태어난 해'),
  month: b('birth month', '태어난 달'),
  day: b('birth day', '태어난 날'),
  time: b('birth hour', '태어난 시간'),
} as const
export function slowWhy(f: ReportFacts, step: Extract<PathStep, { rule: 'slow' }>): Why {
  const { slow } = step
  const [top] = slow.areas
  // The upper letter of the birth day is the reader, the lower one the partner spot.
  const pillar = top.area === 'self' ? 'day' : top.area
  const own = f.context.natal.pillars[pillar]
  if (!own) throw new Error(`no ${pillar} pillar`)
  const upper = top.kinds.every((k) => k.startsWith('천간'))
  const v = {
    from: dateWords.plain(slow.from),
    anAnimal: anOf(slow.branch),
    animal: animalOf(slow.branch),
    own: animalOf(own.branch),
    pillar: PILLAR_WORD[pillar],
    area: top.area === 'month' ? workWord(f) : SLOW_AREA[top.area],
  }
  const text = upper
    ? b(
        'From {from} the element of the month clashes with the one of your {pillar}, which stands for {area}.',
        '{from}부터 이달의 위 글자가 {area:을} 뜻하는 {pillar}의 위 글자와 부딪혀요.'
      )
    : top.how === 'clash'
      ? b(
          'From {from} it is {anAnimal} month, which clashes with the {own} of your {pillar}. That one stands for {area}.',
          '{from}부터 {animal}의 달이라, {area:을} 뜻하는 {pillar}의 {own:과} 부딪혀요.'
        )
      : slow.branch === own.branch
        ? b(
            'From {from} it is {anAnimal} month, the same animal as your {pillar}, so {area} gets heavier.',
            '{from}부터 {animal}의 달이고, {pillar:과} 같은 동물이라 {area} 쪽이 무거워져요.'
          )
        : b(
            'From {from} it is {anAnimal} month, and it gets in the way of the {own} of your {pillar}, which stands for {area}.',
            '{from}부터 {animal}의 달이라, {area:을} 뜻하는 {pillar}의 {own:과} 사이가 껄끄러워요.'
          )
  return why(
    fill(text, v),
    fill(
      b(
        'Month letter {letter}, {pillar} letter {own}: {kind}.',
        '이달의 글자 {letter}, {pillar}의 글자 {own}: {kind}.'
      ),
      {
        letter: upper ? stemName(slow.stem) : BRANCH[slow.branch],
        own: upper ? stemName(own.stem) : BRANCH[own.branch],
        pillar: PILLAR_WORD[pillar],
        kind: kindsText(top.kinds),
      }
    )
  )
}

// ── work, hard stretch, before, habit ──────────────────────────────

const ASPECT_KO: Readonly<Record<string, string>> = {
  conjunction: '합(0도)',
  sextile: '육분(60도)',
  square: '사각(90도)',
  trine: '삼각(120도)',
  opposition: '충(180도)',
}
/** The contact in technical words. The two far corners are named by the near ones. */
function contactName(body: string, aspect: string, point: string): Bi {
  const across = point === 'Descendant' || point === 'IC'
  const name = across ? (point === 'IC' ? 'MC' : 'Ascendant') : point
  const real = across ? 'opposition' : aspect
  return fill(b('{body} {aspect} {point}', '{body:과} {point}의 {aspect}'), {
    body: capBi(PLANET[body]),
    aspect: b(real, ASPECT_KO[real] ?? real),
    point:
      TECH_POINT[name] ??
      b(`natal ${PLANET[name].en.replace(/^the /, '')}`, `태어날 때의 ${PLANET[name].ko}`),
  })
}

export function heavyWhy(f: ReportFacts): Why {
  const { heavy } = f
  if (!heavy) throw new Error('no heavy week')
  const body = capBi(PLANET[heavy.body])
  // Each contact with its own dates, the one that is named above first.
  const contacts = new Map<string, { name: Bi; dates: Bi[] }>()
  const inOrder = [...heavy.weeks].sort(
    (a, z) => Number(z.point === heavy.point) - Number(a.point === heavy.point)
  )
  for (const h of inOrder) {
    const name = contactName(heavy.body, h.aspect, h.point)
    const row = contacts.get(name.en) ?? { name, dates: [] }
    row.dates.push(dateWords.short(h.date))
    contacts.set(name.en, row)
  }
  return why(
    fill(
      heavy.weeks.length === 1
        ? b(
            '{body} moves so slowly that it stays near {point} for months. Only then is it exact, so only that week is marked.',
            '{body:은} 느려서 {point} 근처에 몇 달을 머물러요. 정확히 맞는 건 이때뿐이라 그 주만 표시했어요.'
          )
        : b(
            '{body} moves so slowly that it stays near {point} for months. It is exact only around these dates, so only those weeks are marked.',
            '{body:은} 느려서 {point} 근처에 몇 달을 머물러요. 정확히 맞는 건 이 무렵뿐이라 그 주들만 표시했어요.'
          ),
      { body, point: target(f, heavy.point) }
    ),
    fill(b('Exact dates: {rows}.', '정확히 맞는 날: {rows}.'), {
      rows: b(
        [...contacts.values()]
          .map((c) => `${c.name.en}, ${c.dates.map((d) => d.en).join(' and ')}`)
          .join('; '),
        [...contacts.values()]
          .map((c) => `${c.name.ko} ${c.dates.map((d) => d.ko).join(', ')}`)
          .join(' / ')
      ),
    })
  )
}

/**
 * Mercury retrograde: the name stands behind the second tap, the movement is told in plain words. The
 * weeks are the same for everybody; only the part of the chart, and the days in it, are the reader's.
 */
export function beforeWhy(
  f: ReportFacts,
  r: ReturnFacts,
  { means, matter }: { means: Bi; matter?: true }
): Why {
  const { who, peak } = r
  const rows: readonly [Bi, Bi] = [
    b(
      'Mercury seems to walk backward in those weeks. That is the same for everybody, and old books read it as old matters coming back. In your chart it touches {means} {when}.',
      '이때 수성이 거꾸로 가는 것처럼 보여요. 이건 누구에게나 같고, 옛 책은 지난 일이 돌아오는 때로 읽어요. 내 차트에서는 {when} {means:을} 건드려요.'
    ),
    b(
      'Seen from here, Mercury goes back over its own path in those weeks. Everybody has that. Only in your chart it is about {means}, {when}, so we read it as {what} coming back.',
      '여기서 보면 이때 수성이 왔던 길을 되돌아가요. 여기까지는 누구나 같아요. 내 차트에서는 {when} {means} 쪽이라, {what:이} 돌아오는 때로 읽어요.'
    ),
  ]
  const [from, to] = [peak.from === r.from, peak.to === r.to]
  const when =
    from && to
      ? b('the whole time', '그동안 내내')
      : from
        ? b(`until ${dateWords.plain(peak.to).en}`, `${dateWords.plain(peak.to).ko}까지`)
        : to
          ? b(`from ${dateWords.plain(peak.from).en} on`, `${dateWords.plain(peak.from).ko}부터`)
          : b(`from ${dateWords.range(peak).en}`, `${dateWords.range(peak).ko}에`)
  return why(
    fill(rows[pickOf(f, 'beforeWhy', 2)], {
      means,
      when,
      what: matter ? b('an old matter', '지난 일') : b('a person', '사람'),
    }),
    who === 'venus'
      ? b('Mercury retrograde over natal Venus.', '수성 역행, 내 금성 위를 지나감.')
      : fill(
          b(
            'Mercury retrograde through house {house} (whole signs).',
            '수성 역행, {house}하우스를 지나감(홀사인).'
          ),
          {
            house: b(String(who), String(who)),
          }
        )
  )
}

/** The Moon runs through a sign in two and a half days. Without a birth time it may have changed. */
export function moonSign(f: ReportFacts): string | null {
  const { longitudes, facts } = f.context
  const moon = longitudes.Moon
  if (typeof moon !== 'number') return null
  if (facts.meta.timeUnknown && signIndex(moon - 7.7) !== signIndex(moon + 7.7)) return null
  return signOf(moon)
}

export function habitWhy(f: ReportFacts): Why {
  const { natal, longitudes, asc } = f.context
  const { dayStem, dayBranch } = natal
  const moon = moonSign(f)
  const rising = asc === null ? null : signOf(asc)
  const v = {
    pillar: pillarName(dayStem, dayBranch),
    stem: STEM[dayStem],
    image: STEM_IMAGE[dayStem],
    animal: animalOf(dayBranch),
    role: ROLE_MEANS[roleOf(dayStem, BRANCH_MAIN_QI[dayBranch])],
    sun: SIGN[signOf(longitudes.Sun)],
    moon: moon ? SIGN[moon] : b('', ''),
    rising: rising ? SIGN[rising] : b('', ''),
  }
  return why(
    join(
      fill(
        b(
          'You were born on a {stem} day, with the {animal} under it. Old books compare {stem} to {image}. For you the {animal} stands for {role}.',
          '{pillar}일에 태어났어요. 옛 책은 {stem:을} {image}에 빗대요. 나에게 {animal:은} {role:을} 뜻해요.'
        ),
        v
      ),
      rising
        ? fill(
            b(
              'What people notice first comes from your rising sign, {rising}.',
              '첫인상은 상승 별자리인 {rising}에서 나와요.'
            ),
            v
          )
        : null,
      moon
        ? fill(
            b(
              'What you do when you are upset comes from your Moon sign, {moon}.',
              '속상할 때의 모습은 달 별자리인 {moon}에서 나와요.'
            ),
            v
          )
        : null
    ),
    join(
      fill(b('Day pillar: {pillar}. Sun in {sun}.', '일주: {pillar}. 태양 {sun}.'), v),
      moon ? fill(b('Moon in {moon}.', '달 {moon}.'), v) : null,
      rising ? fill(b('Rising sign: {rising}.', '상승점 {rising}.'), v) : null
    )
  )
}

/** Money: which element stands for it, and why the good and the careful months are those. */
export function moneyWhy(
  f: ReportFacts,
  good: readonly MoneyStretch[],
  careful: MoneyStretch | null
): Why {
  const { dayStem } = f.context.natal
  const mine = STEM_ELEMENT[dayStem]
  const { year } = f.context
  const months = (all: readonly MoneyStretch[]) =>
    listBi(all.map((s) => monthWord(mostOf(year, s))))
  const v = {
    mine: anElement(mine),
    money: ELEMENT[MONEY_OF[mine]],
    moneyMonth: anElement(MONEY_OF[mine]),
    good: months(good),
    careful: careful ? months([careful]) : b('', ''),
  }
  const venus = good.find((s) => s.venus)
  const all = [...good, ...(careful ? [careful] : [])]
  return why(
    join(
      fill(
        pickOf(f, 'moneyWhy', 2)
          ? b(
              'In saju {money} means money when you were born on {mine} day.',
              '{mine}의 날에 태어났으면 사주에서는 {money:이} 돈이에요.'
            )
          : b(
              'For {mine} birthday like yours, {money} stands for money in saju.',
              '나처럼 {mine}의 날에 태어난 사람에게 사주는 {money:을} 돈으로 봐요.'
            ),
        v
      ),
      good.length
        ? fill(
            good.length > 1
              ? b('{good} are {money} months.', '{good:이} {money}의 달이에요.')
              : b('{good} is {moneyMonth} month.', '{good:이} {money}의 달이에요.'),
            v
          )
        : null,
      venus
        ? fill(
            b(
              'Venus stands in the money part of your chart in {month}, too.',
              '{month}에는 금성도 차트의 돈 자리에 있어요.'
            ),
            { month: monthWord(mostOf(year, venus)) }
          )
        : null,
      careful
        ? fill(
            b(
              '{careful} has the same element as you, and that stands for people who want a share.',
              '{careful:은} 나와 같은 {mine}의 달이라, 나눠 달라는 사람을 뜻해요.'
            ),
            v
          )
        : null
    ),
    b(
      `${all.map((s) => `${dateWords.range(s).en}: ${pillarName(s.pillar.charAt(0), s.pillar.charAt(1)).en}, ${ROLE_NAME[s.role].en}`).join('; ')}.`,
      `${all.map((s) => `${dateWords.range(s).ko} ${pillarName(s.pillar.charAt(0), s.pillar.charAt(1)).ko} ${ROLE_NAME[s.role].ko}`).join(', ')}.`
    )
  )
}
