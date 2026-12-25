/**
 * 긴 답의 메모(COUNSELOR_FORM=long) — 짧은 메모(index.ts 의 writeList)와 같은 주제와 사실에 자미두수가 붙고, 고른 때마다
 * 그 안의 달과 날이 다 있다(longTimes.ts). 이어 물으면 앞 질문들의 메모에 있던 주제, 사실, 때를 모두 빼고, 그 자리를 이웃한
 * 주제의 새 사실로 채운다: 앞에서 한 말을 되풀이하면 두 번째 긴 답이 첫 번째와 닮는다.
 *
 * 앞 질문들의 메모는 저장하지 않고, 물은 차례대로 다시 만들어 본다. 순수: '지금'은 부르는 쪽에서만 온다.
 */
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import { Book, type TellPerson } from '@/lib/destiny/mustTell/facts'
import type { TellAsk } from '@/lib/destiny/mustTell/kind'
import {
  detailsText,
  longMonth,
  longSpan,
  longTimes,
  nextMonths,
  type AskedTime,
  type LongTimes,
} from '@/lib/destiny/mustTell/longTimes'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import type { Point, SoloKind } from '@/lib/destiny/mustTell/points'
import { listText, LONG_HEAD, topicName } from '@/lib/destiny/mustTell/text'
import type { TimesTopic } from '@/lib/destiny/mustTell/times'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { monthRange } from '@/lib/destiny/sheetExtras'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 질문 하나가 긴 메모에 대는 것. */
export interface LongPlan {
  points: readonly Point[]
  /** 이어 물었는데 이 질문의 주제를 앞에서 다 말했을 때 꺼내는 이웃한 이야기. */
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

/** 이 종류의 주제를 다 말했을 때 이어서 볼 종류들 — 이직을 이어 물으면 버는 돈, 연애를 이어 물으면 어떤 사람인지. */
export const NEXT_KINDS: Readonly<Record<SoloKind, readonly SoloKind[]>> = {
  whole: ['who', 'work', 'money', 'love'],
  who: ['work', 'love', 'money'],
  wedding: ['love', 'who', 'family'],
  love: ['who', 'work', 'family'],
  money: ['work', 'who', 'health'],
  work: ['money', 'who', 'health'],
  study: ['who', 'work', 'health'],
  health: ['who', 'work', 'family'],
  moving: ['work', 'family', 'who'],
  year: ['whole', 'who'],
  family: ['who', 'love', 'health'],
}

/** 이어지는 답에 새 주제가 적어도 이만큼. */
const NEW_FOR_FOLLOW_UP = 3
/** 때를 짚어 물었으면 다른 때는 그 뒤 한 해 안에서만 고른다. */
const DAYS_AROUND = 365

/** 앞의 답들이 이미 말한 것. */
interface Said {
  asks: number
  topics: Set<string>
  facts: Set<string>
  times: Set<string>
  seasons: Set<string>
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
  const add = (points: readonly Point[], most: number) => {
    for (const [topic, make] of points) {
      if (lines.length >= most) return
      const text = said.topics.has(topic) ? '' : make(book)
      if (!text) continue
      said.topics.add(topic)
      lines.push([topicName(topic, lang), text])
    }
  }
  add(plan.points, Infinity)
  if (said.asks) add(plan.next, NEW_FOR_FOLLOW_UP)
  book.used.forEach((key) => said.facts.add(key))

  const { today } = people[0].view
  const another = said.seasons.size > 0
  // 때를 고르지 않는 질문이면 두루의 사실만 — 결혼한 사람에게 짝을 만날 때를 세지 않는다. 돈이면 날을 말하지 않는다.
  const counted = {
    topic: plan.topic ?? (ask.kind === 'money' ? 'money' : 'general'),
    judged: !!plan.topic,
  } as const
  const asked = [
    ...(ask.now ? [nextMonths(today)] : spans).map((span) => {
      const key = `${span.from} ${span.through}`
      const x = longSpan(people, span, counted, lang)
      // 같은 때를 다시 물으면 달과 날만 다시 놓는다 — 그 까닭은 앞의 답에 있다.
      const lines = said.times.has(key) ? [] : x.lines
      said.times.add(key)
      x.seasons.forEach((s) => said.seasons.add(s))
      return { ...x, lines }
    }),
    ...months.map((m) => longMonth(people, m, plan.topic, lang)),
  ]
  const firstAsked = ask.now
    ? today
    : [...spans.map((x) => x.from), ...months.map((m) => monthRange(m).from)].sort()[0]
  const near = firstAsked && firstAsked <= contactSpan(today).through
  // 같은 주제, 같은 해의 때를 이미 말했으면 때를 물을 때만, 아직 말하지 않은 때를 꺼낸다.
  const key = `${plan.topic} ${ask.years.join()}`
  const again = said.times.has(key) && !ask.when
  const times: LongTimes | null =
    plan.topic && !again
      ? longTimes(
          people,
          plan.topic,
          {
            years: near ? [] : ask.years,
            skip: said.seasons,
            another,
            ...(near ? { until: addDaysYmd(firstAsked, DAYS_AROUND) } : {}),
          },
          lang
        )
      : null
  said.times.add(key)
  times?.seasons.forEach((s) => said.seasons.add(s))
  said.asks += 1
  const all = [...asked.flatMap((x) => x.lines), ...lines, ...(times?.lines ?? [])]
  const details = [...asked.flatMap((x) => x.details), ...(times?.details ?? [])]
  return [detailsText(details, lang), listText(all, lang, LONG_HEAD)].filter(Boolean).join('\n\n')
}

/** 이번 질문의 긴 메모 — asks 는 물은 차례대로이고 마지막이 이번 질문이다. */
export function writeLongList(
  people: readonly TellPerson[],
  asks: readonly LongAsk[],
  planOf: (ask: TellAsk) => LongPlan,
  lang: SheetLang
): string {
  const said: Said = {
    asks: 0,
    topics: new Set(),
    facts: new Set(),
    times: new Set(),
    seasons: new Set(),
  }
  return asks.reduce((_, x) => write(people, x, planOf(x.ask), said, lang), '')
}
