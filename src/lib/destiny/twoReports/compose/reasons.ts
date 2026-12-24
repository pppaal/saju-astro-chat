/**
 * Every "why" of the report. `plain` says what a reader sees at once, in everyday words. `exact` names
 * the rule with its technical words and stands behind the second tap.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { Bi, Why } from '../types'
import type { ReportFacts } from '../facts'
import { signIndex, signOf } from '../facts/context'
import type { DayReason, GoodDay } from '../facts/days'
import { monthOf } from '../facts/dates'
import { GROUP_OF, roleOf, type LoveSignId, type RoleId, type SajuMonth } from '../facts/months'
import type { PathStep } from '../facts/path'
import { middleOf, type ReturnFacts } from '../facts/around'
import { skyHolds, type MeetingWindow } from '../facts/windows'
import type { AskSky } from '../facts/work'
import { STEM_IMAGE } from '../text/habits'
import { ROLE_MEANS, TOPIC_MEANS } from '../text/monthRows'
import { HEAVY_BODY, YEAR_SEAT, YEAR_SEAT_MORE } from '../text/parts'
import { NO_WORK_KNOWN, SEATS, WORK_OF_PLANET } from '../text/person'
import { PLACES } from '../text/places'
import {
  anAnimal,
  ANIMAL,
  b,
  BRANCH,
  cap,
  capBi,
  dateWords,
  fill,
  listBi,
  join,
  monthWord,
  pillarName,
  PLANET,
  PLANET_FOR,
  POINT,
  POINT_YOUNG,
  ROLE_NAME,
  SAJU_BRANCHES,
  SIGN,
  STEM,
  TECH_POINT,
  why,
} from '../words'
import { pickOf } from './pick'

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

export function yearWhy(f: ReportFacts, together = false): Why {
  const { year, branch } = f.year
  const seat = seatOf(f)
  const link = f.year.seat === 'none' && seat === branch ? 'same' : f.year.seat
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
  const relation: Readonly<Record<typeof link, Bi>> = {
    join: b('pair', '육합'),
    half: f.year.seatKinds.includes('지지삼합') ? HOW_NAMES.지지삼합 : HOW_NAMES.반합,
    apart: b('trio without its middle', '삼합에서 가운데 글자가 빠짐'),
    clash: b('clash', '충'),
    rub: kindsText(f.year.seatKinds),
    same: b('same letter', '같은 글자'),
    none: b('no relation', '관계 없음'),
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
      { ...v, seat: BRANCH[seat], branch: BRANCH[branch], relation: relation[link] }
    )
  )
}

const TOUCHY: Readonly<Record<'day' | 'month', readonly [Bi, Bi]>> = {
  day: [
    b(
      '{when} starts {anAnimal} month. It clashes with the partner spot in your chart. Old books read that as movement, not as an ending.',
      '{when}부터 {animal}의 달이라 차트의 짝 자리와 부딪혀요. 옛 책은 이걸 끝이 아니라 변화로 읽어요.'
    ),
    b(
      '{anAnimal} month starts on {when}. That animal stands across from your {seat}, the partner spot. Old books say: things change, they do not end.',
      '{when}에 {animal}의 달이 시작돼요. 짝 자리인 내 {seat}의 맞은편 동물이에요. 옛 책은 끝나는 게 아니라 바뀐다고 해요.'
    ),
  ],
  month: [
    b(
      '{when} is mostly {anAnimal} month. It clashes with the partner spot in your chart. Old books read that as movement, not as an ending.',
      '{when:은} 거의 {animal}의 달이라 차트의 짝 자리와 부딪혀요. 옛 책은 이걸 끝이 아니라 변화로 읽어요.'
    ),
    b(
      'Most of {when} is {anAnimal} month. That animal stands across from your {seat}, the partner spot. Old books say: things change, they do not end.',
      '{when:은} 거의 {animal}의 달이에요. 짝 자리인 내 {seat}의 맞은편 동물이에요. 옛 책은 끝나는 게 아니라 바뀐다고 해요.'
    ),
  ],
}

/** With `month` the reason names no day: the free part shows the month only. */
export function touchyWhy(
  f: ReportFacts,
  touchy: { from: string; branch: string },
  month: number | null = null
): Why {
  const seat = seatOf(f)
  return why(
    capBi(
      fill(TOUCHY[month ? 'month' : 'day'][pickOf(f, 'touchyMonth', 2)], {
        when: month ? monthWord(month) : dateWords.plain(touchy.from),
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
      {
        seat: BRANCH[seat],
        branch: BRANCH[touchy.branch],
      }
    )
  )
}

// ── place and person ───────────────────────────────────────────────

export function placeWhy(f: ReportFacts): Why {
  const p = f.partner
  if (!p) throw new Error('no partner facts')
  const place = PLACES[p.place]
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

const target = (f: ReportFacts, name: string): Bi =>
  (f.context.minor ? POINT_YOUNG : POINT)[name] ??
  b(
    `the ${PLANET[name].en.replace(/^the /, '')} of your birth chart`,
    `태어날 때의 ${PLANET[name].ko}`
  )

type SkyReason = Extract<DayReason, { id: 'sky' }>
/** `on` is "On August 3" or "That day". A second planet on the same day gets the short form. */
function skySentence(f: ReportFacts, r: SkyReason, on: Bi, body: Bi, second: boolean): Bi {
  const v = { on, body: second ? capBi(body) : body, target: target(f, r.target) }
  const right = r.aspect === 'conjunction'
  const across = r.aspect === 'opposition'
  if (second)
    return fill(
      right
        ? b('{body} is right on {target} as well.', '{body}도 {target}에 와 있어요.')
        : across
          ? b('{body} is across from {target} as well.', '{body}도 {target}의 맞은편에 있어요.')
          : b(
              '{body} is at a friendly angle to {target} as well.',
              '{body}도 {target:과} 좋은 각도예요.'
            ),
      v
    )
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

/** Reasons for days, in turn: the rule of a charm day is explained once and only named after that. */
export function dayWhys(f: ReportFacts): (day: GoodDay, best: boolean) => Why {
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
  return (day, best) => {
    const p = dayPillarOf(day.date)
    const v = {
      date: dateWords.plain(day.date),
      anAnimal: anOf(p.branch),
      animal: animalOf(p.branch),
      seat: animalOf(seat),
    }
    const way = start + pairs
    if (day.reasons.slice(0, 2).some((r) => r.id === 'join' || r.id === 'half')) pairs += 1
    const plain = day.reasons.slice(0, 2).map((r, i) => {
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
      const second = i === 1 && day.reasons[0].id === 'sky'
      const body = second ? PLANET[r.body] : bodyOf(r.body)
      const dated = b(`On ${v.date.en}`, `${v.date.ko}엔`)
      const short = skySentence(f, r, b('That day', '그날'), body, second)
      if (i === 0 || said.has(short.en)) return skySentence(f, r, dated, body, false)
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
      join(
        ...plain,
        best
          ? fill(
              b(
                'It also falls in your best weeks of the year, {range}.',
                '올해 제일 좋은 때인 {range} 안에 있기도 해요.'
              ),
              { range: dateWords.range(f.windows[f.bestWindow as number]) }
            )
          : null
      ),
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
export function windowWhy(
  f: ReportFacts,
  w: MeetingWindow,
  date: string,
  seen: Set<string>,
  together = false
): Why {
  const earlier = f.windows.filter((x) => x.from < w.from)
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
  const second: Bi =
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
        : fill(
            b(
              'Only saju points to {range}, so read it as a maybe.',
              '{range:은} 사주만 가리키는 때라, 그럴 수도 있다는 정도로 보세요.'
            ),
            v
          )
  if (house && house.id === 'venusHouse') seen.add(house.from)
  return why(
    join(fill(b(`${IN_MONTH[way]} ${first[sign].en}`, first[sign].ko), v), second),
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

const MEANS: readonly Bi[] = [
  b(
    'For someone born on a {stem} day, {month} stands for {role}.',
    '{stem}일에 태어난 사람에게 {month:은} {role:을} 뜻해요.'
  ),
  b('In your saju {month} is about {role}.', '내 사주에서 {month:은} {role}의 달이에요.'),
  b('For you {month} means {role}.', '{month}의 글자는 {role:을} 뜻해요.'),
  b('{month} is your month for {role}.', '{month:은} {role:을} 만나는 달이에요.'),
]
const TOPIC: readonly Bi[] = [
  b('The topic is {topic}.', '주제는 {topic:이에요}.'),
  b('This time it touches {topic}.', '이번에는 {topic:과} 이어져요.'),
  b('Its animal adds {topic}.', '아래 글자는 {topic:이에요}.'),
  b('It also brings in {topic}.', '{topic}도 같이 걸려 있어요.'),
]
const meaningOf = (f: ReportFacts, month: number, role: RoleId, turn: number): Bi =>
  fill(MEANS[turn % MEANS.length], {
    stem: STEM[f.context.natal.dayStem],
    month: monthWord(month),
    role: ROLE_MEANS[role],
  })

/** One turn for every month whose reason is a letter; no frame comes back with the same topic. */
export function doWhy(
  f: ReportFacts,
  step: { month: number; segment: SajuMonth },
  turn: number,
  used: Set<string>
): Why {
  const { segment } = step
  const topic = TOPIC_MEANS[GROUP_OF[segment.topic]]
  const free = [0, 1, 2, 3]
    .map((i) => fill(TOPIC[(turn + i) % TOPIC.length], { topic }))
    .find((x) => !used.has(x.en))
  if (free) used.add(free.en)
  return why(
    join(meaningOf(f, step.month, segment.role, turn), free),
    roleExact(step.month, segment)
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

const ASK_SKY: Readonly<Record<AskSky, { adult: Bi; young: Bi }>> = {
  venusCareer: {
    adult: b(
      'Venus, the planet for being liked, is in the career part of your chart {range}.',
      '{range}에 호감을 뜻하는 금성이 차트의 직업 자리에 있어요.'
    ),
    young: b(
      'Venus, the planet for being liked, is in the part of your chart for plans {range}.',
      '{range}에 호감을 뜻하는 금성이 차트의 계획 자리에 있어요.'
    ),
  },
  sunCareer: {
    adult: b(
      'The Sun is in the career part of your chart {range}, so people see what you do.',
      '{range}에 태양이 차트의 직업 자리에 있어서 내가 하는 일이 잘 보여요.'
    ),
    young: b(
      'The Sun is in the part of your chart for plans {range}, so people see what you do.',
      '{range}에 태양이 차트의 계획 자리에 있어서 내가 하는 일이 잘 보여요.'
    ),
  },
  venusDaily: {
    adult: b(
      'Venus, the planet for being liked, is in the part for daily work {range}.',
      '{range}에 호감을 뜻하는 금성이 매일 하는 일의 자리에 있어요.'
    ),
    young: b(
      'Venus, the planet for being liked, is in the part for school days {range}.',
      '{range}에 호감을 뜻하는 금성이 학교생활의 자리에 있어요.'
    ),
  },
  jupiterCareer: {
    adult: b(
      'Jupiter, the planet for good luck, is close to your career point {range}.',
      '{range}에 행운을 뜻하는 목성이 직업을 뜻하는 지점 가까이에 있어요.'
    ),
    young: b(
      'Jupiter, the planet for good luck, is close to the point for your plans {range}.',
      '{range}에 행운을 뜻하는 목성이 계획을 뜻하는 지점 가까이에 있어요.'
    ),
  },
  jupiterAngle: {
    adult: b(
      'Jupiter, the planet for good luck, is at a friendly angle to your career point {range}.',
      '{range}에 행운을 뜻하는 목성이 직업을 뜻하는 지점과 좋은 각도에 있어요.'
    ),
    young: b(
      'Jupiter, the planet for good luck, is at a friendly angle to the point for your plans {range}.',
      '{range}에 행운을 뜻하는 목성이 계획을 뜻하는 지점과 좋은 각도에 있어요.'
    ),
  },
}
/** The birth month stands for work; under 19 that is school. */
const workWord = (f: ReportFacts): Bi => (f.context.minor ? b('school', '학교') : b('work', '일'))

export function askWhy(
  f: ReportFacts,
  step: Extract<PathStep, { rule: 'ask' }>,
  turn: number
): Why {
  const { ask } = step
  const month = monthWord(step.month)
  const main = meaningOf(f, step.month, ask.role, turn)
  const second = ask.sky
    ? fill(ASK_SKY[ask.sky][f.context.minor ? 'young' : 'adult'], {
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
            'Only saju speaks for {month}, so take it as a maybe.',
            '{month:은} 사주만 가리키니, 그럴 수도 있다는 정도로 보세요.'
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

export function waitWhy(f: ReportFacts, step: Extract<PathStep, { rule: 'wait' }>): Why {
  const { hold, again } = step
  if (hold.reason.id === 'monthClash') {
    const { stem, branch, lower } = hold.reason
    const own = f.context.natal.pillars.month
    const v = {
      from: dateWords.plain(hold.from),
      to: dateWords.plain(hold.to),
      anAnimal: anOf(branch),
      animal: animalOf(branch),
      own: animalOf(own.branch),
      work: workWord(f),
    }
    const first = lower
      ? b(
          'From {from} it is {anAnimal} month, and the {animal} clashes with the {own} of your birth month, which stands for {work}.',
          '{from}부터 {animal}의 달이고, {animal:은} {work:을} 뜻하는 태어난 달의 {own:과} 부딪혀요.'
        )
      : b(
          'From {from} the element of the month clashes with the one of your birth month, which stands for {work}.',
          '{from}부터 이달의 위 글자가 {work:을} 뜻하는 태어난 달의 위 글자와 부딪혀요.'
        )
    return why(
      again
        ? fill(
            b(
              'The {animal} month runs until {to}, and the reason stays the same.',
              '{animal}의 달이 {to}까지라, 이유는 지난달과 같아요.'
            ),
            v
          )
        : fill(first, v),
      fill(
        again
          ? b('Still {letter} against {own}.', '계속 {letter:과} {own}의 충.')
          : b(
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
  const v = {
    body: capBi(PLANET[body]),
    date: dateWords.plain(date),
    to: dateWords.plain(hold.to),
    point: target(f, 'MC'),
  }
  const first =
    aspect === 'conjunction'
      ? b(
          '{body} stands right on {point} on {date}. In the ten days before and after, big requests take longer.',
          '{date}에 {body:이} {point}에 딱 와요. 앞뒤로 열흘은 큰 부탁이 오래 걸려요.'
        )
      : b(
          '{body} makes a hard angle to {point} on {date}. In the ten days before and after, big requests take longer.',
          '{date}에 {body:이} {point:과} 어려운 각도가 돼요. 앞뒤로 열흘은 큰 부탁이 오래 걸려요.'
        )
  return why(
    again
      ? fill(
          b(
            '{body} is still close to that point until {to}.',
            '{to}까지는 {body:이} 아직 그 근처에 있어요.'
          ),
          v
        )
      : fill(first, v),
    fill(
      again
        ? b(
            'Same contact as last month, still within ten days of {date}.',
            '지난달과 같은 각도, {date} 앞뒤 열흘 안.'
          )
        : b('{contact}, exact on {date}.', '{contact}, {date}에 정확히 맞아요.'),
      { ...v, contact: contactName(body, aspect, 'MC') }
    )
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
      '{date}에 {body:이} 다시 {point}에 와서, 이번 달도 가볍게 가는 게 좋아요.'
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
      '{date}에 {body:이} 다시 {point:과} 어려운 각도라, 이번 달도 가볍게 가는 게 좋아요.'
    ),
    b(
      'On {date} {body} makes that angle to {point} one more time.',
      '{date}에 {body:이} {point:과} 한 번 더 그 각도가 돼요.'
    ),
  ],
}

/** A month in which the heavy planet is exact. `seen` holds the contacts of the months before. */
export function lessWhy(f: ReportFacts, month: number, seen: string[], day: GoodDay | null): Why {
  const { heavy } = f
  if (!heavy) throw new Error('no heavy stretch')
  const hit = heavy.hits.find((h) => monthOf(h.date) === month) ?? heavy.hits[0]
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
          'Why {nth}: {body} stands well to {target}.',
          '{nth:인} 이유는 {body:이} {target:과} 좋은 자리에 있어서예요.'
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
  if (!heavy) throw new Error('no heavy stretch')
  const body = capBi(PLANET[heavy.body])
  // Each contact with its own dates, the one that is named above first.
  const contacts = new Map<string, { name: Bi; dates: Bi[] }>()
  const inOrder = [...heavy.hits].sort(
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
      b(
        '{body} is the slow planet that presses hardest on your chart this year, and it touches {point}.',
        '올해 내 차트를 제일 세게 누르는 느린 행성은 {body:이에요}. {point:을} 건드려요.'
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
export function beforeWhy(f: ReportFacts, r: ReturnFacts, means: Bi): Why {
  const { who, peak } = r
  const rows: readonly [Bi, Bi] = [
    b(
      'Mercury seems to walk backward in those weeks. That is the same for everybody, and old books read it as old matters coming back. In your chart it touches {means} {when}.',
      '이때 수성이 거꾸로 가는 것처럼 보여요. 이건 누구에게나 같고, 옛 책은 지난 일이 돌아오는 때로 읽어요. 내 차트에서는 {when} {means:을} 건드려요.'
    ),
    b(
      'Seen from here, Mercury goes back over its own path in those weeks. Everybody has that. Only in your chart it is about {means}, {when}, so we read it as a person coming back.',
      '여기서 보면 이때 수성이 왔던 길을 되돌아가요. 여기까지는 누구나 같아요. 내 차트에서는 {when} {means} 쪽이라, 사람이 돌아오는 때로 읽어요.'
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
    fill(rows[pickOf(f, 'beforeWhy', 2)], { means, when }),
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
