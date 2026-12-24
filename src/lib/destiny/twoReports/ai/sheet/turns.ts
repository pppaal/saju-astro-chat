/** The moments of the year at which most things change together, by both systems, and the row of all days. */
import { dayGap, overlap } from '../../facts/dates'
import { HARD } from '../../facts/heavy'
import { josa, PLANET, SIGN } from '../../words'
import { SIGN_IDS } from '../../types'
import type { Desk } from './desk'
import { weightOf, type Touch } from './letters'
import { row, section } from './pen'
import { partWords } from './sky'
import { STANDS_FOR } from './words'

interface Event {
  date: string
  weight: number
  /** Below zero: effort. Above: help. */
  tone: number
  system: 'saju' | 'west'
  text: string
}

interface Turn {
  date: string
  score: number
  items: Event[]
}

const NEAR = 10
const APART = 40
const MOST = 3
const ITEMS = 5
/** A third moment needs more than half of what the first one has. */
const THIRD = 0.55
const GROUP_OF_THREE = 6
const YEAR_WEIGHT = 6
const MONTH_FACTOR = 1.4
const SLOW_FACTOR = 0.8

const toneOf = (all: readonly Touch[]) =>
  all.reduce((sum, x) => sum + (x.how === 'clash' ? -1 : 1) * weightOf(x), 0)
const sum = (all: readonly Touch[]) => all.reduce((n, x) => n + weightOf(x), 0)

function eventsOf(d: Desk): Event[] {
  const { c, letters, sky, words, pen, timed, animal } = d
  const { t, l } = pen
  const { stem, branch, start } = c.facts.year
  const strong = (s: string, br: string) =>
    letters
      .touches(s, br)
      .filter((x) => ['day', 'month', 'self'].includes(x.area) && x.how !== 'rub')
  const first = (all: readonly Touch[]) => (all.length ? `: ${letters.lines(all, 1)[0]}` : '')
  const out: Event[] = []

  const year = strong(stem, branch)
  const yearTrio = letters.trio(branch)
  out.push({
    date: start.date,
    weight: YEAR_WEIGHT + sum(year) + (yearTrio ? GROUP_OF_THREE : 0),
    tone: toneOf(year),
    system: 'saju',
    text:
      l(`the ${animal(branch)} year begins`, `${animal(branch)}의 해가 시작됨`) +
      first(year) +
      (yearTrio ? `; ${yearTrio.text}` : ''),
  })
  for (const m of d.months) {
    if (m.from <= c.span.from || dayGap(m.from, start.date) < 2) continue
    const all = strong(m.stem, m.branch)
    const twice = m.stem === stem && m.branch === branch
    const trio = m.from > start.date ? letters.trio(m.branch, [branch]) : null
    const weight = sum(all) * MONTH_FACTOR + (twice ? 6 : 0) + (trio ? GROUP_OF_THREE : 0)
    if (weight < 4) continue
    out.push({
      date: m.from,
      weight,
      tone: toneOf(all),
      system: 'saju',
      text:
        l(`the ${animal(m.branch)} month begins`, `${animal(m.branch)}의 달이 시작됨`) +
        (twice
          ? l(
              ', with the same two letters as the year = what the year is about comes twice as clearly',
              ', 해와 같은 두 글자 = 올해의 주제가 가장 뚜렷한 달'
            )
          : '') +
        first(all) +
        (trio ? `; ${trio.text}` : ''),
    })
  }

  for (const x of sky.slow) {
    const weight = x.weight * SLOW_FACTOR
    const hard = HARD.has(x.aspect)
    const kind = x.body === 'Jupiter' ? Number(!hard || x.aspect === 'conjunction') : hard ? -1 : 1
    out.push({
      date: x.date,
      weight,
      tone: kind * weight,
      system: 'west',
      text: words.contact(x) + words.spread(x),
    })
  }
  for (const e of d.eclipses)
    out.push({
      date: e.date,
      weight: 5 + e.touches.length * 6,
      tone: 0,
      system: 'west',
      text:
        d.eclipseName(e) +
        (timed && e.house
          ? l(` in ${partWords(e.house, pen)}`, `, ${partWords(e.house, pen)}`)
          : '') +
        d.eclipseTouch(e),
    })
  for (const body of ['Jupiter', 'Saturn'] as const)
    for (const s of sky.signs[body]) {
      if (s.from <= c.span.from || s.from > c.span.to) continue
      const to = s.house ? partWords(s.house, pen) : t(SIGN[SIGN_IDS[s.sign]])
      const means = t(STANDS_FOR[body])
      out.push({
        date: s.from,
        weight: 9,
        tone: 0,
        system: 'west',
        text: l(
          `${PLANET[body].en} (${means}) moves into ${to}`,
          `${PLANET[body].ko}(${means})이 ${josa(to, '으로')} 옮김`
        ),
      })
    }
  return out.sort((a, z) => a.date.localeCompare(z.date))
}

