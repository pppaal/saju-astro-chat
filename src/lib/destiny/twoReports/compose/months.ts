/** The twelve orders and the days circled on the year grid. Both come from the same steps. */
import type { Bi, CircledDay, MonthRow, YearMark, YearVersion } from '../types'
import type { ReportFacts } from '../facts'
import type { PathStep } from '../facts/path'
import { addDays, inLongBreak, spanDays } from '../facts/dates'
import { GROUP_OF, type RoleId } from '../facts/months'
import {
  ASK_ROWS,
  DO_ROWS,
  GO_OPEN,
  GO_SCENE,
  LESS_PLAIN,
  LESS_SINGLE,
  LESS_WITH,
  REST_ROWS,
  SLOW_ROWS,
  SLOW_TOGETHER,
  WAIT_ROWS,
  type GoRow,
  type OrderRow,
} from '../text/monthRows'
import { ASK_ROWS_MORE, ASK_ROWS_THIRD, DO_ROWS_MORE } from '../text/monthRowsMore'
import { LATER_ASK, LATER_DO, LATER_WAIT } from '../text/later'
import { BEFORE } from '../text/parts'
import { YOUNG_ASK, YOUNG_DO, YOUNG_SLOW, YOUNG_WAIT } from '../text/young'
import { YOUNG_ASK_BREAK, YOUNG_ASK_MORE, YOUNG_DO_MORE } from '../text/youngMore'
import { b, capBi, dateWords, fill, join, monthShort } from '../words'
import { placeText, type Frame } from './frame'
import { pickOf } from './pick'
import {
  askWhy,
  beforeWhy,
  doWhy,
  isLater,
  lessWhy,
  restWhy,
  slowWhy,
  waitWhy,
  windowWhy,
  workWords,
} from './reasons'

/** More dated rows than this, and nobody keeps any of them. */
export const MAX_DATED = 7
/** A longer stretch is named by its month alone. */
const RANGE_DAYS = 14

type Tag = NonNullable<MonthRow['tag']>
const TAG: Readonly<Record<'go' | 'together' | 'ask' | 'wait' | 'back' | 'slow' | 'rest', Tag>> = {
  go: { text: b('Meet', '만나기'), tone: 'meet' },
  together: { text: b('Together', '둘이서'), tone: 'meet' },
  ask: { text: b('Ask', '말하기'), tone: 'ask' },
  wait: { text: b('Wait', '기다리기'), tone: 'wait' },
  back: { text: b('Again', '다시'), tone: 'slow' },
  slow: { text: b('Slow', '천천히'), tone: 'slow' },
  rest: { text: b('Free', '쉬는 달'), tone: 'slow' },
}

/** Names on the year grid: short, so the orders are not printed twice. */
const MARK: Readonly<
  Record<
    'go' | 'together' | 'ask' | 'wait' | 'waitYoung' | 'waitAway' | 'less',
    { title: Bi; tone: CircledDay['tone'] }
  >
> = {
  go: { title: b('Meet someone new', '새로운 사람 만나기'), tone: 'meet' },
  together: { title: b('Just the two of you', '둘만의 날'), tone: 'meet' },
  ask: { title: b('Good days to ask', '부탁하기 좋은 때'), tone: 'ask' },
  wait: { title: b('No big requests at work', '회사에 큰 부탁은 미루기'), tone: 'wait' },
  waitYoung: { title: b('No big requests at school', '학교에 큰 부탁은 미루기'), tone: 'wait' },
  waitAway: { title: b('No big requests', '큰 부탁은 미루기'), tone: 'wait' },
  less: { title: b('The one plan of the month', '이번 달 약속 하루'), tone: 'slow' },
}

/** Which steps print a date. A year with more than seven of them loses "less" first, then "ask", then "back". */
function datedSteps(path: readonly PathStep[]): Set<PathStep> {
  const wants = (s: PathStep) =>
    s.rule === 'go' ||
    s.rule === 'wait' ||
    s.rule === 'back' ||
    (s.rule === 'ask' && spanDays(s) <= RANGE_DAYS) ||
    (s.rule === 'less' && s.day !== null)
  const dated = path.filter(wants)
  for (const rule of ['less', 'ask', 'back'] as const)
    for (const s of dated.filter((x) => x.rule === rule).reverse())
      if (dated.length > MAX_DATED) dated.splice(dated.indexOf(s), 1)
  return new Set(dated)
}

const waitMark = (f: ReportFacts, away: boolean): 'wait' | 'waitYoung' | 'waitAway' =>
  away || isLater(f) ? 'waitAway' : f.context.minor ? 'waitYoung' : 'wait'

/** Takes the rows of a table in turn, starting where the birth day says. No row twice in a year. */
function dealer(start: number) {
  const taken = new Set<unknown>()
  return <T>(table: readonly T[], ok: (row: T) => boolean = () => true): T => {
    const inTurn = table.map((_, i) => table[(start + i) % table.length])
    const row = inTurn.find((r) => !taken.has(r) && ok(r)) ?? inTurn.find((r) => ok(r))
    const out = row ?? inTurn[0]
    taken.add(out)
    return out
  }
}

