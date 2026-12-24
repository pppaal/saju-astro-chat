/** The parts under the twelve months. A part without a fact behind it is left out. */
import type { Bi, PlaceId, ReportPart } from '../types'
import type { ReportFacts } from '../facts'
import type { PillarId } from '../facts/partner'
import { THING_WORDS } from '../faceArt'
import { FIRST_LOOK, HABITS, UPSET, VENUS_STYLE } from '../text/habits'
import {
  BEFORE,
  HEAVY_BODY,
  HARD_SAY,
  HEAVY_POINT,
  HEAVY_POINT_MORE,
  MOVE_COUNT,
  MOVE_SIGNS,
  MOVE_SIGNS_YOUNG,
  MOVE_WHEN,
  PAST_ADULT,
  PAST_CHILD,
  WORK_TEXT,
  WORK_YOUNG,
} from '../text/parts'
import { ROLE_MEANS } from '../text/monthRows'
import { AGE, DISTANCE, FACES, INTRODUCER, WORK_OF_PLANET } from '../text/person'
import { ANIMAL, b, cap, capBi, dateWords, fill, join, listBi, PLANET, why } from '../words'
import { ADULT_AGE } from '../config'
import { spanDays } from '../facts/dates'
import { signIndex, signOf } from '../facts/context'
import type { Frame } from './frame'
import { coupleWords, personWords, pickOf } from './pick'
import { beforeWhy, habitWhy, heavyWhy, moonSign, touchyWhy, yearWhy } from './reasons'

const FAR_PLACES: ReadonlySet<PlaceId> = new Set(['h5', 'h7', 'h9', 'h11', 'h12'])
const HOBBY_PLACES: ReadonlySet<PlaceId> = new Set(['h5', 'h9', 'h11'])
function nearFits(distance: PillarId, place: PlaceId): boolean {
  if (!place.startsWith('h')) return true
  if (distance === 'year') return FAR_PLACES.has(place)
  if (distance === 'time') return HOBBY_PLACES.has(place)
  return place !== 'h9'
}

function personPart(f: ReportFacts): ReportPart | null {
  const p = f.partner
  if (!p) return null
  const s = personWords(f)
  const facts: ReportPart['facts'] = []
  if (p.west) facts.push({ name: b('Face', '얼굴'), text: FACES[p.west.sign].full })
  // Without a face the build stands on screen 1 already.
  if (p.west && s.build) facts.push({ name: b('Build', '체격'), text: s.build })
  if (p.west) {
    const { list } = WORK_OF_PLANET[p.west.work]
    facts.push({ name: b('Work', '하는 일'), text: b(`${cap(list.en)}.`, `${list.ko}.`) })
  }
  // Two clues out of two traditions. Where they do not fit the place of the scene, the scene stands alone.
  if (p.distance && nearFits(p.distance, p.place))
    facts.push({ name: b('Near or far', '가까운지'), text: DISTANCE[p.distance] })
  const { id } = p.introducer
  if (p.place === id || (id !== 'self' && id !== 'nobody'))
    facts.push({ name: b('Who introduces you', '누가 이어 주나'), text: INTRODUCER[id] })
  if (p.age) facts.push({ name: b('Age', '나이'), text: AGE[p.age] })
  return {
    id: 'person',
    label: b('The person', '그 사람'),
    headline: s.headline,
    art: null,
    lines: [
      join(b('What goes wrong:', '꼬이는 때:'), s.trips),
      join(b('What helps:', '도움 되는 것:'), s.works),
    ],
    facts,
    say: null,
    question: null,
    // The reason stands behind the scene already.
    why: null,
  }
}