/** The biggest first. */
function turnsOf(d: Desk): Turn[] {
  const events = eventsOf(d)
  const score = (date: string): Turn => {
    const items = events.filter((x) => dayGap(x.date, date) <= NEAR)
    const weight = items.reduce((n, x) => n + x.weight * (1 - dayGap(x.date, date) / APART), 0)
    const both = new Set(items.map((x) => x.system)).size > 1
    return { date, score: weight * (both ? 1.25 : 1), items }
  }
  const all = [...new Set(events.map((x) => x.date))]
    .map(score)
    .sort((a, z) => z.score - a.score || a.date.localeCompare(z.date))
  const out: Turn[] = []
  for (const x of all) {
    if (out.length === MOST || (out.length === 2 && x.score < out[0].score * THIRD)) break
    if (out.some((y) => dayGap(x.date, y.date) < APART)) continue
    const items = [...x.items]
      .sort((a, z) => z.weight - a.weight)
      .slice(0, ITEMS)
      .sort((a, z) => a.date.localeCompare(z.date))
    out.push({ ...x, items })
  }
  return out
}

const together = (d: Desk, items: readonly Event[]): string => {
  const { l } = d.pen
  const tone = items.reduce((n, x) => n + x.tone, 0) / items.reduce((n, x) => n + x.weight, 0)
  if (tone > 0.25) return l('more help than effort', '힘든 것보다 도움이 많음')
  if (tone < -0.25) return l('more effort than help', '도움보다 힘든 것이 많음')
  return l('both, help and effort', '도움과 힘든 것이 같이')
}

export function turnsPart(d: Desk): string[] {
  const { pen, meet, extra, heavy } = d
  const { l, short, range } = pen
  /** With the tight weeks that reach into it: the same days told as two stretches read like two answers. */
  const turns = turnsOf(d).map(({ items }) => {
    const own = { from: items[0].date, to: items[items.length - 1].date }
    const tight = heavy.filter((w) => overlap(w, own))
    const all = [own, ...tight]
    const span = {
      from: all.map((x) => x.from).sort()[0],
      to: all
        .map((x) => x.to)
        .sort()
        .slice(-1)[0],
    }
    const whole = tight.some((w) => w.from <= own.from && w.to >= own.to)
    return { items, tight, span, whole }
  })
  const alone = heavy.filter((w) => !turns.some(({ tight }) => tight.includes(w)))
  const names = [
    l('THE BIGGEST TURN', '가장 큰 고비'),
    l('Second biggest', '두 번째'),
    l('Third', '세 번째'),
  ]
  const lines = turns
    .map(({ items, tight, span, whole }, k) => ({
      from: span.from,
      line:
        `${names[k]}: ${range(span)}${d.past(span.to)}. ` +
        (whole
          ? l('It is a tight week from end to end. ', '처음부터 끝까지 빡빡한 주. ')
          : tight.length
            ? l(
                `The tight week ${tight.map(d.weekOf).join(', ')} is part of it. `,
                `빡빡한 주 ${tight.map(d.weekOf).join(', ')}도 이 안에 있음. `
              )
            : '') +
        items
          .map((y) => l(`${short(y.date)}, ${y.text}`, `${short(y.date)} ${y.text}`))
          .join('; ') +
        l('. Together: ', '. 합치면: ') +
        together(d, items),
    }))
    .sort((a, z) => a.from.localeCompare(z.from))
    .map((x) => x.line)

  const kinds = {
    work: d.later
      ? l('a day to ask for a yes', '부탁하기 좋은 날')
      : l('ask at work', '일에서 부탁'),
    money: l('money papers', '돈 서류'),
    talk: l('a talk that matters', '중요한 얘기'),
  }
  const all: Array<[string, string]> = [
    ...turns.map(({ span, tight, whole }, k): [string, string] => [
      span.from,
      `${range(span)} ${k ? l('a turn', '고비') : l('the biggest turn', '가장 큰 고비')}` +
        (whole
          ? l(' and a tight week', '이자 빡빡한 주')
          : tight.length
            ? l(
                `, with the tight week ${tight.map(d.weekOf).join(', ')}`,
                `(그 안에 빡빡한 주 ${tight.map(d.weekOf).join(', ')})`
              )
            : ''),
    ]),
    ...alone.map((w): [string, string] => [
      w.from,
      `${d.weekOf(w)} ${l('tight week', '빡빡한 주')}`,
    ]),
    ...meet.map((x, k): [string, string] => [
      x.day.date,
      `${short(x.day.date)} ${d.together ? l('a day for the two of you', '둘을 위한 날') : l('a day for love', '사랑의 날')}${!k && d.picks.main ? l(' (first choice)', '(첫째)') : ''}`,
    ]),
    ...extra.map((x): [string, string] => [x.date, `${short(x.date)} ${kinds[x.kind]}`]),
  ]
  return section(
    l(
      'Where the year turns (the moments when most comes together)',
      '해가 바뀌는 고비(가장 많은 것이 겹치는 때)'
    ),
    [
      ...lines,
      l('All of it in order: ', '차례대로: ') +
        row(all.sort((a, z) => a[0].localeCompare(z[0])).map(([, x]) => x)),
    ]
  )
}
