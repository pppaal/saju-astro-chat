/** Screen 2: one evening, played out, and the other days of the year. */
import type { Bi, Scene } from '../types'
import { spanDays } from '../facts/dates'
import { b, dateWords, fill, join } from '../words'
import { maybeOf, placeText, type Frame, type PickedDay } from './frame'
import { coupleWords, personWords } from './pick'
import { personWhy, placeOf, placeWhy } from './reasons'

export function buildScene(x: Frame): Scene | null {
  const { f, main, version } = x
  if (!main || version === 'young' || !f.partner) return null
  const date = main.day.date
  const words =
    version === 'with'
      ? coupleWords(f)
      : (() => {
          const s = personWords(f)
          const scene = placeOf(f).scene[main.kind]
          return {
            headline: scene.headline,
            text: join(placeText(x, scene.text, date), s.enter, s.cue),
            say: s.say,
            sign: s.sign,
          }
        })()

  const others = x.days.filter((d) => d !== main)
  // Days that are over are not offered as "other days" while later ones are still open.
  const open = others.filter((d) => d.day.date >= f.context.today)
  const shown = date >= f.context.today ? open : others
  const more = shown.map((d) => {
    const weekday = dateWords.weekday(d.day.date)
    const day = dateWords.short(d.day.date)
    return {
      date: d.day.date,
      day: b(`${weekday.en.slice(0, 3)}, ${day.en}`, `${day.ko} ${weekday.ko}`),
      line: join(d.row.line, maybeOf(x, d)),
    }
  })

  return {
    label: fill(b('Picture {date}', '{date:을} 떠올려 보세요'), { date: dateWords.full(date) }),
    headline: words.headline,
    text: words.text,
    say: words.say,
    sign: words.sign,
    date,
    moreTitle: more.length
      ? fill(
          version === 'with'
            ? more.length > 1
              ? b('Two more good days for the two of you:', '둘에게 좋은 날이 이틀 더 있어요')
              : b('One more good day for the two of you:', '둘에게 좋은 날이 하루 더 있어요')
            : more.length > 1
              ? b(
                  "Can't make it on {day}? Two more good days:",
                  '{day}에 안 되면, 좋은 날이 이틀 더 있어요'
                )
              : b(
                  "Can't make it on {day}? One more good day:",
                  '{day}에 안 되면, 좋은 날이 하루 더 있어요'
                ),
          { day: dateWords.plain(date) }
        )
      : null,
    more,
    whyTitle:
      version === 'with'
        ? b('Why the other days', '다른 날은 왜일까요')
        : b('Why this place, and why this person', '왜 이곳이고, 왜 이 사람일까요'),
    whys: [
      ...(version === 'with'
        ? []
        : [
            { about: b('The place', '장소'), why: placeWhy(f) },
            { about: b('The person', '사람'), why: personWhy(f) },
          ]),
      ...shown.map((d) => ({ about: dateWords.plain(d.day.date), why: x.dayWhy(d.day) })),
    ],
  }
}
