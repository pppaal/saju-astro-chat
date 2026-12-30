/**
 * 상담 메모(mustTell)의 주제 — 질문의 종류마다 무엇을 이야기해야 하나. 주제마다 들어갈 수 있는 사실을 차례로 대면
 * Book.take 가 사주 둘, 점성 둘까지 고른다. 사실이 하나도 없는 주제는 빠진다. 순수.
 *
 * 만 18세 미만이면 짝에 관한 주제와 사실이 없다(사랑 대신 친구). 사랑과 결혼을 묻는 메모는 아예 없다(index.ts).
 */
import {
  Book,
  partnerGroup,
  STUDY_STARS,
  tellFacts,
  type TellPerson,
} from '@/lib/destiny/mustTell/facts'
import type { Named, TellKind } from '@/lib/destiny/mustTell/kind'
import { halves, type TopicKey } from '@/lib/destiny/mustTell/text'
import type { TimesTopic } from '@/lib/destiny/mustTell/times'
import { ziweiFacts } from '@/lib/destiny/mustTell/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 주제 하나 — 글은 앞 주제들이 사실을 고른 뒤에 만든다. 사실이 없으면 ''. */
export type Point = readonly [topic: TopicKey, write: (book: Book) => string]
export type SoloKind = Exclude<TellKind, 'couple' | 'quarrel'>

/** 종류마다 어떤 때를 세나 — 없으면 때를 말하지 않는다. */
export const TIMES_OF: Readonly<Record<SoloKind, TimesTopic | null>> = {
  whole: 'general',
  general: 'general',
  who: null,
  wedding: 'wedding',
  love: 'love',
  money: 'money',
  work: 'work',
  study: 'study',
  moving: 'moving',
  year: 'general',
  // 건강과 가족의 일에는 좋은 때를 고르지 않는다.
  health: null,
  family: null,
}

/** 자미두수는 한 주제에 많아야 넷 — 지금 10년과 다음 10년, 두 해. */
const ZIWEI_MOST = 4
const TALK_ENDS = 'Sun Moon Mercury Venus Mars Jupiter Saturn Ascendant MC'.split(' ')
const SELF = ['Sun', 'Moon', 'Ascendant']

