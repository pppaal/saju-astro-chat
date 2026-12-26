/**
 * 긴 메모(long.ts)의 작은 일 — 답장, 전화, 사과, 물어보기. 며칠 안에 할 일인데 때를 달로만 적으면 답이 '힘든 달이니 두 주 뒤에'
 * 라고 한다. 앞으로 열흘의 일진에서 가장 나은 날과 피할 날을 까닭과 함께 하나씩 고른다. 순수.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { addDaysYmd, weekdayOf } from '@/lib/destiny/fullDate'
import { isJoining, meetingRank, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { meant, meetingPlain } from '@/lib/destiny/mustTell/plain'
import { both, topicName } from '@/lib/destiny/mustTell/text'
import { nameOf } from '@/lib/destiny/mustTell/times'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { L, pillarName, relationName } from '@/lib/destiny/rawTables/words'
import type { SheetLang } from '@/lib/destiny/sheetWords'

const DAYS = 10
/** 연락이 묻히거나 부담이 되는 날들 — 다른 날이 있으면 고르지 않는다. */
export const HOLIDAYS: ReadonlySet<string> = new Set(['12-24', '12-25', '12-31', '01-01'])

/** 하루의 셈 — 일주와의 합은 더하고 나머지는 뺀다. */
function dayOf(people: readonly TellPerson[], ymd: string, lang: SheetLang) {
  const { stem, branch } = dayPillarOf(ymd)
  const met = people.flatMap((p) =>
    p.view.saju
      ? periodRelations(p.view.saju.natal, stem, branch)
          .filter((r) => r.natalPillar === 'day' && r.kind !== '공망')
          .sort((a, b) => meetingRank(a.kind) - meetingRank(b.kind))
          .map((r) => {
            const plain = nameOf(p) + meetingPlain(r.kind, 'day', lang)
            const name = `${pillarName('day', lang)} ${r.natalChar} ${relationName(r.kind, lang)}`
            return { joins: isJoining(r.kind), plain, text: meant(plain, name, lang) }
          })
      : []
  )
  // 일간과 일지가 함께 합하면 셈은 둘이지만 말은 하나다.
  const [plus, minus] = [true, false].map((x) => met.filter((m) => m.joins === x))
  return { ymd, plus, minus, result: plus.length - minus.length }
}

/** 작은 일의 줄 — 사주를 보지 않으면 없다. */
export function smallStep(people: readonly TellPerson[], lang: SheetLang): Array<[string, string]> {
  if (!people.some((p) => p.view.saju)) return []
  const { today } = people[0].view
  const days = Array.from({ length: DAYS }, (_, i) => dayOf(people, addDaysYmd(today, i + 1), lang))
  const open = days.filter((d) => !HOLIDAYS.has(d.ymd.slice(5)))
  const best = [...open].sort((a, b) => b.result - a.result || a.ymd.localeCompare(b.ymd))[0]
  const worst = [...open].sort((a, b) => a.result - b.result || a.ymd.localeCompare(b.ymd))[0]
  const name = ({ ymd }: { ymd: string }) =>
    `${ymd}${L(lang, ` ${weekdayOf(ymd, lang)}`, `(${weekdayOf(ymd, lang)})`)}`
  const why = (xs: ReadonlyArray<{ plain: string; text: string }>) =>
    both(
      xs
        .filter((x, i) => xs.findIndex((y) => y.plain === x.plain) === i)
        .slice(0, 2)
        .map((x) => x.text),
      lang
    )
  const reason = why(best.plus) || L(lang, 'nothing against it', '걸리는 것이 없음')
  return [
    [
      topicName('smallStep', lang),
      [
        `${L(lang, 'best day in the next ten', '앞으로 열흘 가운데 가장 나은 날')} ${name(best)}, ${reason}`,
        worst.result < 0
          ? `${L(lang, 'day to skip', '피할 날')} ${name(worst)}, ${why(worst.minus)}`
          : '',
        L(
          lang,
          'a hard month is a reason to put off big decisions, not a reply',
          '힘든 달은 큰 결정을 미룰 까닭이지 답장을 미룰 까닭이 아님'
        ),
      ]
        .filter(Boolean)
        .join(' / '),
    ],
  ]
}
