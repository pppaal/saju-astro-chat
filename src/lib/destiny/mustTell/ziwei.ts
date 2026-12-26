/**
 * 긴 메모(mustTell/long)의 자미두수 — 주제마다 그 주제의 궁과 그 안의 별이 얼마나 밝은지, 지금 10년과 그 뒤의 10년들,
 * 올해와 내년(또는 물은 해), 어느 기간의 유월들. 엔진이 준 이름 앞에 그 뜻을 쉬운 말로 적는다(plain.ts). 명반이 없으면(시간 모름, 사주만, 점성만, 짧은 메모)
 * 사실도 없다. 순수.
 */
import type { Fact, TellPerson } from '@/lib/destiny/mustTell/facts'
import { changePlain, meant, snagPlain } from '@/lib/destiny/mustTell/plain'
import { both, type TopicKey } from '@/lib/destiny/mustTell/text'
import { L } from '@/lib/destiny/rawTables/words'
import {
  birthChanges,
  changeName,
  decadeAges,
  gainAndSnag,
  hasZiweiYear,
  mainStars,
  palaceHead,
  palaceName,
  starName,
  ziweiDecades,
  ziweiMonthsIn,
} from '@/lib/destiny/rawTables/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { ziweiYear, ziweiYearAt, type ZiweiLayer, type ZiweiPalace } from '@/lib/ziwei'

/** 주제마다의 궁 — 하나나 둘. */
const PALACE_OF: Partial<Record<TopicKey, string | readonly string[]>> = {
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
  helpers: ['friends', 'siblings'],
  backing: ['spouse', 'fortune'],
  keeping: 'property',
  customers: 'travel',
}

/** 밝기의 일곱 단계를 쉬운 말로 — 이름만 적으면('왕', 'Settled') 어느 쪽이 밝은지 거꾸로 읽는다. */
const BRIGHT: Readonly<Record<string, readonly [en: string, ko: string]>> = {
  miao: ['very bright', '아주 밝음'],
  wang: ['very bright', '아주 밝음'],
  dedi: ['bright', '밝음'],
  liyi: ['bright', '밝음'],
  pinghe: ['middling', '보통'],
  budedi: ['dim', '흐림'],
  xiandi: ['very dim', '아주 흐림'],
}

/** 어느 때의 화록이나 화기 하나 — 들어가는 타고난 궁의 id 와 글. */
export interface ZiweiChange {
  id: 'lu' | 'ji'
  star: string
  palace: string
  text: string
  /** 어디에서인지 뺀 글 — '서류에 빠진 것이나 실수가 생김(화기 문창)'. 화기에만. */
  bare?: string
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
  /** '집이나 가게 자리에서 돈 문제로 막힘(화기 무곡 전택궁)' — 뜻이 먼저, 이름은 뒤에. */
  const changesOf = (l: ZiweiLayer): ZiweiChange[] => {
    const names = gainAndSnag(l, lang, love)
    return l.transformations
      .filter((t) => t.transformation.id === 'lu' || t.transformation.id === 'ji')
      .map((t, i) => {
        const id = t.transformation.id as 'lu' | 'ji'
        const plain = changePlain({ id, star: t.star.id, palace: t.palace.id }, lang, love)
        return {
          id,
          star: t.star.id,
          palace: t.palace.id,
          text: meant(plain, names[i], lang),
          ...(id === 'ji'
            ? {
                bare: meant(
                  snagPlain(t.star.id, lang),
                  `${changeName(t.transformation, lang).split(' ')[0]} ${starName(t.star, lang)}`,
                  lang
                ),
              }
            : {}),
        }
      })
  }
  /** 그때가 놓이는 궁과, 그때의 화록과 화기. */
  const seatOf = (l: ZiweiLayer): string => {
    const changes = changesOf(l).map((x) => x.text)
    const seat = palaceName(l.natalPalace, lang, love)
    return changes.length ? `${seat}: ${both(changes, lang)}` : seat
  }

