/** Every text of a finished report, with the part it stands in. */
import type {
  Bi,
  CoupleReport,
  InShort,
  InShortLine,
  SharedDates,
  Why,
} from '@/lib/compatibility/coupleReport/types'

export interface ReportText {
  part: string
  text: Bi
}

const whyOf = (part: string, why: Why): ReportText[] => [
  { part: `${part}.why`, text: why.text },
  ...(why.odds ? [{ part: `${part}.odds`, text: why.odds.text }] : []),
  ...(why.how ? [{ part: `${part}.how`, text: why.how }] : []),
]

/** The pull, what is easy and what takes work, as far as the page has them. */
export const linesOf = ({ pull, easy, work }: InShort): InShortLine[] =>
  [pull, easy, work].filter((line) => line !== null)

/**
 * What the visitor reads from top to bottom, without buttons, messages and the folded part. Of the
 * two texts to send the visitor sees one, `both` gives the other one too.
 */
export function bodyOf(report: CoupleReport, reader: 'visitor' | 'both' = 'visitor'): ReportText[] {
  const { lead, pairName, inShort, pulls, week, argument, misread, gives, notes } = report
  return [
    { part: 'pairName', text: pairName.text },
    { part: 'lead', text: lead.text },
    ...whyOf('lead', lead.why),
    ...(report.underLead ? [{ part: 'underLead', text: report.underLead }] : []),
    ...report.alsoRare.flatMap(({ text, why }) => [
      { part: 'alsoRare', text },
      ...whyOf('alsoRare', why),
    ]),
    ...(inShort
      ? [
          ...linesOf(inShort).flatMap(({ title, text, why }) => [
            { part: 'inShort.title', text: title },
            { part: 'inShort', text },
            ...whyOf('inShort', why),
          ]),
        ]
      : []),
    ...(pulls ?? []).flatMap(({ who, gets, missing, keeps, why, note }) => [
      ...(gets ? [{ part: 'pulls.gets', text: gets.text }] : []),
      ...(missing ? [{ part: 'pulls.missing', text: missing }] : []),
      { part: 'pulls.keeps', text: keeps.text },
      ...whyOf('pulls', why),
      ...(reader === 'both' || who !== report.you ? [{ part: 'pulls.note', text: note }] : []),
    ]),
    ...week.flatMap(({ topic, title, text, why }) => [
      { part: `week.${topic}.title`, text: title },
      { part: `week.${topic}`, text },
      ...whyOf(`week.${topic}`, why),
    ]),
    ...(argument
      ? [
          { part: 'argument.title', text: argument.title },
          { part: 'argument.starts', text: argument.starts.text },
          ...whyOf('argument.starts', argument.starts.why),
          ...argument.turns.flatMap(({ says, hears }) => [
            { part: 'argument.says', text: says },
            { part: 'argument.hears', text: hears },
          ]),
          ...argument.ends.map(({ say }) => ({ part: 'argument.ends', text: say })),
          ...(argument.tells
            ? [
                { part: 'argument.tells.title', text: argument.tells.title },
                ...argument.tells.lines.map((text) => ({ part: 'argument.tells', text })),
                ...whyOf('argument.tells', argument.tells.why),
              ]
            : []),
          { part: 'argument.bestTime', text: argument.bestTime.text },
          ...whyOf('argument.bestTime', argument.bestTime.why),
        ]
      : []),
    ...(misread
      ? [
          { part: 'misread.title', text: misread.title },
          { part: 'misread', text: misread.line.text },
          ...whyOf('misread', misread.line.why),
        ]
      : []),
    ...(gives ?? []).flatMap(({ text, why }) => [{ part: 'gives', text }, ...whyOf('gives', why)]),
    ...(notes
      ? [
          ...notes.items
            .filter(({ from }) => reader === 'both' || from === report.you)
            .flatMap(({ text, tease }) => [
              { part: 'notes', text },
              ...(tease ? [{ part: 'notes.tease', text: tease }] : []),
            ]),
          ...whyOf('notes', notes.why),
        ]
      : []),
    ...(report.closing ? [{ part: 'closing', text: report.closing }] : []),
    ...(report.dates ? datesOf(report.dates) : []),
  ]
}

export function datesOf(dates: SharedDates): ReportText[] {
  return [
    ...(dates.days ?? []).flatMap(({ label, mark, text, why }) => [
      { part: 'dates.label', text: label },
      { part: 'dates.mark.label', text: mark },
      { part: 'dates', text },
      ...whyOf('dates', why),
    ]),
    ...[dates.good, dates.months].flatMap((group) =>
      group
        ? [
            { part: 'dates.title', text: group.title },
            ...group.items.flatMap(({ label, text }) => [
              { part: 'dates.label', text: label },
              { part: 'dates', text },
            ]),
            ...whyOf('dates', group.why),
          ]
        : []
    ),
    ...(dates.none ? [{ part: 'dates.none', text: dates.none }] : []),
    ...(dates.together ? [{ part: 'dates.together', text: dates.together.text }] : []),
  ]
}

/** Buttons, messages, the picture and the folded part. */
export function restOf(report: CoupleReport): ReportText[] {
  const { picture, messages, ask, basis } = report
  return [
    { part: 'picture.names', text: picture.names },
    { part: 'picture.pairName', text: picture.pairName },
    { part: 'picture.line', text: picture.line },
    { part: 'picture.why', text: picture.why },
    ...Object.entries(messages).flatMap(([name, text]) =>
      text ? [{ part: `messages.${name}`, text: text as Bi }] : []
    ),
    ...(ask ? [{ part: 'ask', text: ask }] : []),
    { part: 'basis.method', text: basis.method },
    { part: 'basis.pictures', text: basis.pictures! },
    { part: 'basis.pictures.odds', text: report.pairName.odds.text },
    ...basis.leftOut.map(({ text }) => ({ part: 'basis.leftOut', text })),
    ...basis.ourRules.map((text) => ({ part: 'basis.ourRules', text })),
    ...(basis.dayNote ? [{ part: 'basis.dayNote', text: basis.dayNote }] : []),
    ...(basis.ageNote ? [{ part: 'basis.ageNote', text: basis.ageNote }] : []),
    { part: 'basis.promise', text: basis.promise },
  ]
}

export const allOf = (report: CoupleReport) => [...bodyOf(report, 'both'), ...restOf(report)]

export const words = (text: string) =>
  text.split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word)).length

/** Two for: He says, “A?” Then B. One for: She says, “A?” and goes. */
export const sentences = (text: string) =>
  text
    .split(/(?<=[.?!][”’)]?)\s+(?![a-z])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
