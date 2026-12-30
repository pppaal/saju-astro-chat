/**
 * 두 사람 상담의 메모(must-tell list) — 한 사람 메모(src/lib/destiny/mustTell)와 같은 규칙이고, 여기에는 두 사람 사이의
 * 주제가 있다. 사실은 두 사람 표(coupleRawTables)와 같은 계산에서 읽는다.
 *
 * 한 사람이라도 만 18세 미만이면 메모가 없다. 짝으로 읽지 않는 어른(친구, 가족, 동업)에게는 끌리는 점, 함께 사는 집,
 * 결혼과 때가 없다. 글에는 이름 자리({A} · {B})만 있다(withCoupleNames). 순수: '지금'은 opts.now 로만.
 */
import {
  coupleBirths,
  meetingPlaces,
  meetingsOf,
  personOptions,
  skyBetween,
  trioText,
  type MeetingPair,
} from '@/lib/compatibility/coupleRawTables'
import {
  NAME,
  readsAsCouple,
  zoneOf,
  type CoupleInput,
  type CoupleOptions,
  type Who,
} from '@/lib/compatibility/coupleSheet'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { asksInOrder, writeList, type TellPlan, type TellQuestion } from '@/lib/destiny/mustTell'
import {
  godsOf,
  isHard,
  isJoining,
  isSoft,
  loadTellPerson,
  meetingRank,
  partnerGroup,
  plainAspect,
  PLANETS,
  SAJU,
  SKY,
  tellFacts,
  type Book,
  type Fact,
  type TellPerson,
} from '@/lib/destiny/mustTell/facts'
import { readAsks, type CoupleTopic, type TellAsk } from '@/lib/destiny/mustTell/kind'
import { writeLongList } from '@/lib/destiny/mustTell/long'
import { laterCycles } from '@/lib/destiny/mustTell/longYears'
import { writeMenu, type Menu, type MenuPart } from '@/lib/destiny/mustTell/menu'
import type { Point } from '@/lib/destiny/mustTell/points'
import { ziweiFacts } from '@/lib/destiny/mustTell/ziwei'
import { both, halves, type TopicKey } from '@/lib/destiny/mustTell/text'
import {
  bodyName,
  elementNameOfKo,
  houseName,
  L,
  relationName,
  tenGodName,
} from '@/lib/destiny/rawTables/words'
import { sheetYoung } from '@/lib/destiny/sheetRows'
import { elementOfKo, type SheetLang, type SheetPillar } from '@/lib/destiny/sheetWords'

const LOVE = ['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant']
const TALK = [...LOVE, 'Mercury', 'Saturn']
const SLOW = ['Jupiter', 'Saturn']
const STAY = ['Sun', 'Moon', 'Venus', 'Ascendant', ...SLOW]
/** 두 사람의 글자가 만날 때 — 일주에 닿는 것이 먼저. */
const DAY_FIRST: readonly SheetPillar[] = ['day', 'month', 'time', 'year']
const QUARREL = ['천간충', '지지충', '지지형', '원진', '지지해']
/** 왜 싸우는지 물으면 두 차트 사이의 각을 이만큼 — 그 질문의 답이 거기 있다. */
const CLASHES = 4
/** 앞으로의 10년은 저마다 셋까지. */
const TEN_YEARS = 3

type Maybe = Fact | null

