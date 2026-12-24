/** The twelve orders and the days circled on the year grid. Both come from the same steps. */
import type { Bi, CircledDay, MonthRow, YearMark, YearVersion } from '../types'
import type { PathStep } from '../facts/path'
import { addDays, inLongBreak, spanDays } from '../facts/dates'
import { GROUP_OF, type RoleId } from '../facts/months'
import {
  ASK_ROWS,
  DO_ROWS,
  GO_OPEN,
  GO_SCENE,
  GO_TOGETHER,
  LESS_PLAIN,
  LESS_SINGLE,
  LESS_WITH,
  NIGHT_OUT,
  SLOW_ROWS,
  SLOW_TOGETHER,
  WAIT_AGAIN,
  WAIT_ROWS,
  type GoRow,
  type OrderRow,
} from '../text/monthRows'
import { ASK_ROWS_MORE, DO_ROWS_MORE } from '../text/monthRowsMore'
import { YOUNG_ASK, YOUNG_DO, YOUNG_SLOW, YOUNG_WAIT, YOUNG_WAIT_AGAIN } from '../text/young'
import { YOUNG_ASK_BREAK, YOUNG_ASK_MORE, YOUNG_DO_MORE } from '../text/youngMore'
import { b, dateWords, fill, join, monthShort } from '../words'
import { placeText, type Frame } from './frame'
import { pickOf } from './pick'
import { askWhy, doWhy, lessWhy, slowWhy, waitWhy, windowWhy } from './reasons'

/** More dated rows than this, and nobody keeps any of them. */
export const MAX_DATED = 7
/** A longer stretch is named by its month alone. */
const RANGE_DAYS = 14
/** From this age on "work" may be long over. */
const LATER_AGE = 65

type Tag = NonNullable<MonthRow['tag']>
const TAG: Readonly<Record<'go' | 'together' | 'ask' | 'wait' | 'slow', Tag>> = {
  go: { text: b('Meet', '만나기'), tone: 'meet' },
  together: { text: b('Together', '둘이서'), tone: 'meet' },
  ask: { text: b('Ask', '말하기'), tone: 'ask' },
  wait: { text: b('Wait', '기다리기'), tone: 'wait' },
  slow: { text: b('Slow', '천천히'), tone: 'slow' },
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

/** Which steps print a date. A year with more than seven of them loses "less" first, then "ask". */
function datedSteps(path: readonly PathStep[]): Set<PathStep> {
  const wants = (s: PathStep) =>
    s.rule === 'go' ||
    s.rule === 'wait' ||
    (s.rule === 'ask' && spanDays(s) <= RANGE_DAYS) ||
    (s.rule === 'less' && s.day !== null)
  const dated = path.filter(wants)
  for (const rule of ['less', 'ask'] as const)
    for (const s of dated.filter((x) => x.rule === rule).reverse())
      if (dated.length > MAX_DATED) dated.splice(dated.indexOf(s), 1)
  return new Set(dated)
}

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

function askRow(role: RoleId, more: boolean, young: boolean, away: boolean): OrderRow {
  if (!young) return (more ? ASK_ROWS_MORE : ASK_ROWS)[role]
  const [first, second] = more ? [YOUNG_ASK_MORE, YOUNG_ASK] : [YOUNG_ASK, YOUNG_ASK_MORE]
  return (
    [first[role], second[role], YOUNG_ASK_BREAK[role]].find((r) => r && fits(r, away)) ??
    first[role]
  )
}

const withRange = (order: Bi, s: { from: string; to: string }): Bi =>
  fill(b(`${order.en.replace(/\.$/, '')}, {range}.`, `{range}, ${order.ko}.`), {
    range: dateWords.range(s),
  })

export interface MonthPart {
  months: YearVersion['months']
  calendar: YearVersion['calendar']
}

/** The stretches the parts speak of, and the dates on which something new starts. */
function marksOf({ f, version }: Frame): YearMark[] {
  const { minor } = f.context
  const best = version === 'young' || f.bestWindow === null ? null : f.windows[f.bestWindow]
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
            title: b('Your best weeks', '제일 좋은 때'),
          },
        ]
      : []),
    ...(f.heavy?.pieces ?? []).map(({ from, to }) => ({
      from,
      to,
      tone: 'hard' as const,
      title: b('The hard stretch', '힘든 때'),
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
      ? [{ ...day(careerFrom), title: b('Your year for career starts', '직업의 해 시작') }]
      : []),
  ]
}

export function buildMonths(x: Frame): MonthPart {
  const { f, v, version } = x
  const young = version === 'young'
  const dated = datedSteps(v.path)
  const deal = dealer(pickOf(f, 'rows', 12))
  let letterTurn = pickOf(f, 'letters', 4)
  const topics = new Set<string>()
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
      const main = picked === x.main
      const { say, detail } = deal<GoRow>(
        together ? (main ? NIGHT_OUT : GO_TOGETHER) : main ? GO_SCENE : GO_OPEN
      )
      circle(s, together ? MARK.together : MARK.go, { date, to: null }, order, say)
      return {
        ...base,
        tag: together ? TAG.together : TAG.go,
        order,
        date,
        say,
        detail,
        why: windowWhy(f, f.windows[s.window], date, venusSeen, together),
      }
    }

    if (s.rule === 'ask') {
      const t = text(askRow(s.ask.role, pickOf(f, `ask${s.month}`, 2) === 1, young, away))
      const order = dated.has(s) ? withRange(t.order, s) : b(`${t.order.en}.`, `${t.order.ko}.`)
      circle(s, MARK.ask, { date: s.from, to: s.to }, order, t.say)
      return { ...base, ...t, tag: TAG.ask, order, why: askWhy(f, s, letterTurn++) }
    }

    if (s.rule === 'wait') {
      const table = young
        ? s.again
          ? YOUNG_WAIT_AGAIN
          : YOUNG_WAIT
        : s.again
          ? WAIT_AGAIN
          : WAIT_ROWS
      const t = text(deal(table, inSeason), {
        to: dateWords.plain(s.hold.to),
        after: dateWords.plain(addDays(s.hold.to, 1)),
      })
      if (!s.again)
        circle(
          s,
          away ? MARK.waitAway : young ? MARK.waitYoung : MARK.wait,
          { date: s.hold.from, to: s.hold.to },
          t.order,
          t.say
        )
      return { ...base, ...t, tag: TAG.wait, why: waitWhy(f, s) }
    }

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
        why: lessWhy(f, s.month, heavySeen, day),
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

    const row = young
      ? youngDo(s.segment.role, inSeason)
      : (pickOf(f, `do${s.month}`, 2) ? DO_ROWS_MORE : DO_ROWS)[s.segment.role][
          GROUP_OF[s.segment.topic]
        ]
    return { ...base, ...text(row), tag: null, why: doWhy(f, s, letterTurn++, topics) }
  }

  const rows = v.path.map(rowOf)
  return {
    months: {
      title: b('One thing a month.', '한 달에 하나씩.'),
      lead: join(
        b('Tap a month for the words to say, and why.', '달을 누르면 할 말과 이유가 나와요.'),
        f.context.ageOnJan1 >= LATER_AGE
          ? b(
              'Where it says work, read the people you give most of your time to.',
              '일이라고 쓴 곳은 시간을 제일 많이 쓰는 사람들로 읽으세요.'
            )
          : null
      ),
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