function togetherPart(f: ReportFacts): ReportPart {
  const c = coupleWords(f)
  // The first touchy month stands on screen 1; a second one is named here.
  const [first, second] = f.touchy
  return {
    id: 'together',
    label: b('The two of you', '두 사람'),
    headline: c.part,
    art: null,
    lines: [
      join(b('What goes wrong:', '꼬이는 때:'), c.trips),
      join(b('What helps:', '도움 되는 것:'), c.works),
      ...(second
        ? [
            fill(
              b(
                '{range} is touchy again. The same rule helps.',
                '{range:은} 다시 부딪히기 쉬워요. 방법은 같아요.'
              ),
              {
                range: dateWords.range(second),
              }
            ),
          ]
        : []),
    ],
    facts: [],
    say: null,
    question: null,
    why: first ? yearWhy(f, true) : second ? touchyWhy(f, second) : null,
  }
}

function workPart({ f, v: { path } }: Frame): ReportPart {
  const { minor } = f.context
  const { shape, hold } = f.work
  const text = minor ? WORK_YOUNG[shape.verdict] : WORK_TEXT[shape.verdict][pickOf(f, 'work', 3)]
  const today = f.context.today
  const v = {
    year: b(String(f.year.year), String(f.year.year)),
    careerFrom: shape.careerFrom ? dateWords.plain(shape.careerFrom) : b('', ''),
    careerUntil: shape.careerUntil ? dateWords.plain(shape.careerUntil) : b('', ''),
    jupiter: shape.jupiterDate ? dateWords.plain(shape.jupiterDate) : b('', ''),
  }
  const table = minor ? MOVE_SIGNS_YOUNG : MOVE_SIGNS
  const signs = shape.signs.map((s) =>
    fill(table[s === 'careerYear' && shape.careerUntil ? 'careerRuns' : s], v)
  )
  // The same weeks as in the twelve orders, so the two never disagree.
  const best = path.filter((s) => s.rule === 'ask' && s.to >= today)
  // Four days left over from December are no advice.
  const waits = hold.filter((h) => h.to >= today && spanDays(h) >= 7)
  const facts: ReportPart['facts'] = []
  const count = String(signs.length) as '2' | '3' | '4'
  const moves = shape.verdict === 'move' && !minor
  if (best.length && !minor)
    facts.push({
      name: b('Best weeks to apply or ask', '지원하거나 부탁하기 좋은 때'),
      text: rangeList(best),
    })
  const turn = shape.careerUntil ?? shape.careerFrom
  if (moves && turn && turn > today)
    facts.push({
      name: b('When to move', '옮기는 때'),
      text: fill(MOVE_WHEN[shape.careerUntil ? 'until' : 'from'], v),
    })
  if (waits.length && !minor)
    facts.push({ name: b('Better not', '피할 때'), text: rangeList(waits) })
  return {
    id: 'work',
    label: minor ? b('School', '학교') : b('Work', '일'),
    headline: text.headline,
    art: minor ? null : { kind: 'desk', alt: THING_WORDS.desk },
    lines: [
      ...(moves ? [MOVE_COUNT[f.context.asc === null ? 'half' : count]] : []),
      ...text.lines.map((l) => fill(l, v)),
    ],
    facts,
    say: null,
    question: null,
    why: why(movePlain(f, signs), signs.length ? MOVE_EXACT : MOVE_EXACT_NONE),
  }
}

const MOVE_EXACT = b(
  'We count four signs: a letter of the year combined with the birth month, a clash between them, a tenth-house profection year, Jupiter at the MC. Two or more read as "move".',
  '신호 네 가지를 세요. 올해 글자와 태어난 달의 합, 둘의 충, 10하우스의 해(프로펙션), 중천점(MC)의 목성. 둘 이상이면 "옮기기"로 봐요.'
)
const MOVE_EXACT_NONE = b(
  'The four: a letter of the year combined with the birth month, a clash between them, a tenth-house profection year, Jupiter at the MC.',
  '네 가지: 올해 글자와 태어난 달의 합, 둘의 충, 10하우스의 해(프로펙션), 중천점(MC)의 목성.'
)

