/** The twelve months, each with what is true only for it, and the last part: what is sure and what is not. */
import type { FastBody } from '@/lib/calendar-engine/exactContacts'
import { transitWeight } from '@/lib/destiny/yearReport/signals'
import { dayGap, inside, monthSpan, overlap, overlapDays } from '../../facts/dates'
import type { LinkArea, SajuMonth } from '../../facts/months'
import type { Span } from '../../types'
import { josa, monthWord, PLANET } from '../../words'
import type { Desk } from './desk'
import { weightOf, type Touch } from './letters'
import { roughOn } from '../../facts/extraDays'
import { listOf, row, section } from './pen'
import { partWords, type Contact } from './sky'
import { AREA, PART, ROLE_MEANS, STANDS_FOR } from './words'

/** Days a saju month must have in a calendar month to give it its name. */
const HOME_DAYS = 8

interface Row {
  weight: number
  date: string
  text: string
  kind: 'big' | 'span' | 'fast'
}
/** Of each kind at most this many in one month, and at most three in all. */
const MOST: Readonly<Record<Row['kind'], number>> = { big: 3, span: 1, fast: 1 }

const FAST_WEIGHT: Readonly<Record<Exclude<FastBody, 'Moon'>, number>> = {
  Venus: 1.3,
  Mars: 1.2,
  Sun: 1,
  Mercury: 0.8,
}

interface Fast extends Contact {
  date: string
  weight: number
}

/** Fast contacts of a month. Two points met on one day at one angle become one line. */
function fastOf(d: Desk, month: Span, used: ReadonlySet<string>): Fast[] {
  const strength = (x: Contact) => transitWeight('Uranus', x.target, x.aspect)
  const out: Fast[] = []
  for (const x of d.sky.fast) {
    if (!inside(x.date, month) || x.body === 'Moon') continue
    // One contact of a month is told, and never one that speaks against a good day on the good day itself.
    if (roughOn(x) && d.meet.some(({ day }) => day.date === x.date)) continue
    const same = out.find(
      (y) =>
        y.body === x.body &&
        y.aspect === x.aspect &&
        y.target !== x.target &&
        dayGap(y.date, x.date) <= 3 &&
        strength(y) >= strength(x)
    )
    if (same?.date === x.date) same.more = [...(same.more ?? []), x.target]
    else if (!same)
      out.push({
        body: x.body,
        aspect: x.aspect,
        target: x.target,
        date: x.date,
        weight: (FAST_WEIGHT[x.body] * strength(x)) / 2,
      })
  }
  return out
    .filter((x) => !used.has(x.body + x.target + x.aspect))
    .sort((a, z) => z.weight - a.weight || a.date.localeCompare(z.date))
    .slice(0, 2)
}