function couplePoints(
  a: TellPerson,
  b: TellPerson,
  { love, long, lang }: { love: boolean; long?: boolean; lang: SheetLang }
) {
  const two = [a, b] as const
  const f = { A: tellFacts(a, lang), B: tellFacts(b, lang) }
  type Facts = typeof f.A
  const saju = a.view.saju && b.view.saju ? [a.view.saju, b.view.saju] : null
  const between = skyBetween({ a, b })
  /** 주제의 궁이나 때(자미두수) — 두 사람에게서. 명반이 없으면(짧은 메모에는 늘) 비어 있다. */
  const palaces = [a, b].map((p) => ziweiFacts(p, lang))
  const ofBoth = (book: Book, topic: TopicKey): string[] =>
    palaces.flatMap((x, i) =>
      book.take(x.of(topic, []), topic === 'cycle' ? 1 : 2).map((text) => `${two[i].name} ${text}`)
    )
  /** 두 사람에게서 하나씩 — '{A} 일간 …'. */
  const each = (book: Book, of: (x: Facts) => Maybe[], n = 1): string[] =>
    (['A', 'B'] as const).flatMap((who) =>
      book.take(of(f[who]), n).map((text) => `${NAME[who]} ${text}`)
    )
  const point = (
    topic: TopicKey,
    mine: (book: Book) => string[],
    sky: (book: Book) => string[]
  ): Point => [topic, (book) => halves(mine(book), sky(book), lang, ofBoth(book, topic))]
  const none = () => []

  /** 상대의 일간이 나에게 무슨 십신인가. */
  const meaning = (me: 0 | 1): Maybe => {
    if (!saju) return null
    const [mine, other] = [two[me], two[1 - me]]
    const x = other.view.saju!.facts.pillars.day!
    const god = tenGodName(godsOf(mine, x)[0], lang)
    const text = L(
      lang,
      `${other.name}'s day stem ${x.stem} is ${god} for ${mine.name}`,
      `${mine.name}에게 ${other.name}의 일 ${x.stem} ${god}`
    )
    return { order: SAJU.day, key: `meaning:${me}`, text }
  }

  /** 서로 만나는 글자 — 일주에 닿는 것, 월주에 닿는 것, 관계의 차례. 파는 없다. */
  function letters(wanted: (kind: string) => boolean): Fact[] {
    if (!saju) return []
    const { pairs, trios } = meetingsOf(a.view, b.view)
    const firm = ([x, y]: MeetingPair['at']) =>
      !x.some((k) => a.shaky.includes(k)) && !y.some((k) => b.shaky.includes(k))
    const met = pairs.flatMap((m) => {
      const kinds = [...m.kinds].filter(wanted).sort((x, y) => meetingRank(x) - meetingRank(y))
      if (!kinds.length || !firm(m.at)) return []
      const [mine, theirs] = meetingPlaces(m, lang)
      const names = [...new Set(kinds.map((k) => relationName(k, lang)))].join('·')
      const text = `${NAME.A} ${mine} - ${NAME.B} ${theirs} ${names}`
      return [{ at: m.at.flat(), rank: meetingRank(kinds[0]), text }]
    })
    const whole = trios.flatMap((t) => {
      const at: MeetingPair['at'] = [t.a.flatMap((x) => x.at), t.b.flatMap((x) => x.at)]
      return t.kind === '지지삼합' && wanted(t.kind) && firm(at)
        ? [
            {
              at: at.flat(),
              rank: meetingRank(t.kind),
              text: trioText(t, lang).replace(/, /g, '·'),
            },
          ]
        : []
    })
    const weight = (at: SheetPillar[]) =>
      at
        .map((k) => DAY_FIRST.indexOf(k))
        .sort((x, y) => x - y)
        .join('')
    return [...met, ...whole]
      .sort((x, y) => weight(x.at).localeCompare(weight(y.at)) || x.rank - y.rank)
      .map(({ text }) => ({ order: SAJU.meeting, key: `letters:${text}`, text }))
  }

  /** 두 차트 사이의 각 — 가까운 것부터. */
  const aspects = (wanted: (from: string, to: string, aspect: string) => boolean): Fact[] =>
    (between?.aspects ?? [])
      .filter((x) => wanted(x.from.name, x.to.name, x.type))
      .map((x) => {
        const [from, to] = [bodyName(x.from.name, lang), bodyName(x.to.name, lang)]
        const text = `${NAME.A} ${from} - ${NAME.B} ${to} ${plainAspect(x.type, lang)}`
        return { order: SKY.contact, key: `aspect:${text}`, text }
      })
  const among = (ends: readonly string[]) => (from: string, to: string) =>
    ends.includes(from) && ends.includes(to)

  /** 내게 도움이 되는 오행이 상대에게 몇 개 있나. */
  const fills = (me: 0 | 1): Maybe => {
    if (!saju) return null
    const [mine, other] = [two[me], two[1 - me]]
    const y = mine.view.saju!.facts.yongsin
    if (!y || !mine.view.saju!.natal.roles || !mine.helpfulKnown || other.shaky.length) return null
    const n = other.view.saju!.facts.fiveElements[elementOfKo(y.primaryYongsin)]
    const el = elementNameOfKo(y.primaryYongsin, lang)
    const text = L(
      lang,
      `${mine.name} helpful element ${el} (${other.name} has ${el} ${n})`,
      `${mine.name} 용신 ${el}(${other.name} 오행에 ${el} ${n})`
    )
    return { order: SAJU.helpful, key: `fills:${me}`, text }
  }

  /** 집을 뜻하는 자리와 거기 드는 상대의 행성 — 첫 사람의 시간을 모르면 둘을 바꾼다. */
  function shared(book: Book): string[] {
    const host: Who = between?.guests.B ? 'A' : 'B'
    const guest: Who = host === 'A' ? 'B' : 'A'
    const inn = between?.guests[guest]
    if (!inn) return []
    const own = book
      .take([f[host].house(4, book), f[host].house(2, book)], 1)
      .map((text) => `${NAME[host]} ${text}`)
    const visit = [4, 2, 8].flatMap((n): Fact[] => {
      const names = PLANETS.filter((x) => inn.some((g) => g.planet === x && g.inHouse === n))
        .slice(0, 2)
        .map((x) => bodyName(x, lang))
      const text = L(
        lang,
        `${NAME[guest]}'s ${both(names, lang)} in ${NAME[host]}'s ${houseName(n, lang)}`,
        `${NAME[guest]}의 ${both(names, lang)}은 ${NAME[host]}의 ${houseName(n, lang)}`
      )
      return names.length ? [{ order: SKY.fullHouse, key: `guest:${n}`, text }] : []
    })
    return [...own, ...book.take(visit, 1)]
  }

  const natures = point(
    'both',
    (book) => each(book, (x) => [x.stem()]),
    (book) => each(book, (x) => [x.planet('Sun')])
  )
  const meant = point(
    'meaning',
    (book) => book.take([meaning(0), meaning(1)]),
    (book) => each(book, (x) => [x.planet('Moon')])
  )
  const drawn = point('drawn', none, (book) =>
    book.take(aspects((x, y, kind) => among(LOVE)(x, y) && isSoft(kind)))
  )
  const arguing = (topic: 'quarrel' | 'clash', n: number) =>
    point(
      topic,
      (book) => book.take(letters((kind) => QUARREL.includes(kind))),
      (book) =>
        book.take(
          aspects((x, y, kind) => among(TALK)(x, y) && isHard(kind)),
          n
        )
    )
  const lasting = point(
    'lasting',
    (book) => book.take(letters(isJoining)),
    (book) =>
      book.take(
        aspects(
          (x, y, kind) =>
            among(STAY)(x, y) && isSoft(kind) && (SLOW.includes(x) || SLOW.includes(y))
        )
      )
  )
  const filling = point('fills', (book) => book.take([fills(0), fills(1)]), none)
  const home = point('shared', (book) => each(book, (x) => [x.seat()]), shared)

  const cycle = point(
    'cycle',
    (book) => each(book, (x) => [x.cycleNow()]),
    (book) => each(book, (x) => x.returnsSoon())
  )
  // 긴 메모에는 짝을 대하는 방식(부부궁 — 짝으로 읽는 사이만)과 저마다 지금 지나는 10년도 있다.
  const money = point(
    'money',
    (book) => each(book, (x) => [x.group('wealth')]),
    (book) => each(book, (x) => [x.house(2, book)])
  )
  /** 저마다의 이야기 — 이어 물어도 새 사실이 남게 넉넉히 대고 둘씩 고른다. */
  const own = (
    topic: TopicKey,
    saju: (x: Facts) => Maybe[],
    sky: (x: Facts, book: Book) => Maybe[]
  ): Point =>
    point(
      topic,
      (book) => each(book, saju, 2),
      (book) => each(book, (x) => sky(x, book), 2)
    )
  const purses = own(
    'money',
    (x) => [x.group('wealth'), x.group('output'), x.group('companion'), x.helpful()],
    (x, book) => [x.house(2, book), x.house(8, book), x.planet('Venus'), x.planet('Jupiter')]
  )
  const where = own(
    'place',
    (x) => [x.month(), x.year(), x.group('resource')],
    (x, book) => [x.house(4, book), x.planet('Moon'), x.house(9, book)]
  )
  const working = own(
    'talent',
    (x) => [x.structure(), x.month(), x.group('officer')],
    (x, book) => [x.angle('MC'), x.inHouse(10), x.planet('Mercury'), x.house(6, book)]
  )
  /** 집과 돈, 일, 가족을 물으면 그 이야기가 두 사람 이야기의 앞에 선다. */
  const about: Readonly<Record<CoupleTopic, Point[]>> = {
    moving: [...(love ? [home] : []), where, purses],
    money: [purses, ...(love ? [home] : [])],
    work: [working, purses],
    study: [
      own(
        'learning',
        (x) => [x.group('resource'), x.group('output'), x.structure()],
        (x, book) => [x.planet('Mercury'), x.house(3, book), x.house(9, book)]
      ),
    ],
    family: [
      own(
        'home',
        (x) => [x.year(), x.group('resource')],
        (x, book) => [x.house(4, book), x.planet('Moon')]
      ),
      own(
        'giving',
        (x) => [x.group('companion'), x.group('output')],
        (x) => [x.planet('Venus'), ...x.contacts(['Moon']).slice(0, 1)]
      ),
    ],
  }
  const more: Point[] = long ? [...(love ? [point('partnerSeat', none, none)] : []), cycle] : []

  const couple: Point[] = [
    natures,
    meant,
    ...(love ? [drawn] : []),
    arguing('quarrel', 2),
    lasting,
    filling,
    ...(love ? [home] : []),
    ...more,
  ]
  const quarrel: Point[] = [natures, meant, arguing('clash', CLASHES), lasting, filling, ...more]

  const group = (x: Facts, p: TellPerson) => {
    const partner = partnerGroup(p)
    return partner && x.group(partner)
  }
  const wedding = (times: boolean): Point[] => [
    point(
      'marriageSeat',
      (book) => each(book, (x) => [x.seat(), group(x, x === f.A ? a : b)], 2),
      (book) =>
        each(book, (x) => [x.house(7, book, ['Venus']), x.planet('Venus'), x.lordOfSeven()], 2)
    ),
    ...(times
      ? [
          point(
            'partnerYears',
            (book) =>
              (['A', 'B'] as const).flatMap((k) => {
                const years = book.take(f[k].partnerYears(), 5)
                return years.length ? [`${NAME[k]} ${L(lang, '', '세운 ')}${years.join(', ')}`] : []
              }),
            none
          ),
        ]
      : []),
    cycle,
  ]
  /** 함께 살고 일하는 것도, 두 집안의 일도 두 사람 사이에 달렸다 — 어떻게 맞고, 다투고, 오래가나. */
  const together = [natures, meant, arguing('quarrel', 2), lasting, filling]
  return {
    couple,
    quarrel,
    wedding,
    about,
    purses,
    whole: [money, working],
    natures,
    lasting,
    together,
  }
}

