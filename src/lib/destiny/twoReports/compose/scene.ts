/** Screen 2: one evening, played out, and the other days of the year. */
import type { Scene } from '../types'
import { PLACES } from '../text/places'
import { b, dateWords, fill, join } from '../words'
import { placeText, type Frame } from './frame'
import { coupleWords, personWords } from './pick'
import { dayWhys, personWhy, placeWhy } from './reasons'

export function buildScene(x: Frame): Scene | null {
  const { f, main, version } = x
  if (!main || version === 'young' || !f.partner) return null
  const date = main.day.date
  const words =
    version === 'with'
      ? coupleWords(f)
      : (() => {
          const s = personWords(f)
          const scene = PLACES[f.partner.place].scene[main.kind]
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
  const more = (date >= f.context.today ? open : others).map((d) => {
    const weekday = dateWords.weekday(d.day.date)
    const day = dateWords.short(d.day.date)
    return {
      date: d.day.date,
      day: b(`${weekday.en.slice(0, 3)}, ${day.en}`, `${day.ko} ${weekday.ko}`),
      line: d.best
        ? fill(
            b(
              '{line} These are your best weeks of the year, {range}.',
              '{line} 올해 제일 좋은 때({range})예요.'
            ),
            { line: d.row.line, range: dateWords.range(f.windows[d.window]) }
          )
        : d.row.line,
    }
  })

  const whyOf = dayWhys(f)
  const shown = [main, ...x.days.filter((d) => more.some((m) => m.date === d.day.date))]
  const dayParts = shown.map((d) => ({
    about: dateWords.plain(d.day.date),
    why: whyOf(d.day, d.best),
  }))
  return {
    label: fill(b('Picture {date}', '{date:을} 떠올려 보세요'), { date: dateWords.full(date) }),
    headline: words.headline,
    text: words.text,
    say: words.say,
    sign: words.sign,
    date,
    moreTitle: more.length
      ? version === 'with'
        ? b('More good days for the two of you', '둘에게 좋은 날이 더 있어요')
        : b(
            'Nothing planned that day? Make a small plan yourself, or take one of these.',
            '그날 아무 일도 없다면 작은 약속을 직접 만들거나, 이날로 하세요'
          )
      : null,
    more,
    whyTitle:
      version === 'with'
        ? b('Why these days', '왜 이날일까요')
        : b('Why these days, and why this person', '왜 이날이고, 왜 이 사람일까요'),
    whys:
      version === 'with'
        ? dayParts
        : [
            { about: b('The place', '장소'), why: placeWhy(f) },
            { about: b('The person', '사람'), why: personWhy(f) },
            ...dayParts,
          ],
  }
}
