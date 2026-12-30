/**
 * 긴 답의 재료(COUNSELOR_FORM=long) — 생활의 모든 부분마다 차트의 사실과 때를 한꺼번에 적는다. 질문은 읽지 않는다:
 * 무엇을 묻는지 알아듣고 거기에 맞는 부분을 고르는 것은 AI 의 일이다(주인 결정, 2026-12-30). 전에는 코드가 질문의
 * 낱말로 종류를 가려 그 주제만 실었는데, 말투가 조금만 달라도 엉뚱한 주제가 실렸다.
 *
 * 때를 고르는 것은 그대로 코드의 일이다. 부분마다 좋은 때와 조심할 때, 세 해의 모든 철이 어느 쪽인지, 그 뒤의 해들이
 * 있어서 AI 가 날짜를 새로 셈하지 않는다. 질문에 따라 달라지지 않으니 첫 블록에 실려 이어 묻는 동안 저장된다.
 * 순수: '지금'은 부르는 쪽에서만 온다.
 */
import { Book, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { countLiveDays } from '@/lib/destiny/mustTell/liveDays'
import {
  detailsText,
  hardAhead,
  longSpan,
  longTimes,
  nearRows,
  nearSeasons,
  nextMonths,
  seasonDetails,
  seasonStandings,
} from '@/lib/destiny/mustTell/longTimes'
import { laterYears } from '@/lib/destiny/mustTell/longYears'
import type { Point } from '@/lib/destiny/mustTell/points'
import { smallStep } from '@/lib/destiny/mustTell/smallStep'
import {
  MENU_HEAD,
  PART_NOTE,
  partName,
  topicName,
  type PartKey,
} from '@/lib/destiny/mustTell/text'
import type { TimesTopic } from '@/lib/destiny/mustTell/times'
import { L } from '@/lib/destiny/rawTables/words'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 생활의 한 부분 — 그 이야기의 사실들과, 때를 세는 주제(없으면 때를 말하지 않는다). */
export interface MenuPart {
  part: PartKey
  points: readonly Point[]
  topic?: TimesTopic
  /** 때를 고르지는 않지만 가까운 한 해에 힘든 달과 날을 적는 주제(다툼). */
  hard?: TimesTopic
}

/** whole = 고를 날까지 다 셌나 — 아니면 저장소가 곧 다시 만든다(sheetStore.ts). */
export interface Menu {
  text: string
  whole: boolean
}

function write(people: readonly TellPerson[], parts: readonly MenuPart[], lang: SheetLang): string {
  const { today } = people[0].view
  const seasons = new Set<string>()
  const line = ([name, text]: readonly [string, string]) => `- ${name}: ${text}`
  const block = (part: PartKey, rows: readonly string[]) => {
    const note = PART_NOTE[part]
    const all = note ? [line([note[0][lang], note[1][lang]]), ...rows] : rows
    return rows.length ? [[`## ${partName(part, lang)}`, ...all].join('\n')] : []
  }
  const blocks = parts.flatMap(({ part, points, topic, hard }) => {
    const book = new Book()
    const facts = points.flatMap(([key, make]) => {
      const text = make(book)
      return text ? [line([topicName(key, lang), text])] : []
    })
    const months = hard && hardAhead(people, hard, lang)
    const rows = [
      ...facts,
      ...(months
        ? [
            line([
              L(lang, 'Difficult dates in the coming year', '가까운 한 해에 부딪히기 쉬운 때'),
              months,
            ]),
          ]
        : []),
      ...(topic ? timesOf(topic, part === 'home') : []),
    ]
    return block(part, rows)
  })
  /** 한 부분의 때 — 고른 때, 가까운 철마다의 까닭, 모든 철이 어느 쪽인지, 그 뒤의 해들. */
  function timesOf(topic: TimesTopic, place: boolean): string[] {
    const matter = { topic, place }
    const times = longTimes(people, matter, { years: [], skip: new Set() }, lang)
    const told = new Set(times.seasons)
    for (const s of [...told, ...nearSeasons(today)]) seasons.add(s)
    const years = new Set(times.seasons.map((s) => Number(s.split('-')[0])))
    return [
      ...times.lines,
      ...nearRows(people, matter, { told, signed: times.signed }, lang),
      [L(lang, 'Every season', '철마다'), seasonStandings(people, topic, times, lang)] as const,
      ...laterYears(people, matter, years, lang).lines,
    ].map(line)
  }
  const soon = [
    ...longSpan(people, nextMonths(today), { topic: 'general', judged: false }, lang).lines,
    ...smallStep(people, lang),
  ].map(line)
  const years = laterYears(people, { topic: 'general' }, new Set(), lang).details
  return [
    detailsText([...seasonDetails(people, seasons, lang), ...years], lang),
    MENU_HEAD[lang],
    ...blocks,
    ...block('soon', soon),
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** 고를 날은 달력에 물어보아야 안다 — 한 번 적어 보아 어느 달인지 알고, 그 달만 센 뒤 다시 적는다. */
export async function writeMenu(...of: Parameters<typeof write>): Promise<Menu> {
  const first = write(...of)
  const { again, whole } = await countLiveDays(of[0])
  return { text: again ? write(...of) : first, whole }
}
