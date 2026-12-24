/**
 * A finished report as plain text, in the order and with the headings of the page. The samples next
 * to this file are written with it, so a change of any sentence shows up as one somebody can read.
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
  inShort: { en: 'You two, in short', ko: '두 분은 이래요' },
  pulls: { en: 'What wins each of you over', ko: '서로 이런 데 끌려요' },
  week: { en: 'A normal week', ko: '평범한 한 주' },
  weekCrush: { en: 'Before you write', ko: '연락하기 전에' },
  ends: { en: 'What ends it', ko: '이 말이면 끝나요' },
  talk: { en: 'When to talk', ko: '이때 얘기하세요' },
  gives: { en: 'What you give each other', ko: '서로에게 주는 것' },
  note: { en: 'One text to send', ko: '보낼 문자 한 통' },
  dates: { en: 'Dates for the two of you', ko: '두 분의 날짜' },
  datesCrush: { en: 'When to ask', ko: '언제 물어보면 좋을까' },
  picture: { en: 'The picture', ko: '그림' },
  messages: { en: 'Messages and the link', ko: '메시지와 링크' },
  basis: { en: 'Where this comes from', ko: '어디서 나온 말인가요' },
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
  const crush = report.form === 'crush'

  add(t(report.pairName.text))
  add(`# ${t(report.lead.text)}`, why(report.lead.why))
  if (report.underLead) add(t(report.underLead))
  add(`[ ${t(report.messages.button)} ]`)
  report.alsoRare.forEach(line)

  const { inShort, pulls } = report
  if (inShort) {
    heading(HEADINGS.inShort)
    const short = [inShort.easy, ...(inShort.work ? [inShort.work] : [])]
    add(...short.map(({ title, text }) => `${t(title)}. ${t(text)}`), why(inShort.why))
  }
  if (pulls) {
    heading(HEADINGS.pulls)
    for (const { who, gets, keeps, why: reason, note } of pulls) {
      const N = name(who)
      add(
        ...(gets
          ? [`${t({ en: `What wins ${N} over`, ko: `${N}이 끌리는 사람` })}: ${t(gets.text)}`]
          : []),
        `${t({ en: `What keeps ${N}`, ko: `${N}이 오래 좋아하는 사람` })}: ${t(keeps.text)}`,
        why(reason),
        `${t({ en: `You can text ${N}`, ko: `${N}에게 보낼 문자` })}: ${quote(note)}`
      )
    }
  }

  heading(crush ? HEADINGS.weekCrush : HEADINGS.week)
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
      ...argument.ends.map(({ listener, say }) => {
        const speaker = name(listener === 0 ? 1 : 0)
        return `${speaker}${language === 'en' ? ' can say' : '이 할 말'}: ${quote(say)}`
      })
    )
    const { bestTime, tells } = argument
    add(t(HEADINGS.talk), t(bestTime.text), why(bestTime.why))
    if (tells) add(t(tells.title), ...tells.lines.map(t), why(tells.why))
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
  if (report.notes) {
    heading(HEADINGS.note)
    add(...report.notes.items.map(note), why(report.notes.why))
  }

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
    heading(crush ? HEADINGS.datesCrush : HEADINGS.dates)
    if (dates.none) add(t(dates.none))
    group(dates.good)
    dates.days?.forEach((day) =>
      add(`${t(day.label)} (${t(day.mark)}). ${t(day.text)}`, why(day.why))
    )
    group(dates.months)
    if (dates.together) add(t(dates.together.text))
  }
  if (report.closing) add(t(report.closing))

  const { picture, messages, basis } = report
  heading(HEADINGS.picture)
  add(...[picture.names, picture.pairName, picture.line, picture.why].map(t))
  if (picture.argument) add(`${t(picture.argument.says)} / ${t(picture.argument.hears)}`)
  heading(HEADINGS.messages)
  add(
    ...Object.entries(messages).flatMap(([part, text]) => (text ? [`${part}: ${t(text)}`] : [])),
    t(crush ? COUPLE_NOTICES.linkCrush : COUPLE_NOTICES.link)
  )
  if (report.ask) add(t(HEADINGS.ask), t(report.ask))
  heading(HEADINGS.basis)
  add(t(basis.method))
  add(`${t(basis.pictures!)} ${t(report.pairName.odds.text)}`)
  for (const { text } of basis.leftOut) add(t(text))
  if (basis.dayNote) add(t(basis.dayNote))
  if (basis.ageNote) add(t(basis.ageNote))
  add(...basis.ourRules.map((rule) => `- ${t(rule)}`))
  add(t(basis.promise))
  return `${out.join('\n').trim()}\n`
}