/** 결혼 날을 잡는 사이가 아니면 지금 지나는 계절부터 센다 — 부부, 헤어진 사이, 짝사랑. */
const NOT_TO_BE_WED: readonly string[] = ['spouse', 'ex', 'crush']

/** 두 사람 상담의 메모 — 종류를 모르는 질문이거나 한 사람이라도 만 18세 미만이면 ''. */
export async function buildCoupleMustTell(
  input: CoupleInput,
  opts: CoupleOptions & TellQuestion & { names?: ReadonlyArray<string | null | undefined> }
): Promise<string> {
  const { now, question, earlier, lang, fresh, names, long, ziwei } = opts
  const viewerTimeZone = zoneOf(input, opts)
  if ([input.a, input.b].some((p) => sheetYoung(p, { now, viewerTimeZone }))) return ''
  const at = { ...coupleBirths(input, names), today: ymdInTz(now, viewerTimeZone) }
  const asks = readAsks(question, earlier, { pair: true, ...at, long })
  if (!asks.now) return ''
  const own = personOptions(input, opts)
  const years = [asks.now, asks.before, ...(long ? asks.all : [])].flatMap((x) => x?.years ?? [])
  const [a, b] = await Promise.all([
    loadTellPerson(input.a, { ...own, years, name: NAME.A, long, ziwei }),
    loadTellPerson(input.b, { ...own, years, name: NAME.B, long, ziwei }),
  ])
  const love = readsAsCouple(input, opts)
  const points = couplePoints(a, b, { love, long, lang })
  const wed = !NOT_TO_BE_WED.includes(input.relation ?? '')
  const plan = (ask: TellAsk): TellPlan => {
    const times = love && !ask.noTimes
    // 왜 싸우는지 묻는 말에 결혼할 때를 말하지 않는다.
    if (ask.kind === 'quarrel')
      return { points: points.quarrel, topic: times && ask.when ? 'love' : null }
    return {
      points: love && wed && ask.kind === 'wedding' ? points.wedding(times) : points.couple,
      topic: !times ? null : wed ? 'wedding' : 'love',
    }
  }
  if (long) {
    // 긴 답은 왜 싸우는지 묻는 말에도 때를 말한다. 짝으로 읽지 않는 어른에게는 결혼이나 사랑이 아니라 두루의 때다.
    const topicOf = (ask: TellAsk) => {
      if (ask.noTimes) return null
      // 돈 때문에 싸워도 풀 때는 두 사람의 때다.
      if (ask.kind === 'quarrel') return love ? 'love' : 'general'
      if (ask.about && ask.about !== 'family') return ask.about
      return !love ? 'general' : wed ? 'wedding' : 'love'
    }
    // 물은 것에 답이 되는 이야기만 — 집이나 일, 가족을 물었으면 그 이야기와 두 사람 사이, 저마다의 돈과 공부면 그 이야기와
    // 타고난 모습, 결혼이면 결혼 자리와 오래 함께하는 점. 둘 사이 전체를 물었을 때만 다 있고, 저마다의 돈과 일도 있다.
    const pointsOf = (ask: TellAsk): Point[] => {
      if (ask.kind === 'quarrel')
        return ask.about === 'money' ? [...points.quarrel, points.purses] : points.quarrel
      if (ask.whole) return [...points.couple, ...points.whole]
      if (ask.about === 'money' || ask.about === 'study')
        return [...points.about[ask.about], points.natures]
      if (ask.about) return [...points.about[ask.about], ...points.together]
      return ask.kind === 'wedding' && love && wed
        ? [...points.wedding(!ask.noTimes), points.natures, points.lasting]
        : // 요즘 달라진 일을 물으면 함께 살 집과 돈은 답이 아니다 — 집을 물었을 때만 말한다.
          points.couple.filter(([topic]) => topic !== 'shared' || !ask.now || !!ask.place)
    }
    return writeLongList(
      [a, b],
      asksInOrder(opts, asks, { ...at, names }),
      (ask) => ({ points: pointsOf(ask), topic: topicOf(ask) }),
      lang
    )
  }
  return writeList([a, b], { now: asks.now, before: fresh ? null : asks.before }, plan, lang)
}

