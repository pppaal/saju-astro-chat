/** What kind of year it is: one sentence, and one line each for love, work and money. */
import type { Bi, Span, YearKind } from '../types'
import { monthOf } from '../facts/dates'
import {
  YEAR_ASK,
  YEAR_KIND,
  YEAR_LIGHT,
  YEAR_LIGHT_NONE,
  YEAR_LOVE,
  YEAR_LOVE_DAYS,
  YEAR_MONEY,
  YEAR_WORK,
} from '../text/year'
import { b, dateWords, fill, join, listBi, monthWord } from '../words'
import type { Frame } from './frame'
import { mostOf, type Reach } from './month'
import { pickOf } from './pick'
import { isLater, kindWhy, yearLink } from './reasons'

/** Months for the free page, dates for the bought one. */
export function buildYearKind(x: Frame, reach: Reach): YearKind {
  const { f, v, version } = x
  const { today, year, minor } = f.context
  const open = <T extends Span>(all: readonly T[]): T[] => all.filter((s) => s.to >= today)
  const month = (s: Span): Bi => monthWord(mostOf(year, s))
  /** Two stretches in one month are one month. */
  const list = (all: readonly Span[], how: (s: Span) => Bi): Bi =>
    listBi([...new Map(all.map(how).map((t) => [t.en, t])).values()])

  const asks = open(v.path.filter((s) => s.rule === 'ask'))
  const holds = open(f.work.hold).filter((h) => !asks.some((a) => month(a).en === month(h).en))
  const values = { good: list(asks, month), bad: list(holds, month) }
  const ask =
    asks.length && holds.length
      ? fill(YEAR_ASK.both, values)
      : asks.length
        ? fill(YEAR_ASK.good, values)
        : holds.length
          ? fill(YEAR_ASK.bad, values)
          : null
  const verdict = YEAR_WORK[f.work.shape.verdict][minor ? 'young' : 'adult']

  const lines: YearKind['lines'] = []
  if (version === 'young') {
    const heavy = (f.heavy?.weeks ?? []).filter((w) => w.to >= today)
    lines.push(
      { name: b('School', '학교'), text: verdict },
      ...(ask ? [{ name: b('Ask', '부탁'), text: ask }] : []),
      {
        name: b('Easy', '쉬어 갈 때'),
        text: heavy.length
          ? fill(YEAR_LIGHT, {
              when: listBi(
                heavy.map((w) =>
                  reach === 'day' ? dateWords.plain(w.date) : monthWord(monthOf(w.date))
                )
              ),
            })
          : YEAR_LIGHT_NONE,
      }
    )
  } else {
    const days = x.days.filter((d) => d.day.date >= today)
    const ease = YEAR_LOVE[yearLink(f)]?.[version] ?? null
    const when = days.length
      ? fill(YEAR_LOVE_DAYS[version], {
          when: listBi(
            days.map((d) =>
              reach === 'day' ? dateWords.plain(d.day.date) : monthWord(monthOf(d.day.date))
            )
          ),
        })
      : null
    if (ease || when) lines.push({ name: b('Love', '사랑'), text: join(ease, when) })
    lines.push({
      name: isLater(f) ? b('What you do', '하는 일') : b('Work', '일'),
      text: join(verdict, ask),
    })
    const money = f.money
    if (money) {
      const good = open(money.good)
      const careful = money.careful && money.careful.to >= today ? money.careful : null
      const text = join(
        good.length ? fill(YEAR_MONEY.good, { when: list(good, month) }) : null,
        careful ? fill(YEAR_MONEY.careful, { when: month(careful) }) : null
      )
      if (text.en) lines.push({ name: b('Money', '돈'), text })
    }
  }
  return {
    headline: fill(YEAR_KIND[f.year.role][pickOf(f, 'yearKind', 2)], {
      year: b(String(year), String(year)),
    }),
    lines,
    // Without a day the first screen has told how the two animals get along.
    why: kindWhy(f, version, !x.main),
  }
}