function eventsOf(d: Desk, month: Span, used: Set<string>): string[] {
  const { c, sky, words, pen } = d
  const { t, l, day, range } = pen
  const rows: Row[] = []
  const big = (weight: number, date: string, text: string) =>
    rows.push({ weight, date, text, kind: 'big' })

  for (const x of sky.slow)
    if (inside(x.date, month))
      big(
        x.weight * (x.of > 1 ? 0.95 : 1),
        x.date,
        `${day(x.date)}: ${words.contact(x)}${words.turnOf(x)}${words.spread(x)}`
      )
  for (const e of d.eclipses)
    if (inside(e.date, month))
      big(
        e.touches.length ? 16 : 8,
        e.date,
        `${day(e.date)}: ${d.eclipseName(e)}` +
          (e.house
            ? l(
                ` in ${partWords(e.house, pen)} = one open matter there gets settled or starts again`,
                `, ${partWords(e.house, pen)} = 그 자리의 못 정한 일 하나가 정해지거나 다시 시작`
              )
            : '') +
          d.eclipseTouch(e)
      )
  for (const body of ['Jupiter', 'Saturn'])
    for (const s of d.stays(body))
      if (inside(s.from, month) && s.from > c.span.from)
        big(
          20,
          s.from,
          l(
            `${day(s.from)}: ${PLANET[body].en} (${t(STANDS_FOR[body])}) moves into ${partWords(s.house, pen)}`,
            `${day(s.from)}: ${PLANET[body].ko}(${t(STANDS_FOR[body])})이 ${partWords(s.house, pen)}로 옮김`
          )
        )
  for (const x of fastOf(d, month, used)) {
    used.add(x.body + x.target + x.aspect)
    rows.push({
      weight: x.weight,
      date: x.date,
      kind: 'fast',
      text:
        `${day(x.date)}: ${words.contact(x)}` +
        (c.easyDays.has(x.date)
          ? l(
              ' (our calendar says take it easy: no advice to go out or start something that day)',
              ' (우리 달력은 쉬엄쉬엄: 그날 나가거나 시작하라고 하지 말 것)'
            )
          : ''),
    })
  }
  for (const body of ['Venus', 'Mars'])
    for (const s of d.stays(body))
      if (inside(s.from, month))
        rows.push({
          weight: body === 'Venus' ? 6.5 : 7,
          date: s.from,
          kind: 'span',
          text: l(
            `${range(s)}: ${PLANET[body].en} (${t(STANDS_FOR[body])}) is in ${partWords(s.house, pen)}`,
            `${range(s)}: ${PLANET[body].ko}(${t(STANDS_FOR[body])})이 ${partWords(s.house, pen)}에`
          ),
        })
  for (const s of d.backward) {
    if (!inside(s.from, month)) continue
    const at = d.stays('Mercury').find((x) => inside(s.from, x))
    big(
      7,
      s.from,
      l(`${range(s)}: Mercury goes backward`, `${range(s)}: 수성 역행`) +
        (at
          ? l(
              `, starting in ${partWords(at.house, pen)} = old talks and papers about it come back`,
              `, ${partWords(at.house, pen)}에서 시작 = 그 일의 지난 얘기와 서류가 다시 나옴`
            )
          : l(' = old talks and papers come back', ' = 지난 얘기와 서류가 다시 나옴'))
    )
  }

  const count: Record<Row['kind'], number> = { big: 0, span: 0, fast: 0 }
  return rows
    .sort((a, z) => z.weight - a.weight)
    .filter((x) => ++count[x.kind] <= MOST[x.kind])
    .slice(0, 3)
    .sort((a, z) => a.date.localeCompare(z.date))
    .map((x) => x.text)
}

const LOUD: ReadonlySet<LinkArea> = new Set<LinkArea>(['day', 'month', 'self', 'year'])
const isLight = (x: Touch) => x.how === 'pair' || x.how === 'three'
const isShort = (x: Touch) => x.how === 'clash' && LOUD.has(x.area)
/** The two strongest touches; when the month is easy with one part and short-tempered with another, one of each. */
function shown(d: Desk, touches: readonly Touch[]): string[] {
  const { lines } = d.letters
  const two = lines(touches, 2)
  /** The strongest touch of a kind, in its whole line: two letters can touch several places. */
  const best = (kind: (x: Touch) => boolean): string | null => {
    const top = touches.filter(kind).sort((a, z) => weightOf(z) - weightOf(a))[0]
    if (!top) return null
    const same = (x: Touch) =>
      (x.how === top.how || x.how === 'rub') &&
      x.upper === top.upper &&
      x.theirs === top.theirs &&
      x.yours === top.yours
    return lines(touches.filter(same))[0]
  }
  const missing = [best(isShort), best(isLight)].find((x) => x && !two.includes(x))
  return missing ? [two[0], missing] : two
}

/**
 * A month can be easy with one part of life and short-tempered with another. Without this line a reader
 * gets "a light month" and "a month of arguments" about the same weeks.
 */
