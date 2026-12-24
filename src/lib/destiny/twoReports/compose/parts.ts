/** The parts under the twelve months. A part without a fact behind it is left out. */
import type { Bi, PlaceId, ReportPart, Span, VersionId } from '../types'
import type { ReportFacts } from '../facts'
import type { Introducer, PillarId } from '../facts/partner'
import { THING_WORDS } from '../faceArt'
import {
  FIRST_LOOK,
  HABITS,
  KEEPS_IN,
  SAYS_IT,
  UPSET,
  UPSET_KEEPS_IN,
  UPSET_SAYS_IT,
  VENUS_STYLE,
  VENUS_STYLE_WITH,
} from '../text/habits'
import { LATER_NEWER, WORK_LATER } from '../text/later'
import { MONEY } from '../text/money'
import {
  BEFORE,
  HEAVY_BODY,
  HARD_SAY,
  HEAVY_REST,
  HEAVY_POINT,
  HEAVY_POINT_MORE,
  MOVE_COUNT,
  MOVE_SIGNS,
  MOVE_WHEN,
  WORK_TEXT,
  WORK_YOUNG,
} from '../text/parts'
import { ROLE_MEANS } from '../text/monthRows'
import { AGE, DISTANCE, FACES, INTRODUCER, WORK_OF_PLANET, YOUNGER_ADULT } from '../text/person'
import { b, cap, dateWords, fill, join, listBi, why } from '../words'
import { addDays, spanDays } from '../facts/dates'
import { signIndex, signOf } from '../facts/context'
import { MAYBE, type Frame } from './frame'
import { returnId } from './months'
import { coupleWords, personWords, pickOf } from './pick'
import {
  beforeWhy,
  habitWhy,
  heavyWhy,
  holdExact,
  holdShort,
  isLater,
  moneyWhy,
  moonSign,
  target,
  touchyWhy,
  workWords,
  yearWhy,
} from './reasons'

const FAR_PLACES: ReadonlySet<PlaceId> = new Set(['h5', 'h7', 'h9', 'h11', 'h12'])
const HOBBY_PLACES: ReadonlySet<PlaceId> = new Set(['h5', 'h9', 'h11'])
/** A friend, a sister or a co-worker does not bring somebody from "another circle". */
const CLOSE: ReadonlySet<Introducer> = new Set(['friend', 'newer'])
function nearFits(distance: PillarId, place: PlaceId, introducer: Introducer): boolean {
  if (distance === 'year' && CLOSE.has(introducer)) return false
  if (!place.startsWith('h')) return true
  if (distance === 'year') return FAR_PLACES.has(place)
  if (distance === 'time') return HOBBY_PLACES.has(place)
  return place !== 'h9'
}

/** One under the other. */
const lines = (rows: readonly Bi[]): Bi =>
  b(rows.map((r) => r.en).join('\n'), rows.map((r) => r.ko).join('\n'))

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
  if (p.distance && nearFits(p.distance, p.place, p.introducer.id))
    facts.push({ name: b('Near or far', '가까운지'), text: DISTANCE[p.distance] })
  const { id } = p.introducer
  if (p.place === id || (id !== 'self' && id !== 'nobody'))
    facts.push({
      // On a trip or in a class nobody makes the introduction, but somebody can take you along.
      name:
        p.place === id
          ? b('Who introduces you', '누가 이어 주나')
          : b('Who can help', '도와줄 사람'),
      text: id === 'newer' && isLater(f) ? LATER_NEWER : INTRODUCER[id],
    })
  if (p.age)
    facts.push({
      name: b('Age', '나이'),
      text: p.age === 'younger' && f.context.ageOnJan1 < 30 ? YOUNGER_ADULT : AGE[p.age],
    })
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
    // The reason stands behind the scene already.
    why: null,
  }
}

function togetherPart(f: ReportFacts): ReportPart {
  const c = coupleWords(f)
  // The first touchy month stands on screen 1 with its name; here are its dates, and a second one.
  const [first, second] = f.touchy
  return {
    id: 'together',
    label: b('The two of you', '두 사람'),
    headline: c.part,
    art: null,
    lines: [
      join(b('What goes wrong:', '꼬이는 때:'), c.trips),
      join(b('What helps:', '도움 되는 것:'), c.works),
    ],
    facts: first
      ? [
          {
            name: b('Go easy', '조심할 때'),
            text: rangeList(second ? [first, second] : [first]),
          },
        ]
      : [],
    say: null,
    why: first ? touchyWhy(f, first) : yearWhy(f, true),
  }
}

