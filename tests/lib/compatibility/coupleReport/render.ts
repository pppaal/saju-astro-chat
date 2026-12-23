/**
 * A finished report as plain text, in the order of the page. The samples next to this file are
 * written with it, so a change of any sentence shows up as a change somebody can read.
 */
import { COUPLE_NOTICES } from '@/lib/compatibility/coupleReport/notices'
import type {
  Bi,
  CoupleReport,
  DateGroup,
  Line,
  NoteToSend,
  Who,
  Why,
} from '@/lib/compatibility/coupleReport/types'

type Language = keyof Bi

const HEADINGS = {
  week: { en: 'A normal week', ko: '보통의 한 주' },
  ends: { en: 'What ends it', ko: '끝내는 한마디' },
  gives: { en: 'What you give each other', ko: '서로에게 주는 것' },
  notes: { en: 'One text each', ko: '한 통씩' },
  note: { en: 'Your message', ko: '보낼 메시지' },
  dates: { en: 'Dates for the two of you', ko: '두 분에게 맞는 날' },
  picture: { en: 'The picture', ko: '그림' },
  messages: { en: 'Messages and the link', ko: '메시지와 링크' },
  basis: { en: 'Where this comes from', ko: '이 글이 나온 곳' },
  ask: { en: 'Question for the counselor', ko: '상담에 가져갈 질문' },
} satisfies Record<string, Bi>

export function renderReport(report: CoupleReport, language: Language): string {
  const out: string[] = []
  const add = (...lines: string[]) => out.push(...lines, '')
  const t = (text: Bi) => text[language]
  const why = ({ text, odds }: Why) => `(${t(text)}${odds ? ` ${t(odds.text)}` : ''})`
  const name = (who: Who) => t(report.people[who].label)
  const quote = (text: Bi) => `“${t(text)}”`
  const line = ({ text, why: reason }: Line) => add(t(text), why(reason))
  const heading = (text: Bi) => add(`## ${t(text)}`)

  add(t(report.pairName.text))
  add(`# ${t(report.lead.text)}`, why(report.lead.why))
  if (report.underLead) add(t(report.underLead))
  add(`[ ${t(report.messages.button)} ]`)
  add(`${t(report.pairName.who)} ${t(report.pairName.odds.text)}`)
  report.alsoRare.forEach(line)

  heading(HEADINGS.week)
  for (const row of report.week) add(`${t(row.title)}. ${t(row.text)}`, why(row.why))

  const { argument, misread } = report
  if (argument) {
    heading(argument.title)
    line(argument.starts)
    for (const { speaker, says, hears } of argument.turns) {
      const [one, other] = [name(speaker), name(speaker === 0 ? 1 : 0)]
      add(
        language === 'en'
          ? `${one} says, ${quote(says)} ${other} hears, ${quote(hears)}`
          : `${one}: ${quote(says)} / ${other}에게는: ${quote(hears)}`
      )
    }
    add(
      t(HEADINGS.ends),
      ...argument.ends.map(({ listener, say }) => `→ ${name(listener)}: ${quote(say)}`)
    )
    if (argument.tells) {
      add(t(argument.tells.title), ...argument.tells.lines.map(t), why(argument.tells.why))
    }
    line(argument.bestTime)
  }
  if (misread) {
    heading(misread.title)
    line(misread.line)
  }
  if (report.gives) {
    heading(HEADINGS.gives)
    report.gives.forEach(line)
  }

  const note = ({ from, to, text, tease }: NoteToSend) =>
    [`${name(from)} → ${name(to)}: ${quote(text)}`, ...(tease ? [t(tease)] : [])].join(' ')
  heading(report.notes.items.length > 1 ? HEADINGS.notes : HEADINGS.note)
  add(...report.notes.items.map(note), why(report.notes.why))
  if (report.closing) add(t(report.closing))

  const { dates } = report
  if (dates) {
    const group = (days: DateGroup | null) => {
      if (!days) return
      add(
        t(days.title),
        ...days.items.map((day) => `${t(day.label)}. ${t(day.text)}`),
        why(days.why)
      )
    }
    heading(HEADINGS.dates)
    group(dates.good)
    if (dates.none) add(t(dates.none))
    group(dates.easy)
    group(dates.months)
    if (dates.together) add(t(dates.together.text))
  }

  const { picture, messages, basis } = report
  heading(HEADINGS.picture)
  add(...[picture.names, picture.pairName, picture.line, picture.why].map(t))
  heading(HEADINGS.messages)
  add(
    ...Object.entries(messages).flatMap(([part, text]) => (text ? [`${part}: ${t(text)}`] : [])),
    t(report.form === 'crush' ? COUPLE_NOTICES.linkCrush : COUPLE_NOTICES.link)
  )
  if (report.ask) add(t(HEADINGS.ask), t(report.ask))
  heading(HEADINGS.basis)
  add(t(basis.method))
  for (const { text } of basis.leftOut) add(t(text))
  if (basis.dayNote) add(t(basis.dayNote))
  if (basis.ageNote) add(t(basis.ageNote))
  add(...basis.ourRules.map((rule) => `- ${t(rule)}`))
  add(t(basis.promise))
  return `${out.join('\n').trim()}\n`
}