function lightAndShort(d: Desk, month: Span, touches: readonly Touch[]): string | null {
  const { l, short, t } = d.pen
  const clash = touches.filter(isShort)
  const light = touches.filter(isLight)
  const meet = d.meet.filter((x) => inside(x.day.date, month))
  if (!clash.length || (!light.length && !meet.length)) return null
  const names = (all: readonly Touch[]) => [...new Set(all.map((x) => t(AREA[x.area])))]
  const shortTempered = names(clash)
  const easy = [
    ...names(light).filter((x) => !shortTempered.includes(x)),
    ...meet.map((x) => l(`${short(x.day.date)} itself`, `${short(x.day.date)} 하루`)),
  ]
  if (!easy.length) return null
  return l(
    `Both in one month. Light: ${listOf(easy, d.pen)}. Short-tempered: ${listOf(shortTempered, d.pen)}. Say which is which`,
    `한 달에 둘 다 있음. 가벼운 쪽: ${listOf(easy, d.pen)}. 예민한 쪽: ${listOf(shortTempered, d.pen)}. 어느 쪽 얘기인지 밝힐 것`
  )
}

function monthLines(d: Desk, number: number, used: Set<string>): string[] {
  const { c, letters, pen, picks } = d
  const { t, l, day, range } = pen
  const month = monthSpan(c.year, number)
  const home = d.months
    .filter((m) => overlap(m, month) && overlapDays(m, month) >= HOME_DAYS)
    .at(-1) as SajuMonth
  const touches = letters.touches(home.stem, home.branch)
  const name = l(
    `${d.stem(home.stem)} ${d.animal(home.branch)} month, ${range(home)}`,
    `${d.stem(home.stem)} ${d.animal(home.branch)}의 달, ${range(home)}`
  )

  const mine = new Map<string, string[]>()
  const put = (date: string, text: string) => mine.set(date, [...(mine.get(date) ?? []), text])
  for (const { day: x } of d.meet)
    put(
      x.date,
      (d.together ? l('for the two of you', '둘을 위한 날') : l('love', '사랑')) +
        (x.date === picks.main?.day.date ? l(' (first choice)', '(첫째)') : '')
    )
  const kinds = {
    work: d.later ? l('ask for a yes', '부탁하기') : l('ask at work', '일에서 부탁'),
    money: l('money papers', '돈 서류'),
    talk: l('a talk that matters', '중요한 얘기'),
  }
  for (const x of d.extra) put(x.date, kinds[x.kind])
  const days = [...mine]
    .filter(([date]) => inside(date, month))
    .sort(([a], [z]) => a.localeCompare(z))
    .map(([date, words]) => `${day(date)} ${words.join(', ')}`)
  const tight = d.heavy.filter((w) => overlap(w, month)).map(d.weekOf)
  const dates = d.holidays
    .filter((h) => inside(h.date, month))
    .map((h) => `${day(h.date)} ${h.name}`)

  const [, ...lines] = section('', [
    `${name} = ${t(ROLE_MEANS[letters.role(home.stem)])}; ` +
      l('below it: ', '아랫글자는 ') +
      `${t(ROLE_MEANS[letters.lowerRole(home.branch)])}. ` +
      (touches.length
        ? shown(d, touches).join('; ')
        : l('It touches none of your letters = a quiet month', '내 글자에 닿지 않음 = 조용한 달')),
    lightAndShort(d, month, touches),
    ...eventsOf(d, month, used),
    row(
      [
        days.length ? l('Your days: ', '나의 날: ') + days.join('; ') : '',
        tight.length ? l('Tight: ', '빡빡함: ') + tight.join('; ') : '',
        dates.length ? l('Calendar: ', '달력: ') + dates.join('; ') : '',
      ],
      '. '
    ),
  ])
  return ['', `### ${t(monthWord(number))}`, ...lines.slice(1)]
}

export function monthsPart(d: Desk): string[] {
  const used = new Set<string>()
  return [
    ...section(
      d.pen.l('The twelve months: what is true only for that month', '열두 달: 그 달에만 있는 일'),
      []
    ),
    ...Array.from({ length: 12 }, (_, k) => monthLines(d, k + 1, used)).flat(),
  ]
}