export function pointsOf(
  kind: SoloKind,
  p: TellPerson,
  lang: SheetLang,
  ask: {
    years: readonly number[]
    when: boolean
    noTimes?: boolean
    /** 긴 메모: 가게를 여는 일인가 — 손님 이야기가 붙는다. */
    shop?: boolean
    /** 긴 메모: 앞의 답들이 말한 주제 — 이어 물었으면 이어서 꺼낼 사실(further)도 댄다. */
    told?: ReadonlySet<string>
    /** 긴 메모: 질문이 부른 사람과 말 — 그 이야기의 줄이 붙는다. */
    named?: readonly Named[]
  }
): Point[] {
  const f = tellFacts(p, lang)
  const adult = !p.view.who.young
  const partner = partnerGroup(p)
  // 명반은 긴 메모에만 있다 — 없으면 아무 사실도 더하지 않는다.
  const ziwei = ziweiFacts(p, lang)
  type Facts = Parameters<Book['take']>[0]
  /**
   * 이어 물었을 때 뒤이어 꺼내는 사실 — 이것이 없으면 '그럼 돈은 언제부터 편해질까요?'의 메모에 돈 이야기가
   * 하나도 없다: 첫 답이 돈의 사실을 다 썼다. 주제마다의 사실 뒤에 선다.
   */
  const further: Partial<Record<TopicKey, () => { saju?: Facts; sky?: Facts; seats?: string[] }>> =
    {
      money: () => ({
        saju: [f.group('companion'), f.helpful()],
        sky: [...f.contacts(['Venus', 'Jupiter']).slice(0, 2), f.planet('Jupiter')],
        seats: ['property'],
      }),
      earning: () => ({ saju: [f.structure()], sky: [f.angle('MC')], seats: ['career'] }),
      talent: () => ({
        saju: [f.group('resource'), ...f.dayMeetings().slice(0, 1)],
        sky: [...f.contacts(['MC', 'Sun']).slice(0, 2), f.planet('Saturn')],
        seats: ['travel'],
      }),
      duty: () => ({
        saju: [f.helpful(), f.group('companion')],
        sky: f.contacts(['Mercury', 'Saturn']).slice(0, 2),
        seats: ['friends'],
      }),
      love: () => ({
        saju: [...f.dayMeetings().slice(0, 2), f.helpful()],
        sky: [f.planet('Mars'), ...f.contacts(['Venus', 'Mars']).slice(0, 2)],
        seats: ['fortune'],
      }),
      marriageSeat: () => ({
        saju: f.dayMeetings().slice(0, 2),
        sky: f.contacts(['Venus']).slice(0, 2),
        seats: ['property'],
      }),
      learning: () => ({
        saju: [f.structure(), f.helpful()],
        sky: f.contacts(['Mercury']).slice(0, 2),
        seats: ['parents'],
      }),
      habits: () => ({
        saju: f.dayMeetings().slice(0, 2),
        sky: [f.planet('Moon'), ...f.contacts(['Moon']).slice(0, 1)],
        seats: ['health'],
      }),
      place: () => ({
        saju: [f.helpful()],
        sky: f.contacts(['Moon']).slice(0, 2),
        seats: ['travel'],
      }),
      home: () => ({
        saju: [f.group('resource')],
        sky: f.contacts(['Moon']).slice(0, 2),
        seats: ['parents', 'siblings'],
      }),
    }
  const point = (
    topic: TopicKey,
    saju: () => Facts,
    sky: (book: Book) => Facts = () => [],
    seats: readonly string[] = []
  ): Point => [
    topic,
    (book) => {
      const more = ask.told?.size ? further[topic]?.() : undefined
      const behind = (facts: Facts = []): Facts =>
        facts.map((x) => x && { ...x, order: x.order + 10 })
      return halves(
        book.take([...saju(), ...behind(more?.saju)]),
        book.take([...sky(book), ...behind(more?.sky)]),
        lang,
        book.take(
          [
            ...ziwei.of(topic, ask.years),
            ...[...seats, ...(more?.seats ?? [])].map((id) => ziwei.palace(id)),
          ],
          ZIWEI_MOST
        )
      )
    },
  ]

  const nature = point(
    'nature',
    () => [f.stem(), f.strength()],
    () => [f.planet('Sun'), f.angle('Ascendant')]
  )
  const habits = point(
    'habits',
    () => [f.helpful(), f.elements()],
    (book) => [f.house(6, book)]
  )
  const stars: Point = ['stars', (book) => halves(f.stars(book), [], lang)]
  /** 자미두수에만 있는 주제 — 명반이 없으면 빠진다. */
  const changes = point('changes', () => [])
  const cycle = point(
    'cycle',
    () => [f.cycleNow()],
    () => f.returnsSoon()
  )
  const cycles = point(
    'cycles',
    () => [f.cycleNow(), f.cycleNext()],
    () => [f.lordNow(), ...f.returnsSoon()]
  )
  const home = point(
    'home',
    () => [f.year()],
    (book) => [f.house(4, book)]
  )
  /** 짝과 이어지는 해 — 때를 말하지 않는 질문(지난 결혼, 이별)에는 없다. */
  const partnerYears: Point[] = ask.noTimes
    ? []
    : [
        [
          'partnerYears',
          (book) => halves(book.take(f.partnerYears(), 5), book.take([f.jupiterInSeven()]), lang),
        ],
      ]
  /** 긴 메모에만 있는 이야기 — 물은 것에 답이 되는 것만. 집이나 쉬는 시간을 더하면 묻지 않은 이야기가 답을 채운다. */
  const long = (...points: Point[]): Point[] => (p.long ? points : [])
  const keeping = point(
    'keeping',
    () => [f.helpful(), f.group('companion')],
    () => [...f.contacts(['Venus', 'Saturn']).slice(0, 1), f.planet('Saturn')]
  )
  const customers = point(
    'customers',
    () => [f.group('output'), f.group('wealth')],
    (book) => [f.house(7, book, adult ? ['Venus'] : []), f.planet('Venus')]
  )
  const mind = point(
    'mind',
    () => [f.group('output')],
    () => [f.planet('Mercury'), ...f.contacts(['Mercury']).slice(0, 1)]
  )
  const people = point(
    'people',
    // 관성은 여자의 짝을 뜻하는 글자다.
    () => [f.group('companion'), adult ? f.group('officer') : null],
    (book) =>
      adult
        ? [f.house(7, book, ['Venus']), f.house(11, book, ['Venus']), f.planet('Venus')]
        : [f.house(11, book)]
  )
  const calls = (name: Named, ...points: Point[]): Point[] =>
    ask.named?.includes(name) ? points : []
  const suits = point(
    'suits',
    () => [f.helpful(), ...f.dayMeetings().slice(0, 1)],
    () => [f.lordOfSeven(), ...f.contacts(['Venus']).slice(0, 1)]
  )
  /** 두 하우스는 고른 차례가 아니라 번호 차례로. */
  const houses = (book: Book, a: number, b: number) => {
    const rows = [f.house(a, book), f.house(b, book)]
    return rows.map((x) => x && { ...x, order: 0 })
  }

  switch (kind) {
    // 읽지 못한 질문의 목록도 인생 전체와 같은 이야기다 — 먼 10년들과 먼 해만 없다(long.ts).
    case 'whole':
    case 'general': {
      const inner = point(
        'inner',
        () => [f.day(), ...f.dayMeetings().slice(0, 1)],
        () => [f.planet('Moon'), ...f.contacts(['Moon']).slice(0, 1)]
      )
      // 친구와의 일이면 사랑이나 돈, 집은 묻지 않은 이야기다.
      if (ask.named?.includes('people')) return [nature, inner, mind, people, cycle]
      return [
        nature,
        inner,
        point(
          'talent',
          () => [f.structure(), f.month()],
          () => [f.angle('MC'), f.inHouse(10), f.planet('Mercury')]
        ),
        point(
          'money',
          () => [f.group('wealth')],
          (book) => houses(book, 2, 8)
        ),
        adult
          ? point(
              'love',
              () => [f.seat(), partner && f.group(partner)],
              (book) => [f.house(7, book, ['Venus']), f.planet('Venus'), f.second('Mars')]
            )
          : point(
              'friends',
              () => [f.group('companion')],
              (book) => [f.house(11, book, ['Venus']), f.planet('Venus')]
            ),
        home,
        habits,
        stars,
        changes,
        cycles,
      ]
    }
    case 'who': {
      const pull = [
        ...f.contacts(['Sun'], { hard: true, ends: ['Sun', 'Moon'] }),
        ...f.contacts(SELF, { hard: true, ends: TALK_ENDS }),
      ]
        .filter((x, i, all) => all.findIndex((y) => y.key === x.key) === i)
        .slice(0, 2)
      const pulled = new Set(pull.map((x) => x.key))
      return [
        nature,
        point(
          'inner',
          () => [f.day(), f.seat()],
          () => [
            f.planet('Moon'),
            ...f
              .contacts(['Moon'])
              .filter((x) => !pulled.has(x.key))
              .slice(0, 1),
          ]
        ),
        mind,
        point(
          'atWork',
          () => [f.structure(), f.month()],
          () => [f.angle('MC'), f.inHouse(10)]
        ),
        people,
        point(
          'pull',
          () => f.dayMeetings(),
          () => pull
        ),
        habits,
        stars,
        changes,
      ]
    }
    case 'wedding':
      return [
        point(
          'marriageSeat',
          () => [f.seat(), partner && f.group(partner)],
          (book) => [f.house(7, book, ['Venus']), f.planet('Venus'), f.lordOfSeven()]
        ),
        ...long(suits),
        ...calls('talk', mind),
        ...calls('parents', home),
        ...partnerYears,
        cycle,
      ]
    case 'love':
      return [
        nature,
        point(
          'love',
          () => [f.seat(), partner && f.group(partner)],
          (book) => [f.house(7, book, ['Venus']), f.planet('Venus')]
        ),
        point(
          'inLove',
          () => f.dayMeetings().slice(0, 1),
          (book) => [f.house(5, book, ['Mars']), f.planet('Mars')]
        ),
        point(
          'inner',
          () => [f.day()],
          () => [f.planet('Moon'), ...f.contacts(['Moon']).slice(0, 1)]
        ),
        ...long(suits),
        ...calls('talk', mind),
        ...calls('parents', home),
        ...(ask.when ? partnerYears : []),
        cycle,
      ]
    case 'money':
      return [
        nature,
        point(
          'money',
          () => [f.group('wealth')],
          (book) => houses(book, 2, 8)
        ),
        point(
          'earning',
          () => [f.group('output'), f.month()],
          (book) => [f.house(10, book, ['Venus']), f.planet('Venus')]
        ),
        ...long(keeping, ...(ask.shop ? [customers] : [])),
        cycles,
      ]
    case 'work':
      return [
        nature,
        point(
          'talent',
          () => [f.structure(), f.month()],
          () => [f.angle('MC'), f.inHouse(10)]
        ),
        point(
          'duty',
          () => [f.group('officer'), f.group('output')],
          (book) => [f.planet('Mercury'), f.house(6, book, ['Mercury'])]
        ),
        ...calls('people', people),
        ...long(...(ask.shop ? [customers] : [])),
        cycles,
      ]
    case 'study':
      return [
        nature,
        point(
          'learning',
          () => [f.group('resource'), f.group('output')],
          (book) => [f.planet('Mercury'), f.house(3, book, ['Mercury'])]
        ),
        [
          'studyHelp',
          (book) => halves(f.stars(book, STUDY_STARS), book.take([f.house(9, book)]), lang),
        ],
        cycles,
      ]
    case 'health':
      return [
        nature,
        habits,
        point(
          'resting',
          () => [],
          (book) => [f.planet('Moon'), f.house(12, book, ['Moon'])]
        ),
        cycle,
      ]
    case 'moving':
      return [
        nature,
        point(
          'place',
          () => [f.month(), f.year()],
          (book) => [f.house(4, book, ['Moon']), f.planet('Moon')]
        ),
        point(
          'far',
          () => [],
          (book) => [f.house(9, book)]
        ),
        cycles,
      ]
    case 'family':
      return [
        nature,
        point(
          'home',
          () => [f.month(), f.year()],
          (book) => [f.house(4, book, ['Moon']), f.planet('Moon')],
          ask.named?.includes('siblings') ? ['siblings'] : []
        ),
        ...calls('talk', mind),
        point(
          'giving',
          () => [f.group('resource'), f.group('companion')],
          // 5하우스는 연애와 자녀의 자리다 — 아이를 가질지 묻는 사람에게는 꺼내지 않는다.
          (book) => (adult && !ask.noTimes ? [f.house(5, book)] : [])
        ),
        cycle,
      ]
    case 'year': {
      // 그해 생일부터 한 해의 하우스 — 그해에 되는 나이의 것.
      const born = Number(p.view.person.birthDate.slice(0, 4))
      return [
        nature,
        ...ask.years.map((y) =>
          point(
            `${y}`,
            () => [f.yearRow(y), f.cycleIn(y)],
            () => [f.lord(y - born), ...f.returnsIn(y)]
          )
        ),
      ]
    }
  }
}
