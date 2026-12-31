/**
 * 두 간지가 만나는 관계의 이름과, 셋이 모여 완성되는 합 — 사주 관계 표들이 함께 쓴다.
 *
 * 관계는 엔진의 것 하나(detectLuckRelationsAll: relationTables 의 표)만 읽고 새로 정하지 않는다. 원국 표와 다른 점은
 * 셋뿐이다: 방합의 완성, 같은 간지(복음), 천간과 지지가 함께 충인 것(반음)도 적는다. 합은 만남일 뿐이다 — 화하는지는
 * 여기서 보지 않는다. 원진과 '같은 글자'는 적지 않는다.
 */
import { elementNameOfKo, L, pillarName, relationName } from '@/lib/destiny/rawTables/words'
import type { PeriodNatal } from '@/lib/destiny/periodFacts'
import type { SheetLang, SheetPillar } from '@/lib/destiny/sheetWords'
import { detectLuckRelationsAll, type LuckRelationKind } from '@/lib/saju/currentUnse'
import { DIRECTIONAL_HARMONY, THREE_HARMONY } from '@/lib/saju/relationTables'
import { presentPillars } from '@/lib/saju/stemBranchUtils'

export interface Pair {
  stem: string
  branch: string
}
type TrioKind = '지지삼합' | '지지방합'
export interface Trio {
  kind: TrioKind
  element: string
  members: readonly string[]
}
const trios = (
  kind: TrioKind,
  table: ReadonlyArray<{ element: string; members: readonly string[] }>
): Trio[] => table.map(({ element, members }) => ({ kind, element, members }))
export const TRIOS: readonly Trio[] = [
  ...trios('지지삼합', THREE_HARMONY),
  ...trios('지지방합', DIRECTIONAL_HARMONY),
]
/** '삼합(수)' / 'trine (Water)'. */
export const trioName = ({ kind, element }: Trio, lang: SheetLang): string => {
  const [name, el] = [relationName(kind, lang), elementNameOfKo(element, lang)]
  return L(lang, `${name} (${el})`, `${name}(${el})`)
}

export const natalPairs = (n: PeriodNatal): Array<[SheetPillar, Pair]> =>
  presentPillars<Pair>(n.pillars)

/** 원국의 글자와 새로 온 글자들이 모여야만 완성되는 합 — 새 글자가 하나라도 없으면 완성되지 않는 것만. */
export function completedBy(n: PeriodNatal, added: readonly string[]): Trio[] {
  const own = new Set(natalPairs(n).map(([, p]) => p.branch))
  if (new Set(added).size !== added.length || added.some((b) => own.has(b))) return []
  return TRIOS.filter(
    ({ members }) =>
      added.every((b) => members.includes(b)) &&
      members.every((m) => own.has(m) || added.includes(m)) &&
      members.some((m) => own.has(m))
  )
}
/** '삼합(수, 원국 辰)' / 'trine (Water, with birth 辰)'. */
export function completionText(
  { kind, element, members }: Trio,
  added: readonly string[],
  lang: SheetLang
): string {
  const [name, el] = [relationName(kind, lang), elementNameOfKo(element, lang)]
  const own = members.filter((m) => !added.includes(m)).join('')
  return L(lang, `${name} (${el}, with birth ${own})`, `${name}(${el}, 원국 ${own})`)
}

/** 적는 관계와 차례. 천간의 것은 이름에 천간을 붙인다 — 지지의 충과 갈리게. */
const WRITTEN: readonly LuckRelationKind[] = [
  '천간합',
  '천간충',
  '지지충',
  '지지육합',
  '지지형',
  '지지파',
  '지지해',
  '반합',
]
const kindName = (kind: LuckRelationKind, lang: SheetLang): string =>
  kind.startsWith('천간')
    ? L(lang, `stem ${relationName(kind, lang)}`, kind)
    : relationName(kind, lang)
export const sameName = (lang: SheetLang) => L(lang, 'same pair', '복음')
export const bothClashName = (lang: SheetLang) => L(lang, 'both clash', '반음')

/** 두 간지 사이의 관계 종류 — 원국 셋을 모두 같은 간지로 두면 삼합이 생기지 않는다(compatTiming 과 같은 길). */
export function kindsBetween(a: Pair, b: Pair): ReadonlySet<LuckRelationKind> {
  const rels = detectLuckRelationsAll({ year: b, month: b, day: b }, a.stem, a.branch, {
    includeHour: false,
    includeRepeats: true,
  })
  return new Set(rels.map((r) => r.kind))
}
/** 두 간지의 만남 — ['천간충', '반합']. 반음이면 두 충을 따로 적지 않고, 셋이 완성되면(whole) 반합도 적지 않는다. */
export function meetingNames(a: Pair, b: Pair, lang: SheetLang, whole = false): string[] {
  const kinds = kindsBetween(a, b)
  const [same, both] = [kinds.has('복음'), kinds.has('반음')]
  const names = WRITTEN.filter(
    (k) => kinds.has(k) && !(both && (k === '천간충' || k === '지지충')) && !(whole && k === '반합')
  ).map((k) => kindName(k, lang))
  return [...(same ? [sameName(lang)] : []), ...(both ? [bothClashName(lang)] : []), ...names]
}

/** 원국과의 만남 가운데 대운 · 세운 · 월운 표에 없는 것 — 원국 기둥과 복음 · 반음, 글자 하나로 완성되는 방합. */
export interface NatalExtras {
  same: SheetPillar[]
  both: SheetPillar[]
  seasons: Trio[]
}
export function natalExtras(n: PeriodNatal, pair: Pair): NatalExtras {
  const at = (kind: '복음' | '반음') =>
    natalPairs(n).flatMap(([k, own]) => (kindsBetween(pair, own).has(kind) ? [k] : []))
  return {
    same: at('복음'),
    both: at('반음'),
    seasons: completedBy(n, [pair.branch]).filter((t) => t.kind === '지지방합'),
  }
}
/** '복음(원국 월주)' · '방합(수, 원국 亥子)'. */
export function natalExtraTexts(n: PeriodNatal, pair: Pair, lang: SheetLang): string[] {
  const { same, both, seasons } = natalExtras(n, pair)
  const named = (name: string, ks: readonly SheetPillar[]) => {
    const where = ks.map((k) => pillarName(k, lang)).join('·')
    return ks.length ? [L(lang, `${name} (birth ${where})`, `${name}(원국 ${where}주)`)] : []
  }
  return [
    ...named(sameName(lang), same),
    ...named(bothClashName(lang), both),
    ...seasons.map((t) => completionText(t, [pair.branch], lang)),
  ]
}

/** 두 시기의 만남과, 둘이 함께여야 원국과 완성되는 합. */
export function metTogether(n: PeriodNatal, a: Pair, b: Pair, lang: SheetLang): string[] {
  const added = [a.branch, b.branch]
  const whole = completedBy(n, added)
  return [
    ...meetingNames(
      a,
      b,
      lang,
      whole.some((t) => t.kind === '지지삼합')
    ),
    ...whole.map((t) => completionText(t, added, lang)),
  ]
}