// ── What is sure ──────────────────────────────────────────────────────────────────────────────

/** To the half hour: the exact minute would give the birth place away, and nobody remembers it so well. */
export function halfHour(clock: string): string {
  const [h, m] = clock.split(':').map(Number)
  const half = Math.min(47, Math.max(1, Math.round((h * 60 + m) / 30)))
  return `${String(Math.floor(half / 2)).padStart(2, '0')}:${half % 2 ? '30' : '00'}`
}

export function surePart(d: Desk): string[] {
  const { c, letters, timed, pen } = d
  const { t, l } = pen
  const alt = c.facts.saju.pillars.flatMap((p) =>
    p.alt && p.key !== 'time' ? [{ area: AREA[p.key], ...p.alt }] : []
  )
  return section(l('What is sure and what is not', '확실한 것과 아닌 것'), [
    l(
      'Sure: all dates, the names of the days, months and years, and where the planets stand. They are computed and can be checked',
      '확실한 것: 날짜, 날과 달과 해의 이름, 행성의 위치. 계산한 것이라 확인할 수 있음'
    ),
    d.together
      ? l(
          'Old rules, not proven: every meaning after "=", and how the partner reads in the chart',
          '옛 규칙, 증명된 것은 아님: "=" 뒤의 모든 뜻, 내 사주로 본 상대의 모습'
        )
      : l(
          'Old rules, not proven: every meaning after "=", the person\'s face, build, manner, work and place',
          '옛 규칙, 증명된 것은 아님: "=" 뒤의 모든 뜻, 상대의 얼굴, 체격, 성격, 하는 일, 만나는 곳'
        ),
    d.together
      ? l(
          'Yours to invent as an example, and to call an example: the scene and the words to say',
          '예로 지어내도 되고 예라고 밝힐 것: 장면, 할 말'
        )
      : l(
          'Yours to invent as an example, and to call an example: the scene, the words to say, the single job',
          '예로 지어내도 되고 예라고 밝힐 것: 장면, 할 말, 직업 하나'
        ),
    ...alt.map(({ area, noon, alt: other, switchHm, altBefore }) =>
      l(
        `Say this once: your animal for ${area.en} is the ${d.animal(noon.charAt(1))}; if you were born ${altBefore ? 'before' : 'after'} about ${halfHour(switchHm)} it is the ${d.animal(other.charAt(1))}, and what hangs on it changes`,
        `한 번 말할 것: ${area.ko} 자리의 동물은 ${d.animal(noon.charAt(1))}. 대략 ${halfHour(switchHm)} ${altBefore ? '이전' : '이후'}에 태어났으면 ${josa(d.animal(other.charAt(1)), '이고')}, 거기 달린 말이 달라짐`
      )
    ),
    letters.onEdge
      ? l(
          'The birth time lies close to a change of the hour animal. The hour letters are left out of this sheet; do not mention them',
          '태어난 시간이 시간의 동물이 바뀌는 때에 가까움. 시간의 글자는 이 표에서 뺐으니 말하지 말 것'
        )
      : null,
    timed
      ? l(
          'The birth time is taken as exact. If it is off by more than about half an hour, the face, the place and the parts of the Western chart can change',
          '태어난 시간은 정확하다고 봄. 30분 넘게 다르면 얼굴, 장소, 서양 차트의 자리가 바뀔 수 있음'
        )
      : l(
          `No ${d.missing.en}: no rising sign, no parts of the Western chart, no career point, no hour animal, no face, no place from the stars, and the Moon only by sign if it is the same all day. Slow meetings can shift by the days given in brackets`,
          `${josa(d.missing.ko, '을')} 몰라서 없는 것: 상승 별자리, 서양 차트의 자리, 직업 지점, 시간의 동물, 얼굴, 행성으로 보는 장소. 달은 하루 내내 같은 별자리일 때만 말함. 느린 만남은 괄호 안의 날짜만큼 달라질 수 있음`
        ),
  ])
}
