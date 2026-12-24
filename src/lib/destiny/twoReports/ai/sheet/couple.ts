/**
 * The questions two people have to settle in a year, one for each day of talk. The chart says which of them
 * is loudest; what the two of them really have to settle, we do not know.
 */
import { inside, overlapDays } from '../../facts/dates'
import type { LinkArea, RoleGroup } from '../../facts/months'
import type { Bi } from '../../types'
import { b, josa, PLANET } from '../../words'
import type { Desk } from './desk'
import { partWords } from './sky'
import { birthdayRule, ruleSpan } from './year'

export interface Question {
  /** The day of talk it is given to. */
  date: string
  words: Bi
  /** In the language of the sheet, at most two. */
  reasons: string[]
}

type QuestionId = 'money' | 'home' | 'work' | 'time'

const WORDS: Readonly<Record<QuestionId, Bi>> = {
  money: b(
    'Who pays for what, and what do we save for?',
    '무엇을 누가 내고, 무엇을 위해 모을까요?'
  ),
  home: b(
    'Where do we live in a year, and what changes at home?',
    '일 년 뒤에는 어디서 살고, 집에서는 무엇을 바꿀까요?'
  ),
  work: b(
    'How much room does work get, and who does what at home when it is busy?',
    '일에 시간을 얼마나 쓰고, 바쁠 때 집안일은 누가 할까요?'
  ),
  time: b(
    'How do we share our time between the two of us, friends and family?',
    '둘의 시간, 친구, 가족에게 시간을 어떻게 나눌까요?'
  ),
}

const HOUSES: Readonly<Record<QuestionId, readonly number[]>> = {
  money: [2, 8],
  home: [4],
  work: [6, 10],
  time: [5, 7],
}
const LETTER: Readonly<Record<QuestionId, RoleGroup | null>> = {
  money: 'wealth',
  home: null,
  work: 'officer',
  time: null,
}
const PLACE: Readonly<Record<QuestionId, LinkArea | null>> = {
  money: null,
  home: 'year',
  work: 'month',
  time: 'day',
}

interface Reason {
  weight: number
  text: string
  from?: string
  to?: string
}

function reasonsFor(d: Desk, id: QuestionId): Reason[] {
  const { c, f, letters, pen } = d
  const { l, range } = pen
  const { stem, branch } = c.facts.year
  const letter = LETTER[id]
  const place = PLACE[id]
  const touched = letters.touches(stem, branch).filter((x) => x.area === place)
  const out: Reason[] = []
  for (const body of ['Saturn', 'Jupiter'] as const)
    for (const s of d.stays(body))
      if (HOUSES[id].includes(s.house))
        out.push({
          weight: 2 + Math.min(1, overlapDays(s, c.span) / 365),
          text: l(
            `${PLANET[body].en} is in ${partWords(s.house, pen)}, ${range(s)}`,
            `${josa(PLANET[body].ko, '이')} ${partWords(s.house, pen)}에 있음, ${range(s)}`
          ),
          from: s.from,
          to: s.to,
        })
  for (const s of birthdayRule(d))
    if (HOUSES[id].includes(s.house))
      out.push({
        weight: 2,
        text: l(
          `the birthday rule is on ${partWords(s.house, pen)}, ${ruleSpan(d, s)}`,
          `생일 규칙이 ${partWords(s.house, pen)}, ${ruleSpan(d, s)}`
        ),
        from: s.from,
        to: s.to,
      })
  if (touched.length) out.push({ weight: 2, text: letters.lines(touched, 1)[0] })
  if (letter && d.yearGroups.includes(letter))
    out.push({
      weight: 1.5,
      text:
        id === 'money'
          ? l('the year carries your money letter', '올해 글자에 돈을 뜻하는 글자가 있음')
          : l(
              'the year carries your work-and-duty letter',
              '올해 글자에 일과 책임을 뜻하는 글자가 있음'
            ),
    })
  if (id === 'money' && f.money?.careful)
    out.push({
      weight: 1,
      text: l(
        `${range(f.money.careful)} is the month in which others want a share`,
        `${range(f.money.careful)}은 나눠 달라는 사람이 많은 달`
      ),
    })
  if (id === 'work' && f.work.shape.verdict === 'move')
    out.push({
      weight: 1,
      text: l(
        'a change of job is easier than usual this year',
        '올해는 직장을 옮기기가 평소보다 쉬움'
      ),
    })
  return out.sort((a, z) => z.weight - a.weight)
}

/** The loudest questions, as many as there are days, each on the day that lies in its own weeks. */
export function questionsOf(d: Desk, dates: readonly string[]): Question[] {
  const all = (Object.keys(WORDS) as QuestionId[])
    .map((id) => {
      const reasons = reasonsFor(d, id)
      return { id, reasons, weight: reasons.reduce((sum, r) => sum + r.weight, 0) }
    })
    .sort((a, z) => z.weight - a.weight)
    .slice(0, dates.length)
  const fits = (reasons: readonly Reason[], date: string) =>
    reasons.some((r) => r.from && r.to && inside(date, { from: r.from, to: r.to }))
  const free = [...dates]
  return all.flatMap(({ id, reasons }) => {
    const at = Math.max(
      0,
      free.findIndex((date) => fits(reasons, date))
    )
    const [date] = free.splice(at, 1)
    return [{ date, words: WORDS[id], reasons: reasons.slice(0, 2).map((r) => r.text) }]
  })
}
