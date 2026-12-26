/**
 * 긴 답의 메모(COUNSELOR_FORM=long) — 짧은 메모(index.ts 의 writeList)와 같은 주제와 사실에 자미두수가 붙고, 고른 때마다
 * 그 안의 달과 날이 다 있다(longTimes.ts). 이어 물어도 이번 질문의 주제가 늘 먼저다. 앞 질문들의 메모에 있던 사실과 때만
 * 빠지고, 이미 한 번 말한 주제면 그 자리에 다음 사실들이 온다(points.ts further). 그래도 짧으면 이웃한 주제의 새 사실로
 * 채운다. 언제부터 나아지는지를 물으면 세 해 뒤의 해와 10년도 있다(longYears.ts).
 *
 * 앞 질문들의 메모는 저장하지 않고, 물은 차례대로 다시 만들어 본다. 순수: '지금'은 부르는 쪽에서만 온다.
 */
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import { Book, type TellPerson } from '@/lib/destiny/mustTell/facts'
import type { TellAsk } from '@/lib/destiny/mustTell/kind'
import { countLiveDays } from '@/lib/destiny/mustTell/liveDays'
import {
  detailsText,
  firstYear,
  longMonth,
  longSpan,
  longTimes,
  nextMonths,
  type AskedTime,
  type LongTimes,
  type StartTime,
} from '@/lib/destiny/mustTell/longTimes'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { laterCycles, laterYears, yearsBeyond } from '@/lib/destiny/mustTell/longYears'
import type { Point, SoloKind } from '@/lib/destiny/mustTell/points'
import { smallStep } from '@/lib/destiny/mustTell/smallStep'
import { listText, LONG_HEAD, topicName } from '@/lib/destiny/mustTell/text'
import type { TimesTopic } from '@/lib/destiny/mustTell/times'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { monthRange } from '@/lib/destiny/sheetExtras'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 질문 하나가 긴 메모에 대는 것. */
export interface LongPlan {
  points: readonly Point[]
  /** 이어 물었는데 이 질문의 주제에 남은 사실이 적을 때 꺼내는 이웃한 이야기. */
  next: readonly Point[]
  topic: TimesTopic | null
}
export interface LongAsk {
  ask: TellAsk
  /** 질문이 짚은 달. */
  months: readonly NamedMonth[]
  /** 질문이 짚은 철이나 구간('내년 여름', '3월부터 6월까지'). */
  spans?: readonly AskedTime[]
}

/** 이어서 볼 종류들 — 이직을 이어 물으면 버는 돈, 연애를 이어 물으면 어떤 사람인지. */
export const NEXT_KINDS: Readonly<Record<SoloKind, readonly SoloKind[]>> = {
  whole: ['who', 'work', 'money', 'love'],
  general: ['who', 'work', 'money', 'love'],
  who: ['work', 'love', 'money'],
  wedding: ['love', 'who', 'family'],
  love: ['who', 'work', 'family'],
  money: ['work', 'who'],
  work: ['money', 'who'],
  study: ['work', 'who'],
  health: ['who', 'work', 'family'],
  moving: ['work', 'family'],
  year: ['whole', 'who'],
  family: ['who', 'love', 'health'],
}

/** 돈과 일을 이어 묻는데 성격과 사람 사이의 이야기를 꺼내지 않는다 — 그 질문의 답이 아니다. */
const PRACTICAL: ReadonlySet<string> = new Set(['money', 'work', 'study', 'moving'])
const CHARACTER: ReadonlySet<string> = new Set([
  'nature',
  'inner',
  'people',
  'pull',
  'habits',
  'stars',
])
export const bearsOn = (kind: string, [topic]: Point): boolean =>
  !PRACTICAL.has(kind) || !CHARACTER.has(topic)

/** 이어지는 답의 줄이 적어도 이만큼. */
const LINES_FOR_FOLLOW_UP = 4
/** 새 사실이 하나도 남지 않아도 이만큼은 있다. */
const LEAST_LINES = 3
/** 때를 짚어 물었으면 다른 때는 그 뒤 한 해 안에서만 고른다. */
const DAYS_AROUND = 365
/** 언제인지 묻지 않았으면 앞으로 한 해 반 안에서 하나만, 한 줄로 — 남는 자리는 생활의 다른 이야기에 쓴다. */
const DAYS_UNASKED = 548
/** 언제인지 말하지 않아도 앞일을 묻는 종류들. */
const ABOUT_AHEAD: ReadonlySet<string> = new Set(['whole', 'year', 'wedding'])
const PERIODS: ReadonlySet<string> = new Set(['cycle', 'cycles'])
/** 한 사람이든 두 사람이든 인생 전체를 물었나. */
const wholeLife = (ask: TellAsk) => ask.kind === 'whole' || !!ask.whole
/** 먼 10년은 언제 나아지는지 물으면 둘까지, 인생 전체면 다. */
const LATER_CYCLES = { easier: 2, whole: 9 }