/** Rows about lessons and teachers stay out of the long break. */
const fits = (r: OrderRow, away: boolean): boolean => !(away && r.inClass)

function askRow(f: ReportFacts, role: RoleId, turn: number, away: boolean): OrderRow {
  if (isLater(f)) return LATER_ASK[role]
  if (!f.context.minor) return [ASK_ROWS, ASK_ROWS_MORE, ASK_ROWS_THIRD][turn % 3][role]
  const [first, second] = turn % 2 ? [YOUNG_ASK_MORE, YOUNG_ASK] : [YOUNG_ASK, YOUNG_ASK_MORE]
  return (
    [first[role], second[role], YOUNG_ASK_BREAK[role]].find((r) => r && fits(r, away)) ??
    first[role]
  )
}

/** The ordinary row of a month; for a reader who may have stopped working one without a job in it. */
function doRow(f: ReportFacts, month: number, role: RoleId, topic: RoleId): OrderRow {
  const group = GROUP_OF[topic]
  const [one, two] = pickOf(f, `do${month}`, 2)
    ? [DO_ROWS_MORE[role][group], DO_ROWS[role][group]]
    : [DO_ROWS[role][group], DO_ROWS_MORE[role][group]]
  if (!isLater(f) || !one.job) return one
  return two.job ? (LATER_DO[role]?.[group] ?? one) : two
}

const withRange = (order: Bi, s: { from: string; to: string }): Bi =>
  fill(b(`${order.en.replace(/\.$/, '')}, {range}.`, `{range}, ${order.ko}.`), {
    range: dateWords.range(s),
  })

type ReturnId = keyof (typeof BEFORE)['single']
export const returnId = (who: number | string): ReturnId => String(who) as ReturnId

export interface MonthPart {
  months: YearVersion['months']
  calendar: YearVersion['calendar']
}

/** The stretches the parts speak of, and the dates on which something new starts. */
function marksOf(x: Frame): YearMark[] {
  const { f, v, version } = x
  const { minor } = f.context
  const top = version === 'young' || v.bestWindow === null ? null : v.windows[v.bestWindow]
  // The page opens with the first good day. Other weeks called the best would only make a reader wonder.
  const best = top && top.day === x.main?.day ? top : null
  const { chapter } = f.year
  const { careerFrom } = f.work.shape
  const day = (date: string) => ({ from: date, to: date, tone: 'turn' as const })
  return [
    ...(best
      ? [
          {
            from: best.from,
            to: best.to,
            tone: 'best' as const,
            title:
              spanDays(best) <= 7
                ? b('Your best week', '제일 좋은 주')
                : b('Your best weeks', '제일 좋은 때'),
          },
        ]
      : []),
    ...(f.heavy?.weeks ?? []).map(({ from, to }) => ({
      from,
      to,
      tone: 'hard' as const,
      title: b('Heavy week: plan little', '힘든 주: 일정을 줄이기'),
    })),
    // Every stretch the part about work calls "better not". One that has a month of its own is circled there.
    ...f.work.hold
      .filter((h) => !v.path.some((s) => s.rule === 'wait' && s.hold === h) && spanDays(h) >= 7)
      .map(({ from, to }) => ({
        from,
        to,
        tone: 'wait' as const,
        title: MARK[waitMark(f, false)].title,
      })),
    ...(version === 'with' ? f.touchy : []).map(({ from, to }) => ({
      from,
      to,
      tone: 'touchy' as const,
      title: b('Touchy time for the two of you', '둘이 부딪히기 쉬운 때'),
    })),
    ...(chapter
      ? [{ ...day(chapter.date), title: b('A new ten-year chapter starts', '새로운 10년의 시작') }]
      : []),
    ...(careerFrom && !minor
      ? [
          {
            ...day(careerFrom),
            title: fill(b('Your year for {year} starts', '{year}의 해 시작'), workWords(f)),
          },
        ]
      : []),
  ]
}