function workPart({ f, v: { path } }: Frame): ReportPart {
  const { minor, today } = f.context
  const { shape, hold } = f.work
  const later = isLater(f)
  const text = minor
    ? WORK_YOUNG[shape.verdict]
    : later
      ? WORK_LATER[shape.verdict]
      : WORK_TEXT[shape.verdict][pickOf(f, 'work', 3)]
  const words = workWords(f)
  const v = {
    year: b(String(f.year.year), String(f.year.year)),
    careerFrom: shape.careerFrom ? dateWords.plain(shape.careerFrom) : b('', ''),
    careerUntil: shape.careerUntil ? dateWords.plain(shape.careerUntil) : b('', ''),
    jupiter: shape.jupiterDate ? dateWords.plain(shape.jupiterDate) : b('', ''),
    work: words.work,
    career: words.year,
    careerPoint: target(f, 'MC'),
  }
  const signs = shape.signs.map((s) =>
    fill(MOVE_SIGNS[s === 'careerYear' && shape.careerUntil ? 'careerRuns' : s], v)
  )
  // The same weeks as in the twelve orders, so the two never disagree.
  const best = path.flatMap((s) => (s.rule === 'ask' && s.to >= today ? [s.ask] : []))
  // Four days left over from December are no advice.
  const waits = hold.filter((h) => h.to >= today && spanDays(h) >= 7)
  const facts: ReportPart['facts'] = []
  const count = String(signs.length) as '2' | '3' | '4'
  const moves = shape.verdict === 'move' && !minor && !later
  if (best.length && !minor)
    facts.push({
      name: later
        ? b('Good time to ask for something', '부탁하기 좋은 때')
        : best.length === 1 && spanDays(best[0]) <= 7
          ? b('Best week to apply or ask', '지원하거나 부탁하기 좋은 주')
          : b('Best weeks to apply or ask', '지원하거나 부탁하기 좋은 때'),
      text: rangeList(best.map((a) => ({ ...a, maybe: !a.sky && !a.reasons.includes('join') }))),
    })
  const turn = shape.careerUntil ?? shape.careerFrom
  if (moves && turn && turn > today)
    facts.push({
      name: b('When to move', '옮기는 때'),
      text: fill(MOVE_WHEN[shape.careerUntil ? 'until' : 'from'], v),
    })
  if (waits.length && !minor)
    facts.push({
      name: b('Better not', '피할 때'),
      text: lines(waits.map((h) => join(rangeList([h]), holdShort(f, h)))),
    })
  return {
    id: 'work',
    label: minor ? b('School', '학교') : later ? b('What you do', '하는 일') : b('Work', '일'),
    headline: text.headline,
    art: minor ? null : { kind: 'desk', alt: THING_WORDS.desk },
    lines: [
      ...(moves ? [MOVE_COUNT[f.context.asc === null ? 'half' : count]] : []),
      ...text.lines.map((l) => fill(l, v)),
    ],
    facts,
    say: null,
    why: why(
      movePlain(f, signs),
      join(signs.length ? MOVE_EXACT : MOVE_EXACT_NONE, ...(minor ? [] : holdExact(f, waits)))
    ),
  }
}