/**
 * 두 사람 상담의 재료(destiny/mustTell/menu.ts) — 둘 사이의 모든 부분을 한꺼번에. 질문은 읽지 않는다. 한 사람이라도 만
 * 18세 미만이면 ''.
 */
export async function buildCoupleMenu(
  input: CoupleInput,
  opts: CoupleOptions & { lang: SheetLang; ziwei?: boolean }
): Promise<Menu> {
  const { now, lang, ziwei } = opts
  const viewerTimeZone = zoneOf(input, opts)
  if ([input.a, input.b].some((p) => sheetYoung(p, { now, viewerTimeZone })))
    return { text: '', whole: true }
  const own = { ...personOptions(input, opts), long: true, ziwei }
  const [a, b] = await Promise.all([
    loadTellPerson(input.a, { ...own, name: NAME.A }),
    loadTellPerson(input.b, { ...own, name: NAME.B }),
  ])
  const love = readsAsCouple(input, opts)
  const wed = love && !NOT_TO_BE_WED.includes(input.relation ?? '')
  const points = couplePoints(a, b, { love, long: true, lang })
  const { about } = points
  const elsewhere = new Set(['quarrel', 'shared', 'cycle'])
  const home = points.couple.filter(([key]) => key === 'shared')
  const parts: MenuPart[] = [
    {
      part: 'between',
      points: points.couple.filter(([key]) => !elsewhere.has(key)),
      ...(love ? { topic: 'love' } : {}),
    },
    {
      part: 'arguing',
      points: points.quarrel.filter(([key]) => key === 'clash'),
      hard: love ? 'love' : 'general',
    },
    ...(wed
      ? [
          {
            part: 'marriage' as const,
            points: points.wedding(true).filter(([key]) => key !== 'cycle'),
            topic: 'wedding' as const,
          },
        ]
      : []),
    { part: 'home', points: [...home, ...about.moving.slice(-2, -1)], topic: 'moving' },
    { part: 'money', points: [points.purses], topic: 'money' },
    { part: 'work', points: about.work.slice(0, 1), topic: 'work' },
    { part: 'study', points: about.study },
    { part: 'family', points: about.family },
    {
      part: 'life',
      points: [
        ...points.couple.filter(([key]) => key === 'cycle'),
        laterCycles([a, b], { most: TEN_YEARS, after: false }, lang),
      ],
      topic: 'general',
    },
  ]
  return writeMenu([a, b], parts, lang)
}