/** Two of the four signs turn with the hour. Without a time or a city they are open, not absent. */
function movePlain(f: ReportFacts, signs: Bi[]): Bi {
  const { asc, facts } = f.context
  const list = { en: signs.map((s) => s.en).join('; '), ko: signs.map((s) => s.ko).join('. ') }
  const n = signs.length
  if (asc !== null)
    return n
      ? b(`${COUNT[n]}: ${list.en}.`, `네 가지 신호 가운데 ${COUNT_KO[n]}. ${list.ko}.`)
      : b(
          'We look for four signs of a change. None of them is there this year.',
          '바뀐다는 신호 네 가지를 봐요. 올해는 하나도 없어요.'
        )
  const need = facts.meta.timeUnknown
    ? b('the time you were born', '태어난 시간')
    : b('the city you were born in', '태어난 도시')
  return fill(
    n
      ? b(
          `We look for four signs of a change. Two of them need {need}. Of the other two, ${n === 1 ? 'one is' : 'both are'} there: ${list.en}.`,
          `바뀐다는 신호 네 가지 가운데 둘은 {need:이} 있어야 알 수 있어요. 나머지 둘${n === 1 ? ' 가운데 하나가 있어요' : '은 다 있어요'}. ${list.ko}.`
        )
      : b(
          'We look for four signs of a change. Two of them need {need}, and the other two are not there this year.',
          '바뀐다는 신호 네 가지 가운데 둘은 {need:이} 있어야 알 수 있어요. 나머지 둘은 올해 없어요.'
        ),
    { need }
  )
}
const rangeList = (spans: ReadonlyArray<{ from: string; to: string }>) =>
  b(
    `${spans.map((s) => dateWords.range(s).en).join(', and ')}.`,
    `${spans.map((s) => dateWords.range(s).ko).join(', ')}.`
  )
const COUNT_KO = ['', '하나예요', '둘이에요', '셋이에요', '넷이 다 있어요'] as const
const COUNT = [
  '',
  'One sign out of four',
  'Two signs out of four',
  'Three signs out of four',
  'All four signs',
] as const

function youPart(f: ReportFacts): ReportPart {
  const { natal, longitudes, facts, minor, asc } = f.context
  const moon = moonSign(f)
  const habit = HABITS[natal.dayStem + natal.dayBranch]
  // Without a birth time Venus may have changed its sign that day: then nothing is said about it.
  const venus = longitudes.Venus
  const sure =
    typeof venus === 'number' &&
    (!facts.meta.timeUnknown || signIndex(venus - 0.7) === signIndex(venus + 0.7))
  const past = f.past
  const question = past
    ? join(
        fill(b('{year} was the last {animal} year.', '지난 {animal}의 해는 {year}년이에요.'), {
          year: b(String(past.year), String(past.year)),
          animal: ANIMAL[f.year.branch],
        }),
        (past.age >= ADULT_AGE ? PAST_ADULT : PAST_CHILD)[past.touch.area][past.touch.how]
      )
    : null
  return {
    id: 'you',
    label: b('You', '나'),
    headline: habit.headline,
    art: null,
    lines: [
      habit.line,
      ...(sure && !minor ? [VENUS_STYLE[signOf(venus)]] : []),
      ...(f.year.chapter ? [chapterLine(f.year.chapter)] : []),
    ],
    facts: [
      ...(asc === null
        ? []
        : [{ name: b('First impression', '첫인상'), text: FIRST_LOOK[signOf(asc)] }]),
      ...(moon ? [{ name: b('When you are upset', '속상할 때'), text: UPSET[moon] }] : []),
    ],
    say: null,
    question,
    why: habitWhy(f),
  }
}

/** Saju counts life in ten-year chapters. Only named when a new one starts inside the year. */
const chapterLine = (c: NonNullable<ReportFacts['year']['chapter']>) =>
  fill(
    b(
      'Around {date} a new ten-year chapter of your saju starts. The last one was about {before}. This one is about {role}.',
      '{date} 무렵 사주의 새 10년이 시작돼요. 지난 10년의 주제는 {before:이었고}, 앞으로 10년은 {role:이에요}.'
    ),
    { date: dateWords.plain(c.date), before: ROLE_MEANS[c.before], role: ROLE_MEANS[c.role] }
  )