/** 앞의 답들이 이미 말한 것. */
interface Said {
  asks: number
  topics: Set<string>
  facts: Set<string>
  times: Set<string>
  seasons: Set<string>
  /** 앞의 답들이 고른 때를 준비하는 계절. */
  prepared: Set<string>
}

function write(
  people: readonly TellPerson[],
  { ask, months, spans = [] }: LongAsk,
  plan: LongPlan,
  said: Said,
  lang: SheetLang
): string {
  // 하우스의 괄호에 적은 행성은 이 메모 안에서만 겹치지 않게 한다 — 사실은 앞의 답들까지.
  const book = new Book(said.facts)
  const lines: Array<[string, string]> = []
  const here = new Set<string>()
  const add = (
    points: readonly Point[],
    skip: ReadonlySet<string>,
    most = Infinity,
    from: Book = book
  ) => {
    for (const [topic, make] of points) {
      if (lines.length >= most) return
      const text = here.has(topic) || skip.has(topic) ? '' : make(from)
      if (!text) continue
      here.add(topic)
      lines.push([topicName(topic, lang), text])
    }
  }
  const { today } = people[0].view
  const told = new Set(said.topics)
  // 이번 질문의 주제는 앞에서 말했어도 먼저 온다 — 빠지는 것은 앞에서 말한 사실뿐이다. 10년 줄만은 다시 오지 않는다.
  add(plan.points, new Set([...told].filter((topic) => PERIODS.has(topic))))
  /** 세 해 뒤까지 — 같은 주제로 이미 다 놓았으면 다시 놓지 않는다. */
  const far = ask.later && plan.topic && !said.times.has(`later ${plan.topic}`) ? plan.topic : null
  if (far) said.times.add(`later ${far}`)
  if (far) {
    const most = wholeLife(ask) ? LATER_CYCLES.whole : LATER_CYCLES.easier
    add([laterCycles(people, { most, after: here.has('cycles') }, lang)], new Set())
  }
  if (said.asks) {
    add(plan.next, told, LINES_FOR_FOLLOW_UP)
    // 여러 번 이어 물으면 말하지 않은 주제가 바닥난다 — 말한 주제라도 아직 하지 않은 사실이 있으면 그것을 꺼낸다.
    add(plan.next, new Set(), LINES_FOR_FOLLOW_UP)
    // 그것도 없으면 이번 질문의 주제를 다시 적는다 — 목록이 비면 그 답은 표에서 아무것이나 고른다.
    if (lines.length < LEAST_LINES) add(plan.points, new Set(), LEAST_LINES, new Book())
  }
  here.forEach((topic) => said.topics.add(topic))
  book.used.forEach((key) => said.facts.add(key))

  /** 물은 해가 때를 고르는 세 해보다 뒤면 그해가 먼저다 — 사실은 10년 줄과 겹쳐도 된다. */
  const beyond = plan.topic
    ? yearsBeyond(people, ask.years, lang).filter(([year]) => !here.has(year) && !told.has(year))
    : []
  const named = beyond.flatMap(([year, make]): Array<[string, string]> => {
    const text = make(new Book())
    said.topics.add(year)
    return text ? [[topicName(year, lang), text]] : []
  })

  /** 앞의 답들이 이미 때를 말했나 — 이번에 물은 때의 계절을 더하기 전에. */
  const another = said.seasons.size > 0
  // 때를 고르지 않는 질문이면 두루의 사실만 — 결혼한 사람에게 짝을 만날 때를 세지 않는다. 돈이면 날을 말하지 않는다.
  const { place } = ask
  const home = place && plan.topic === 'wedding' && ask.kind === 'wedding'
  const matter = plan.topic && { topic: plan.topic, place, home }
  const counted = {
    topic: plan.topic ?? ([ask.kind, ask.about].includes('money') ? 'money' : 'general'),
    place,
    home,
    judged: !!plan.topic,
    light: ask.small,
  } as const
  const spanned = (ask.now ? [nextMonths(today)] : spans).map((span) => {
    const key = `${span.from} ${span.through}`
    const x = longSpan(people, span, counted, lang)
    // 같은 때를 다시 물으면 달과 날만 다시 놓는다 — 그 까닭은 앞의 답에 있다.
    const lines = said.times.has(key) ? [] : x.lines
    said.times.add(key)
    x.seasons.forEach((s) => said.seasons.add(s))
    return { ...x, lines }
  })
  const asked = [...spanned, ...months.map((m) => longMonth(people, m, matter, lang))]
  const firstAsked = ask.now
    ? today
    : [...spans.map((x) => x.from), ...months.map((m) => monthRange(m).from)].sort()[0]
  const near = firstAsked && firstAsked <= contactSpan(today).through
  /** '여섯 달 안에', '올해 안에' — 그 뒤의 때는 답이 아니다. */
  const last = ask.within?.only ? ask.within.through : undefined
  const unasked =
    !firstAsked && !ask.when && !ask.later && !ask.years.length && !ABOUT_AHEAD.has(ask.kind)
  const until = near
    ? addDaysYmd(firstAsked, DAYS_AROUND)
    : unasked
      ? addDaysYmd(today, DAYS_UNASKED)
      : undefined
  // 같은 주제, 같은 해의 때를 이미 말했으면 때를 물을 때만, 아직 말하지 않은 때를 꺼낸다.
  const key = `${plan.topic} ${ask.years.join()}`
  const again = said.times.has(key) && !ask.when
  /** 물은 때 가운데 나은 것 — 고른 때가 이보다도 나은지 적는다. */
  const best = asked
    .flatMap((x) => x.start ?? [])
    .reduce<StartTime | undefined>((a, b) => (a && a.result >= b.result ? a : b), undefined)
  // 지금 벌어진 일이면 다음 두세 달이 답이다 — 먼 때를 더 꺼내지 않는다.
  const pick = (skip: ReadonlySet<string>, most: number): LongTimes | null =>
    matter && !again && !ask.now
      ? longTimes(
          people,
          matter,
          {
            years: near ? [] : ask.years,
            skip,
            prepared: new Set(said.prepared),
            another: another && skip.size > 0,
            until,
            last,
            hard: ask.hard,
            most,
            light: unasked,
            ...(asked.length ? { asked: { result: best?.result } } : {}),
          },
          lang
        )
      : null
  const fresh = pick(said.seasons, unasked ? 1 : 2)
  // 좋은 때를 이미 다 말했는데 또 때를 물으면 가장 좋은 때를 다시 적는다 — 없으면 답이 표에서 아무 달이나 고른다.
  const times = fresh && ask.when && !fresh.start ? pick(new Set(), 1) : fresh
  said.times.add(key)
  times?.seasons.forEach((s) => said.seasons.add(s))
  for (const x of [...asked, ...(times ? [times] : [])])
    x.before?.forEach((s) => said.prepared.add(s))
  // 시작하고 나서 한 해 — 권하는 때부터: 물은 때, 고른 때가 그보다 나으면 고른 때. 하지 말라고 한 때의 첫해를 적으면 답이
  // 그 해의 조심할 점만 말하고, 권한 때의 첫해는 아무도 말하지 않는다. 이 대화에서 한 번만.
  // 두 사람의 인생 전체를 물었으면 시작하는 일이 없다.
  const chosenStart = times?.start
  const better = best && chosenStart && chosenStart.result > best.result
  const start = better
    ? chosenStart
    : { from: best?.from ?? (near ? firstAsked : chosenStart?.from) ?? '' }
  const starts = !!start.from && !ask.now && !unasked && !ask.whole
  const steps =
    starts && matter && !said.times.has('first year')
      ? [{ lines: firstYear(people, start, matter, lang) }]
      : []
  if (steps[0]?.lines.length) said.times.add('first year')
  const small = ask.small ? [{ lines: smallStep(people, lang) }] : []
  said.asks += 1
  // 이 대화에서 고른 때가 든 해는 '나은 해', '힘든 해'로 다시 부르지 않는다.
  const chosen = new Set([...said.seasons].map((s) => Number(s.split('-')[0])))
  const years = far ? [laterYears(people, { topic: far, place }, chosen, lang)] : []
  const all = [
    small,
    asked,
    [{ lines: named }, { lines }],
    times ? [times] : [],
    steps,
    years,
  ].flatMap((xs) => xs.flatMap((x) => x.lines))
  const details = [asked, times ? [times] : [], years].flatMap((xs) => xs.flatMap((x) => x.details))
  return [detailsText(details, lang), listText(all, lang, LONG_HEAD)].filter(Boolean).join('\n\n')
}

