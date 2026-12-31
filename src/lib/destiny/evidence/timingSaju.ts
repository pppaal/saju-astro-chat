/**
 * 시기 색인의 사주 — 대운, 세운(입춘부터), 월운(절기부터)의 간지가 원국과, 또 서로 만나는 것. 관계는 엔진의 것 그대로다
 * (periodRelations · detectLuckRelationsAll). 합은 만남만 말한다: 합화 조건은 보지 않는다(머리에 적는다).
 */
import { yearWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { kindsBetween, sameName, type Pair } from '@/lib/destiny/evidence/saju/meetings'
import type { TimingFact, TimingSpan } from '@/lib/destiny/evidence/timingFacts'
import { periodRelations } from '@/lib/destiny/periodFacts'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { L, NONE, pillarName, relationName, tenGodName } from '@/lib/destiny/rawTables/words'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { mainStem, type SheetLang } from '@/lib/destiny/sheetWords'
import { BRANCH_HANGUL, BRANCH_NAMES, STEM_HANGUL, STEM_NAMES } from '@/lib/saju/constants'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'

/** 한국어는 읽는 소리만('갑오'), 영어는 표와 같은 글자('甲午'). */
const pairWord = ({ stem, branch }: Pair, lang: SheetLang): string =>
  L(
    lang,
    `${stem}${branch}`,
    `${STEM_HANGUL[STEM_NAMES.indexOf(stem)]}${BRANCH_HANGUL[BRANCH_NAMES.indexOf(branch)]}`
  )
const isStem = (kind: LuckRelationKind) => kind === '천간합' || kind === '천간충'

/** 원국과 만나는 것 — 같은 관계는 자리를 묶는다('연간 합, 일·시지 육합·파'). 없으면 '-', 공망은 글자의 일이라 끝에. */
function withNatal({ view }: RawPerson, { stem, branch }: Pair, lang: SheetLang): string {
  const at = new Map<string, Set<string>>()
  const add = (key: string, name: string) => at.set(key, (at.get(key) ?? new Set()).add(name))
  const rels = periodRelations(view.saju!.natal, stem, branch)
  for (const { kind, natalPillar } of rels.filter((r) => r.kind !== '공망')) {
    const side = isStem(kind) ? L(lang, ' stem', '간') : L(lang, ' branch', '지')
    add(`${pillarName(natalPillar, lang)}|${side}`, relationName(kind, lang))
  }
  const by = new Map<string, string[]>()
  for (const [key, names] of at) {
    const [place, side] = key.split('|')
    const met = `${side} ${[...names].join('·')}`
    by.set(met, [...(by.get(met) ?? []), place])
  }
  const isVoid = rels.some((r) => r.kind === '공망')
  return (
    [
      ...[...by].map(([met, places]) => `${places.join('·')}${met}`),
      ...(isVoid ? [relationName('공망', lang)] : []),
    ].join(', ') || NONE
  )
}

/** 두 때의 간지끼리에서 적지 않는 것 — 원진은 '세운과 월운' 표에도 없고, 복음은 따로 적는다. */
const NOT_BETWEEN: readonly string[] = ['동일천간', '동일지지', '복음', '반음', '원진']

/** 두 때의 간지끼리 — '천간 합, 지지 충'. 만나지 않으면 ''. 두 글자뿐이라 셋이 모이는 합은 여기 없다. */
export function between(a: Pair, b: Pair, lang: SheetLang): string {
  const all = kindsBetween(a, b)
  const kinds = [...all].filter((k) => !NOT_BETWEEN.includes(k))
  const side = (name: string, own: LuckRelationKind[]) =>
    own.length ? [`${name} ${own.map((k) => relationName(k, lang)).join('·')}`] : []
  return [
    ...(all.has('복음') ? [sameName(lang)] : []),
    ...side(L(lang, 'stem', '천간'), kinds.filter(isStem)),
    ...side(
      L(lang, 'branch', '지지'),
      kinds.filter((k) => !isStem(k))
    ),
  ].join(', ')
}

/** '정미 비견/식신: 월간 합, 일지 반합; 대운 병신: 지지 해' — 끝은 함께 가는 다른 때의 간지와 만나는 것. */
function pairText(
  raw: RawPerson,
  pair: Pair,
  others: ReadonlyArray<readonly [name: string, pair: Pair]>,
  lang: SheetLang
): string {
  const god = (s: string) => tenGodName(sibsinOf(raw.view.saju!.natal.dayStem, s), lang)
  const met = others.flatMap(([name, other]) => {
    const rels = between(pair, other, lang)
    return rels ? [`${name}: ${rels}`] : []
  })
  return `${pairWord(pair, lang)} ${god(pair.stem)}/${god(mainStem(pair.branch))}: ${[
    withNatal(raw, pair, lang),
    ...met,
  ].join('; ')}`
}

export function sajuTiming(
  raw: RawPerson,
  { since, last }: TimingSpan,
  lang: SheetLang
): TimingFact[] {
  const { view, timeZone, months, second } = raw
  if (!view.saju || !months.length) return []
  const inSpan = (x: { from: string; through: string }) => x.through >= since && x.from <= last
  const dated = <T extends PeriodWindow>(w: T) => ({ ...w, from: w.startDate, through: w.endDate })
  // 월운과 같은 시계로 센다 — 두 사람이면 태어난 곳이 달라도 새해가 인월과 같은 날에 온다.
  const years = yearWindows({ start: since, end: last }, timeZone).map(dated).filter(inSpan)
  const cycles = view.person.sex ? (view.map?.cycles ?? []).filter(inSpan) : []
  const cycleText = (c: Pair) =>
    [L(lang, `cycle ${pairWord(c, lang)}`, `대운 ${pairWord(c, lang)}`), c] as const
  return [
    ...cycles.map(({ from, through, ...c }) => ({
      from,
      through,
      cell: 'long' as const,
      text: `${L(lang, 'ten-year cycle', '대운')} ${pairText(raw, c, [], lang)}`,
    })),
    ...years.map(({ from, through, ...y }) => ({
      from,
      through,
      cell: 'long' as const,
      text: `${L(lang, 'year', '세운')} ${pairText(
        raw,
        y,
        cycles.filter((c) => c.from <= through && c.through >= from).map(cycleText),
        lang
      )}`,
    })),
    ...months
      .map(dated)
      .filter(inSpan)
      .map(({ from, through, ...w }) => {
        // 달과 해가 만나는 것은 달력의 일이라 두 사람에게 같다 — 앞사람의 색인에만 적는다.
        const year = second ? undefined : years.find((y) => y.sajuYear === w.sajuYear)
        // 1월은 앞 해의 세운에 든다 — 어느 해의 세운인지 간지로 적는다.
        const name = year && L(lang, `year ${pairWord(year, lang)}`, `세운 ${pairWord(year, lang)}`)
        return {
          from,
          through,
          cell: 'saju' as const,
          text: pairText(raw, w, year && name ? [[name, year]] : [], lang),
        }
      }),
  ]
}