/** Money: a habit for the year, the months that belong to money and the one to lend nothing. */
function moneyPart(f: ReportFacts): ReportPart | null {
  const { money } = f
  if (!money) return null
  const { today } = f.context
  const good = money.good.filter((s) => s.to >= today)
  const careful = money.careful && money.careful.to >= today ? money.careful : null
  if (!good.length && !careful) return null
  const t = MONEY[f.year.role]
  return {
    id: 'money',
    label: b('Money', '돈'),
    headline: t.headline,
    art: { kind: 'purse', alt: THING_WORDS.purse },
    lines: [t.rule],
    facts: [
      ...(good.length
        ? [{ name: b('Good for money', '돈에 좋은 때'), text: rangeList(good) }]
        : []),
      ...(careful
        ? [{ name: b('Lend nothing', '빌려주지 말 때'), text: rangeList([careful]) }]
        : []),
    ],
    say: t.say,
    why: moneyWhy(f, good, careful),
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
/** "May 5 to 14, and July 7 to August 6." Two stretches that touch are one. */
function rangeList(spans: ReadonlyArray<Span & { maybe?: boolean }>): Bi {
  const joined: Array<Span & { maybe?: boolean }> = []
  for (const s of [...spans].sort((a, z) => a.from.localeCompare(z.from))) {
    const last = joined[joined.length - 1]
    if (last && !!last.maybe === !!s.maybe && s.from <= addDays(last.to, 1))
      joined[joined.length - 1] = { ...last, to: s.to > last.to ? s.to : last.to }
    else joined.push(s)
  }
  const together = joined.length > 1 && joined.every((s) => s.maybe)
  const texts = joined.map((s) => {
    const range = dateWords.range(s)
    return s.maybe && !together
      ? b(`${range.en} ${MAYBE.range.en}`, `${range.ko}${MAYBE.range.ko}`)
      : range
  })
  const list = b(
    `${texts.map((t) => t.en).join(', and ')}.`,
    `${texts.map((t) => t.ko).join(', ')}.`
  )
  return together ? join(list, MAYBE.ranges) : list
}
const COUNT_KO = ['', '하나예요', '둘이에요', '셋이에요', '넷이 다 있어요'] as const
const COUNT = [
  '',
  'One sign out of four',
  'Two signs out of four',
  'Three signs out of four',
  'All four signs',
] as const

function youPart(f: ReportFacts, version: VersionId): ReportPart {
  const { natal, longitudes, facts, asc } = f.context
  const moon = moonSign(f)
  const pillar = natal.dayStem + natal.dayBranch
  const habit = HABITS[pillar]
  // Without a birth time Venus may have changed its sign that day: then nothing is said about it.
  const venus = longitudes.Venus
  const sure =
    typeof venus === 'number' &&
    (!facts.meta.timeUnknown || signIndex(venus - 0.7) === signIndex(venus + 0.7))
  const likes =
    !sure || version === 'young'
      ? null
      : (version === 'with' ? VENUS_STYLE_WITH : VENUS_STYLE)[signOf(venus)]
  return {
    id: 'you',
    label: b('You', '나'),
    headline: habit.headline,
    art: null,
    lines: [
      habit.line,
      ...(likes ? [likes] : []),
      ...(f.year.chapter ? [chapterLine(f.year.chapter)] : []),
    ],
    facts: [
      ...(asc === null
        ? []
        : [{ name: b('First impression', '첫인상'), text: FIRST_LOOK[signOf(asc)] }]),
      ...(moon
        ? [{ name: b('When you are upset', '속상할 때'), text: upsetOf(pillar, moon) }]
        : []),
    ],
    say: null,
    why: habitWhy(f),
  }
}

/** Never "you keep it to yourself" beside "you tell three people": then one line says both. */
const upsetOf = (pillar: string, moon: string): Bi =>
  (KEEPS_IN.has(pillar) && UPSET_KEEPS_IN[moon]) ||
  (SAYS_IT.has(pillar) && UPSET_SAYS_IT[moon]) ||
  UPSET[moon]

/** Saju counts life in ten-year chapters. Only named when a new one starts inside the year. */
const chapterLine = (c: NonNullable<ReportFacts['year']['chapter']>) =>
  fill(
    b(
      'Around {date} a new ten-year chapter of your saju starts. The last one was about {before}. This one is about {role}.',
      '{date} 무렵 사주의 새 10년이 시작돼요. 지난 10년의 주제는 {before:이었고}, 앞으로 10년은 {role:이에요}.'
    ),
    { date: dateWords.plain(c.date), before: ROLE_MEANS[c.before], role: ROLE_MEANS[c.role] }
  )

function hardPart({ f }: Frame): ReportPart | null {
  const { heavy } = f
  if (!heavy?.weeks.length) return null
  const body = HEAVY_BODY[heavy.body]
  const { minor, natal } = f.context
  const point = minor
    ? HEAVY_POINT[heavy.point].young
    : pickOf(f, 'heavy', 2)
      ? HEAVY_POINT_MORE[heavy.point]
      : HEAVY_POINT[heavy.point].adult
  const { weeks } = heavy
  return {
    id: 'hard',
    label: weeks.length > 1 ? b('The heavy weeks', '힘든 주') : b('The heavy week', '힘든 주'),
    headline: fill(minor ? body.young : body.headline, {
      dates: listBi(weeks.map((w) => dateWords.plain(w.date))),
    }),
    art: { kind: 'clock', alt: THING_WORDS.clock },
    lines: [point.looks, point.act, HEAVY_REST[String(weeks.length) as '1' | '2' | '3']],
    facts: [],
    say: HARD_SAY[natal.dayStem],
    why: heavyWhy(f),
  }
}

const between = (s: { from: string; to: string }) =>
  b(`between ${dateWords.plain(s.from).en} and ${dateWords.plain(s.to).en}`, dateWords.range(s).ko)

function beforePart({ f, v }: Frame, version: 'single' | 'with'): ReportPart | null {
  // One of the twelve months tells it already.
  if (v.path.some((s) => s.rule === 'back')) return null
  const [first, ...others] = f.returns.filter((r) => r.to >= f.context.today)
  if (!first) return null
  const t = BEFORE[version][returnId(first.who)]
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
    why: beforeWhy(f, first, t),
  }
}

export function buildParts(x: Frame): ReportPart[] {
  const { f, version } = x
  return [
    version === 'single' ? personPart(f) : version === 'with' ? togetherPart(f) : null,
    workPart(x),
    moneyPart(f),
    youPart(f, version),
    hardPart(x),
    version === 'young' ? null : beforePart(x, version),
  ].filter((p): p is ReportPart => p !== null)
}
