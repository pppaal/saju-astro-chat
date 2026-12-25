/**
 * 긴 메모(mustTell/long)의 자미두수 — 주제마다 그 주제의 궁 하나, 지금 10년과 다음 10년, 올해와 내년(또는 물은 해),
 * 어느 기간의 유월들. 엔진이 준 것을 그대로 적고 판단은 없다. 명반이 없으면(시간 모름, 사주만, 점성만, 짧은 메모)
 * 사실도 없다. 순수.
 */
import type { Fact, TellPerson } from '@/lib/destiny/mustTell/facts'
import type { TopicKey } from '@/lib/destiny/mustTell/text'
import { L } from '@/lib/destiny/rawTables/words'
import {
  birthChanges,
  decadeAges,
  gainAndSnag,
  mainStars,
  palaceHead,
  palaceName,
  starName,
  ziweiDecades,
  ziweiMonthsIn,
} from '@/lib/destiny/rawTables/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { ziweiYear, ziweiYearAt } from '@/lib/ziwei'

/** 주제마다의 궁. */
const PALACE_OF: Partial<Record<TopicKey, string>> = {
  nature: 'life',
  both: 'life',
  inner: 'fortune',
  resting: 'fortune',
  talent: 'career',
  atWork: 'career',
  learning: 'career',
  money: 'wealth',
  love: 'spouse',
  marriageSeat: 'spouse',
  partnerSeat: 'spouse',
  people: 'friends',
  friends: 'friends',
  home: 'property',
  place: 'property',
  // 두 사람의 '함께 사는 집과 돈'.
  shared: 'property',
  far: 'travel',
  giving: 'parents',
}

export function ziweiFacts(
  { ziwei: chart, name, view: { person, today, who } }: TellPerson,
  lang: SheetLang
) {
  const { love } = who
  const fact = (key: string, text: string): Fact => ({
    order: 0,
    key: `${name} ziwei:${key}`,
    text,
  })
  const changesIn = (xs: readonly string[]) => (xs.length ? ` (${xs.join(', ')})` : '')

  /** '관록궁: 丁酉(정유) 염정·탐랑 (타고난 화록 염정)'. 주성이 없으면 맞은편 궁의 것. */
  function palace(id: string): Fact | null {
    const p = chart?.palaces.find((x) => x.id === id)
    if (!chart || !p) return null
    const names = (x: typeof p) =>
      mainStars(x)
        .map((s) => starName(s, lang))
        .join(L(lang, ' and ', '·'))
    const across = p.borrowed && chart.palaces.find((x) => x.id === p.borrowed!.from.id)
    const main =
      names(p) ||
      (across
        ? L(
            lang,
            `no main star, opposite ${palaceName(across, lang, love)} ${names(across)}`,
            `주성 없음, 맞은편 ${palaceName(across, lang, love)} ${names(across)}`
          )
        : L(lang, 'no main star', '주성 없음'))
    const body = p.isBodyPalace ? L(lang, ', body palace too', ', 신궁도 여기') : ''
    const own = birthChanges(p, lang).map((x) => L(lang, `at birth ${x}`, `타고난 ${x}`))
    return fact(`palace:${id}`, `${palaceHead(p, lang, love)} ${main}${body}${changesIn(own)}`)
  }

  const decades = chart ? ziweiDecades(chart, person) : []
  const thisYear = chart ? ziweiYearAt(chart, today).lunarYear : 0
  const at = decades.findIndex(
    ({ decade: { lunarYears: y } }) => y.from <= thisYear && thisYear <= y.to
  )
  function decade(i: 0 | 1): Fact | null {
    const d = at < 0 ? undefined : decades[at + i]
    if (!d) return null
    const { from, through } = decadeAges(d, person)
    const seat = `${palaceName(d.natalPalace, lang, love)}${changesIn(gainAndSnag(d, lang, love))}`
    const which = i ? L(lang, 'next period', '다음 대한') : L(lang, 'period now', '지금 대한')
    return fact(
      `decade:${from}`,
      L(
        lang,
        `${which} ages ${from}~${through} in the ${seat}`,
        `${which} ${from}~${through}세 ${seat}`
      )
    )
  }
  function year(y: number): Fact | null {
    if (!chart || y < chart.birth.lunar.year) return null
    const l = ziweiYear(chart, y)
    const seat = `${palaceName(l.natalPalace, lang, love)}${changesIn(gainAndSnag(l, lang, love))}`
    return fact(`year:${y}`, L(lang, `lunar year ${y} in the ${seat}`, `유년 ${y}년 ${seat}`))
  }
  /** 이 동안에 걸친 유월들 — 달력의 한 달에 음력 두 달이 걸친다. */
  const months = (from: string, through: string): string[] =>
    chart
      ? ziweiMonthsIn(chart, from, through).map((m) => {
          const seat = `${palaceName(m.natalPalace, lang, love)}${changesIn(gainAndSnag(m, lang, love))}`
          return `${m.dates.from}~${m.dates.to} ${seat}`
        })
      : []
  /** 타고난 화록과 화기가 있는 궁. */
  const changes = (): Array<Fact | null> =>
    ['lu', 'ji'].map((id) => {
      const p = chart?.palaces.find((x) => x.stars.some((s) => s.transformation?.id === id))
      const n = p?.stars
        .filter((s) => s.transformation)
        .findIndex((s) => s.transformation!.id === id)
      return p
        ? fact(
            `change:${id}`,
            `${birthChanges(p, lang)[n!]}${L(lang, ' in the ', ' ')}${palaceName(p, lang, love)}`
          )
        : null
    })

  /** 주제 하나에 붙는 사실들 — 궁, 10년과 해, 물은 해. */
  function of(topic: TopicKey, years: readonly number[]): Array<Fact | null> {
    if (!chart) return []
    if (/^\d{4}$/.test(topic)) return [year(Number(topic))]
    if (topic === 'changes') return changes()
    if (topic === 'cycle' || topic === 'cycles')
      return [
        decade(0),
        ...(topic === 'cycles' ? [decade(1)] : []),
        ...(years.length ? years.slice(0, 2) : [thisYear, thisYear + 1]).map(year),
      ]
    const id = PALACE_OF[topic]
    return id ? [palace(id)] : []
  }
  return { of, months }
}