/** A good day may lie in the hard stretch. Then both are said in one place. */
function daysInside(x: Frame, pieces: ReadonlyArray<{ from: string; to: string }>): Bi | null {
  const inside = x.days.filter(
    ({ day: { date } }) =>
      date >= x.f.context.today && pieces.some((p) => p.from <= date && date <= p.to)
  )
  if (!inside.length) return null
  const days = inside.map((d) => dateWords.plain(d.day.date))
  return fill(
    b(
      '{days} still {stands}. Keep the evening and drop something else that week.',
      '이때라도 {days} 약속은 그대로 두고, 그 주의 다른 일을 하나 빼세요.'
    ),
    { days: listBi(days), stands: days.length > 1 ? b('stand', '') : b('stands', '') }
  )
}

function hardPart(x: Frame): ReportPart | null {
  const { f } = x
  const { heavy } = f
  if (!heavy) return null
  const body = HEAVY_BODY[heavy.body]
  const { minor, natal } = f.context
  const point = minor
    ? HEAVY_POINT[heavy.point].young
    : pickOf(f, 'heavy', 2)
      ? HEAVY_POINT_MORE[heavy.point]
      : HEAVY_POINT[heavy.point].adult
  const whole = dateWords.range(heavy)
  const parted = heavy.pieces.length > 1
  const range = parted ? b(`on and off from ${whole.en}`, `${whole.ko} 사이에 몇 번씩`) : whole
  return {
    id: 'hard',
    label: b('The hard stretch', '힘든 때'),
    headline: capBi(fill(minor ? body.young : body.headline, { range })),
    art: null,
    lines: [
      point.looks,
      point.act,
      ...[daysInside(x, heavy.pieces)].filter((l) => l !== null),
      ...(heavy.startsBefore || heavy.runsPast
        ? [
            heavy.startsBefore && heavy.runsPast
              ? b(
                  'It started last year and runs into the next one.',
                  '작년에 시작해서 내년까지 이어져요.'
                )
              : heavy.startsBefore
                ? b(
                    'It started last year. This is the end of it.',
                    '작년에 시작된 일이고, 올해 끝나요.'
                  )
                : b('It runs into the next year.', '내년까지 이어져요.'),
          ]
        : []),
    ],
    facts: parted
      ? [{ name: b('The weeks that count', '눌리는 때'), text: rangeList(heavy.pieces) }]
      : [],
    say: HARD_SAY[natal.dayStem],
    question: null,
    why: heavyWhy(f),
  }
}

const between = (s: { from: string; to: string }) =>
  b(`between ${dateWords.plain(s.from).en} and ${dateWords.plain(s.to).en}`, dateWords.range(s).ko)

function beforePart(f: ReportFacts, version: 'single' | 'with'): ReportPart | null {
  const [first, ...others] = f.returns.filter((r) => r.to >= f.context.today)
  if (!first) return null
  const t = BEFORE[version][String(first.who) as '5' | '7' | '11' | 'venus']
  const when = between(first)
  return {
    id: 'before',
    label: b('Someone from before', '예전 사람'),
    headline: fill(t.headline, { range: when }),
    art:
      version === 'single' && !f.partner?.west && f.partner?.place === 'newer'
        ? null
        : { kind: 'thing', place: 'newer', alt: THING_WORDS.newer },
    lines: [
      ...t.lines,
      ...(others.length
        ? [
            fill(b('The same can happen {also}.', '{also}에도 비슷할 수 있어요.'), {
              also: b(
                others.map((r) => between(r).en).join(', and '),
                others.map((r) => dateWords.range(r).ko).join(', ')
              ),
            }),
          ]
        : []),
    ],
    facts: [],
    say: t.say,
    question: null,
    why: beforeWhy(f, first, t.means),
  }
}

export function buildParts(x: Frame): ReportPart[] {
  const { f, version } = x
  return [
    version === 'single' ? personPart(f) : version === 'with' ? togetherPart(f) : null,
    workPart(x),
    youPart(f),
    hardPart(x),
    version === 'young' ? null : beforePart(f, version),
  ].filter((p): p is ReportPart => p !== null)
}
