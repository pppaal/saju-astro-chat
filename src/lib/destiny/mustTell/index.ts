/**
 * 상담 메모(must-tell list) — 이 질문에서 빠지면 안 되는 이야기를 코드가 표에서 골라 질문 바로 앞에 적는다. 모델은 표를
 * 다 읽지만 무엇이 중요한지는 매번 다르게 고른다: 같은 입력이면 메모도 늘 같다.
 *
 *   kind.ts   무엇을 묻나(낱말)          points.ts  그 질문의 주제와 사실
 *   facts.ts  사실 한 줄과 그 차례       times.ts   앞으로 세 해의 계절을 세어 좋은 때 둘, 조심할 때 하나
 *   text.ts   한국어와 영어의 낱말       두 사람은 src/lib/compatibility/coupleMustTell.ts
 *   long.ts   긴 답의 메모(COUNSELOR_FORM=long): 자미두수, 때마다 그 안의 달과 쓸 수 있는 동안(longTimes.ts), 세 해 뒤의
 *             해와 10년들(longYears.ts), 열흘 안의 작은 일(smallStep.ts), 이름마다 일상의 뜻(plain.ts), 이어 물으면
 *             새 질문의 주제에서 아직 하지 않은 이야기. 긴 메모만 아는 낱말은 moreWords.ts, '언제까지'로 말한 때는
 *             limits.ts
 *
 * 저장하는 것은 없다. 앞 질문의 메모는 그 질문에서 다시 만들어, 이미 있던 주제와 사실을 뺀다. 순수: '지금'은
 * opts.now 로만 들어온다.
 */