/** 이번 질문의 긴 메모 — asks 는 물은 차례대로이고 마지막이 이번 질문이다. */
function writeLast(
  people: readonly TellPerson[],
  asks: readonly LongAsk[],
  /** told = 앞의 답들이 말한 주제. */
  planOf: (ask: TellAsk, told: ReadonlySet<string>) => LongPlan,
  lang: SheetLang
): string {
  const said: Said = {
    asks: 0,
    topics: new Set(),
    facts: new Set(),
    times: new Set(),
    seasons: new Set(),
    prepared: new Set(),
  }
  // 앞 질문들의 메모는 다시 만들어 볼 뿐 싣지 않는다 — 달력에 묻지 않는다.
  const before = people.map((p) => ({ ...p, live: null }))
  return asks.reduce(
    (_, x, i) =>
      write(
        i === asks.length - 1 ? people : before,
        x,
        planOf(x.ask, new Set(said.topics)),
        said,
        lang
      ),
    ''
  )
}

/** 고를 날은 달력에 물어보아야 안다 — 한 번 적어 보아 어느 달인지 알고, 그 달만 센 뒤 다시 적는다. */
export async function writeLongList(...of: Parameters<typeof writeLast>): Promise<string> {
  const first = writeLast(...of)
  return (await countLiveDays(of[0])) ? writeLast(...of) : first
}