export function buildMonths(x: Frame): MonthPart {
  const { f, v, version } = x
  const young = version === 'young'
  const dated = datedSteps(v.path)
  const deal = dealer(pickOf(f, 'rows', 12))
  const telling = { turn: pickOf(f, 'letters', 4), told: new Set<string>() }
  const heavySeen: string[] = []
  const venusSeen = new Set<string>()
  /** Two rows of one table first, then the two of the other one. */
  const youngDo = (role: RoleId, ok: (r: OrderRow) => boolean): OrderRow => {
    const tables = pickOf(f, `do${role}`, 2)
      ? [YOUNG_DO_MORE[role], YOUNG_DO[role]]
      : [YOUNG_DO[role], YOUNG_DO_MORE[role]]
    const [table] = tables.filter((t) => t.some((r) => ok(r)))
    return deal(table ?? tables[0], ok)
  }
  const circled: CircledDay[] = []
  const circle = (
    s: PathStep,
    mark: (typeof MARK)[keyof typeof MARK],
    days: Pick<CircledDay, 'date' | 'to'>,
    order: Bi,
    say: Bi | null
  ) =>
    circled.push({
      ...days,
      month: s.month,
      tone: mark.tone,
      title: mark.title,
      note: join(order, say),
    })

  const rowOf = (s: PathStep): MonthRow => {
    const away = young && inLongBreak(s)
    const inSeason = (r: OrderRow) => fits(r, away)
    const base = {
      month: s.month,
      name: monthShort(s.month),
      rule: s.rule,
      span: { from: s.from, to: s.to },
      date: null,
    }
    const text = (r: OrderRow, values: Record<string, Bi> = {}) => ({
      order: fill(r.order, values),
      say: r.say ? fill(r.say, values) : null,
      detail: fill(r.detail, values),
    })

    if (s.rule === 'go') {
      const picked = x.days.find((d) => d.day === s.day)
      if (!picked) throw new Error('a meeting month without its day')
      const date = s.day.date
      const order = placeText(x, picked.row.order, date)
      const together = version === 'with'
      const dealt = picked.row.say ? null : deal<GoRow>(picked === x.main ? GO_SCENE : GO_OPEN)
      const say = picked.row.say ?? dealt?.say ?? null
      const detail = picked.row.detail ?? dealt?.detail ?? picked.row.line
      circle(s, together ? MARK.together : MARK.go, { date, to: null }, order, say)
      return {
        ...base,
        tag: together ? TAG.together : TAG.go,
        order,
        date,
        say,
        detail,
        why: windowWhy(f, v.windows, v.windows[s.window], venusSeen, together),
      }
    }

    if (s.rule === 'ask') {
      const t = text(askRow(f, s.ask.role, pickOf(f, `ask${s.month}`, 6), away))
      const order = dated.has(s) ? withRange(t.order, s) : b(`${t.order.en}.`, `${t.order.ko}.`)
      circle(s, MARK.ask, { date: s.from, to: s.to }, order, t.say)
      return { ...base, ...t, tag: TAG.ask, order, why: askWhy(f, s, telling) }
    }

    if (s.rule === 'wait') {
      const table = young ? YOUNG_WAIT : isLater(f) ? LATER_WAIT : WAIT_ROWS
      const t = text(deal(table, inSeason), {
        to: dateWords.plain(s.hold.to),
        after: dateWords.plain(addDays(s.hold.to, 1)),
      })
      circle(s, MARK[waitMark(f, away)], { date: s.hold.from, to: s.hold.to }, t.order, t.say)
      return { ...base, ...t, tag: TAG.wait, why: waitWhy(f, s) }
    }

    if (s.rule === 'back') {
      const t = BEFORE[version === 'with' ? 'with' : 'single'][returnId(s.back.who)]
      const range = dateWords.range(s.back)
      const when = dated.has(s)
        ? b(`from ${range.en}`, `${range.ko}에`)
        : b('this month', '이번 달에')
      return {
        ...base,
        order: capBi(fill(t.order, { when })),
        say: t.say,
        detail: t.lines[0],
        tag: TAG.back,
        why: beforeWhy(f, s.back, t),
      }
    }

    if (s.rule === 'rest')
      return { ...base, ...text(deal(REST_ROWS)), tag: TAG.rest, why: restWhy(f, s) }

    if (s.rule === 'less') {
      const day = dated.has(s) ? s.day : null
      const t = day
        ? text(deal(version === 'with' ? LESS_WITH : LESS_SINGLE), {
            d: dateWords.inMonth(day.date),
            nth: dateWords.nth(day.date),
          })
        : text(deal(LESS_PLAIN))
      if (day) circle(s, MARK.less, { date: day.date, to: null }, t.order, t.say)
      return {
        ...base,
        ...t,
        date: day?.date ?? null,
        tag: TAG.slow,
        why: lessWhy(f, s.week, heavySeen, day),
      }
    }

    if (s.rule === 'slow') {
      const [{ area, how }] = s.slow.areas
      const table =
        area === 'self'
          ? LESS_PLAIN
          : young
            ? YOUNG_SLOW[area === 'day' ? 'month' : area][how]
            : version === 'with' && area === 'day'
              ? SLOW_TOGETHER[how]
              : SLOW_ROWS[area][how]
      return { ...base, ...text(deal(table, inSeason)), tag: TAG.slow, why: slowWhy(f, s) }
    }

    const { role, topic } = s.segment
    const row = young ? youngDo(role, inSeason) : doRow(f, s.month, role, topic)
    return { ...base, ...text(row), tag: null, why: doWhy(f, s, telling) }
  }

  const rows = v.path.map(rowOf)
  return {
    months: {
      title: b('One thing a month.', '한 달에 하나씩.'),
      lead: b('Tap a month for the words to say, and why.', '달을 누르면 할 말과 이유가 나와요.'),
      rows,
      button: b('Add these to my calendar', '내 캘린더에 넣기'),
    },
    calendar: {
      title: b('Your year on one page.', '한 장으로 보는 한 해.'),
      lead: b(
        'The days with something to do, and the weeks to know about.',
        '할 일이 있는 날과, 알아 둘 때예요.'
      ),
      days: circled.sort((a, z) => a.date.localeCompare(z.date)),
      marks: marksOf(x),
    },
  }
}