import { askedSpan } from '@/lib/destiny/askedSpan'
import { addDaysYmd, ymdInTz } from '@/lib/destiny/fullDate'
import { pickDetailMonths } from '@/lib/destiny/lifeYearQuery'
import { Book, loadTellPerson, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { readAsks, type AskOptions, type TellAsk } from '@/lib/destiny/mustTell/kind'
import { bearsOn, NEXT_KINDS, writeLongList, type LongAsk } from '@/lib/destiny/mustTell/long'
import type { AskedTime } from '@/lib/destiny/mustTell/longTimes'
import { isViolent } from '@/lib/destiny/mustTell/notOurs'
import { pointsOf, TIMES_OF, type Point, type SoloKind } from '@/lib/destiny/mustTell/points'
import { listText, topicName } from '@/lib/destiny/mustTell/text'
import { timeLines, type TimesTopic } from '@/lib/destiny/mustTell/times'
import { monthRange } from '@/lib/destiny/sheetExtras'
import { sheetYoung, type SheetOptions, type SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 일이나 돈과 함께 '내가 뭘 잘하나'를 물었을 때 더하는 주제 — 사람 사이나 하루 습관은 묻지 않았다. */
const STRENGTH_TOPICS: ReadonlySet<string> = new Set(['inner', 'mind', 'pull', 'stars'])

export interface TellQuestion {
  question: string
  /** 앞서 묻고 답을 받은 말 — 오래된 것부터(answeredQuestions). */
  earlier: readonly string[]
  lang: SheetLang
  /** 앞의 답이 다른 쪽(사주만, 점성만)을 보고 쓰였으면 true — 이미 한 이야기로 치지 않는다. */
  fresh?: boolean
  /** 긴 답의 메모인가. */
  long?: boolean
  /** 자미두수 표가 실렸나 — 긴 메모만 읽는다. */
  ziwei?: boolean
}

const QUESTIONS_BACK = 12
/**
 * 이 앞에서 묻고 답을 받은 말 — 답이 오지 않은 질문의 메모는 아직 한 이야기가 아니다. 맞거나 쫓긴다는 말은 답이
 * 없었어도, 오래되었어도 남는다(kind.ts).
 */
export const answeredQuestions = (
  turns: ReadonlyArray<{ role: string; content?: string | null }>
): string[] =>
  turns
    .filter((t, i) => {
      const next = turns[i + 1]
      const answered = next?.role === 'assistant' && !!next.content?.trim()
      return t.role === 'user' && (answered || isViolent(t.content ?? ''))
    })
    .map((t) => t.content ?? '')
    .filter((text, i, all) => i >= all.length - QUESTIONS_BACK || isViolent(text))

/** 메모를 못 만들었을 때 기록에 남기는 말 — 오류의 글에는 생일이 들 수 있어 종류와 자리만. */
export const failedAt = (err: unknown): string =>
  err instanceof Error ? `${err.name} ${err.stack?.match(/\bat\s.+/)?.[0] ?? ''}`.trim() : 'unknown'

/** 질문 하나가 메모에 대는 것. */
export interface TellPlan {
  points: Point[]
  topic: TimesTopic | null
}

const sameYears = (a: TellAsk, b: TellAsk) => a.years.join() === b.years.join()

/** 주제와 때의 줄 — 앞 질문의 메모에 있던 주제와 사실, 같은 때는 빠진다. */
export function writeList(
  people: readonly TellPerson[],
  asks: { now: TellAsk; before: TellAsk | null },
  planOf: (ask: TellAsk) => TellPlan,
  lang: SheetLang
): string {
  const { now, before } = asks
  const old = new Book()
  const was = before && planOf(before)
  const told = new Set(was?.points.filter(([, write]) => write(old)).map(([topic]) => topic))
  const plan = planOf(now)
  const book = new Book(old.used)
  const lines = plan.points.flatMap(([topic, write]): Array<[string, string]> => {
    const text = told.has(topic) ? '' : write(book)
    return text ? [[topicName(topic, lang), text]] : []
  })
  const again = !!before && was?.topic === plan.topic && sameYears(now, before)
  const times = plan.topic
    ? timeLines(people, plan.topic, { when: now.when, told: again, years: now.years }, lang)
    : []
  return listText([...lines, ...times], lang)
}

const SEASON_NAME = /^(?:spring|summer|autumn|fall|winter|봄|여름|가을|겨울)$/i
/** 질문이 짚은 철과 구간 — 이어진 달들을 한 동안으로 묶는다('봄이나 가을에'는 둘). */
function spansAsked(
  text: string,
  { today, names }: { today: string; names?: ReadonlyArray<string | null | undefined> }
): AskedTime[] {
  // 이름이 여름인 사람이 있으면 철로 읽지 않는다.
  if (names?.some((n) => SEASON_NAME.test(n?.trim() ?? ''))) return []
  return askedSpan(text, today).reduce<AskedTime[]>((spans, m) => {
    const { from, through } = monthRange(m)
    const last = spans[spans.length - 1]
    return last && addDaysYmd(last.through, 1) === from
      ? [...spans.slice(0, -1), { from: last.from, through }]
      : [...spans, { from, through }]
  }, [])
}

/** 이 대화의 질문들을 물은 차례로 — 종류를 모르는 것은 빼고, 마지막이 이번 질문이다. 앞의 답이 다른 쪽을 봤으면 이번만. */
export function asksInOrder(
  { question, earlier, fresh }: Pick<TellQuestion, 'question' | 'earlier' | 'fresh'>,
  { now, all }: Pick<ReturnType<typeof readAsks>, 'now' | 'all'>,
  opts: Pick<AskOptions, 'birthYear' | 'ages' | 'today'> & {
    names?: ReadonlyArray<string | null | undefined>
  }
): LongAsk[] {
  const asked = (text: string, ask: TellAsk | null): LongAsk[] => {
    if (!ask) return []
    if (ask.noTimes && !ask.month) return [{ ask, months: [] }]
    // '여섯 달 안에', '내년 상반기' — 말한 끝이 있으면 그 동안이 물은 때다.
    if (ask.within) return [{ ask, months: [], spans: [ask.within] }]
    const spans = spansAsked(text, opts)
    const months = pickDetailMonths([text], opts).filter((m) => {
      const { from } = monthRange(m)
      return !spans.some((x) => x.from <= from && from <= x.through)
    })
    return [{ ask, months, spans }]
  }
  return [
    ...(fresh ? [] : earlier.flatMap((text, i) => asked(text, all[i]))),
    ...asked(question, now),
  ]
}

/** 한 사람 상담의 메모 — 종류를 모르는 질문이면 ''. */
export async function buildMustTell(
  person: SheetPerson,
  opts: Pick<SheetOptions, 'now' | 'viewerTimeZone' | 'sources'> & TellQuestion
): Promise<string> {
  const { now, viewerTimeZone, sources, question, earlier, lang, fresh, long, ziwei } = opts
  const today = ymdInTz(now, viewerTimeZone ?? person.timeZone)
  const birthYear = Number(person.birthDate.slice(0, 4))
  const asks = readAsks(question, earlier, { pair: false, birthYear, today, long })
  if (!asks.now) return ''
  const young = sheetYoung(person, { now, viewerTimeZone })
  const grown = (ask: TellAsk) => ask.kind === 'wedding' || ask.kind === 'love'
  if (young && grown(asks.now)) return ''
  const years = [asks.now, asks.before, ...(long ? asks.all : [])].flatMap((x) => x?.years ?? [])
  const p = await loadTellPerson(person, { now, viewerTimeZone, sources, years, long, ziwei })
  const plan = (ask: TellAsk, told?: ReadonlySet<string>): TellPlan =>
    young && grown(ask)
      ? { points: [], topic: null }
      : {
          // 두 주제를 물었으면 두 주제의 이야기 — 겹치는 주제는 long.ts 가 한 번만 적는다.
          points: [ask.kind as SoloKind, ...(ask.also ? [ask.also] : [])].flatMap((kind) =>
            pointsOf(kind, p, lang, { ...ask, told }).filter(
              ([topic]) => kind !== 'who' || ask.kind === 'who' || STRENGTH_TOPICS.has(topic)
            )
          ),
          topic: ask.noTimes ? null : TIMES_OF[ask.kind as SoloKind],
        }
  if (long) {
    // 맞거나 쫓긴다고 말한 사람에게는 묻지 않은 이야기를 더하지 않는다.
    const hurt = [question, ...earlier].some(isViolent)
    const next = (ask: TellAsk, told: ReadonlySet<string>) =>
      hurt
        ? []
        : NEXT_KINDS[ask.kind as SoloKind]
            .flatMap(
              (kind) =>
                plan({ ...ask, kind, also: undefined, years: [], noTimes: true }, told).points
            )
            .filter((point) => bearsOn(ask.kind, point))
    return writeLongList(
      [p],
      asksInOrder(opts, asks, { birthYear, today }),
      (ask, told) => ({ ...plan(ask, told), next: next(ask, told) }),
      lang
    )
  }
  return writeList([p], { now: asks.now, before: fresh ? null : asks.before }, plan, lang)
}