  /** '관록궁: 丁酉(정유) 염정(보통)·탐랑(보통) (타고난 화록 염정)'. 주성이 없으면 맞은편 궁의 것. */
  function palace(id: string): Fact | null {
    const p = chart?.palaces.find((x) => x.id === id)
    if (!chart || !p) return null
    const names = (x: ZiweiPalace) =>
      mainStars(x)
        .map((s) => {
          const [en, ko] = BRIGHT[s.brightness?.id ?? ''] ?? []
          return `${starName(s, lang)}${en ? L(lang, ` (${en})`, `(${ko})`) : ''}`
        })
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
    const born = p.stars.filter((s) => s.transformation)
    const own = birthChanges(p, lang).map((x, i) => {
      const star = born[i]
      const { id } = star.transformation!
      const name = (y: string) => L(lang, `at birth ${y}`, `타고난 ${y}`)
      if (id !== 'lu' && id !== 'ji') return name(x)
      const chart = `${changeName(star.transformation!, lang).split(' ')[0]} ${starName(star, lang)}`
      return meant(changePlain({ id, star: star.id, palace: p.id }, lang, love), name(chart), lang)
    })
    return fact(
      `palace:${id}`,
      `${palaceHead(p, lang, love)} ${main}${body}${own.length ? ` (${own.join(', ')})` : ''}`
    )
  }

  const decades = chart ? ziweiDecades(chart, person) : []
  const thisYear = chart ? ziweiYearAt(chart, today).lunarYear : 0
  const at = decades.findIndex(
    ({ decade: { lunarYears: y } }) => y.from <= thisYear && thisYear <= y.to
  )
  /** 지금의 것(0), 다음 것(1), 그 뒤의 것들. */
  function decade(i: number): Fact | null {
    const d = at < 0 ? undefined : decades[at + i]
    if (!d) return null
    const { from, through } = decadeAges(d, person)
    const seat = seatOf(d)
    const which =
      i > 1
        ? L(lang, 'period', '대한')
        : i
          ? L(lang, 'next period', '다음 대한')
          : L(lang, 'period now', '지금 대한')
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
    if (!chart || !hasZiweiYear(chart, y)) return null
    const seat = seatOf(ziweiYear(chart, y))
    return fact(`year:${y}`, L(lang, `lunar year ${y} in the ${seat}`, `유년 ${y}년 ${seat}`))
  }
  /** 이 동안에 걸친 유월들 — 달력의 한 달에 음력 두 달이 걸친다. */
  const months = (from: string, through: string): string[] =>
    chart
      ? ziweiMonthsIn(chart, from, through).map((m) => `${m.dates.from}~${m.dates.to} ${seatOf(m)}`)
      : []
  /** 그 음력 해의 화록과 화기. */
  const yearChanges = (y: number): ZiweiChange[] =>
    chart && hasZiweiYear(chart, y) ? changesOf(ziweiYear(chart, y)) : []
  /** 이 동안에 걸친 유월마다의 화록과 화기, 그 유월의 첫날과 끝날. */
  const monthChanges = (from: string, through: string) =>
    chart
      ? ziweiMonthsIn(chart, from, through).flatMap((m) =>
          changesOf(m).map((x) => ({ ...x, from: m.dates.from!, through: m.dates.to! }))
        )
      : []
  /** 다음 10년부터 — 그 나이가 되기 전에 시작하는 것만. 앞의 답에서 말한 다음 10년도 다시 나올 수 있게 열쇠가 다르다. */
  const decadesAhead = (before: number): Fact[] =>
    at < 0
      ? []
      : decades
          .slice(at + 1)
          .filter((d) => decadeAges(d, person).from < before)
          .flatMap((_, i) => {
            const x = decade(i + 1)
            return x ? [{ ...x, key: `ahead:${x.key}` }] : []
          })
  /** 타고난 화록과 화기가 있는 궁. */
  const changes = (): Array<Fact | null> =>
    ['lu', 'ji'].map((id) => {
      const p = chart?.palaces.find((x) => x.stars.some((s) => s.transformation?.id === id))
      const star = p?.stars.find((s) => s.transformation?.id === id)
      if (!p || !star) return null
      const [change] = changeName(star.transformation!, lang).split(' ')
      const name = `${change} ${starName(star, lang)}${L(lang, ' in ', ' ')}${palaceName(p, lang, love)}`
      const plain = changePlain({ id: id as 'lu' | 'ji', star: star.id, palace: p.id }, lang, love)
      return fact(`change:${id}`, meant(plain, name, lang))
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
    return [PALACE_OF[topic] ?? []]
      .flat()
      .filter((id) => love || topic !== 'backing' || id !== 'spouse')
      .map(palace)
  }
  return { of, palace, months, yearChanges, monthChanges, decadesAhead }
}
