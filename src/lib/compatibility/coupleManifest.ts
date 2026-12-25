/**
 * 두 사람 상담의 표 목록 — 저마다의 표(rawTables/manifest)를 두 사람의 범위로 두 번, 그리고 두 사람 사이의 표.
 * 목록과 맞춰 보는 일은 같은 rawTables/check 가 한다. 관계와 만 18세는 표의 낱말만 바꾸고 어떤 표가 있는지는 바꾸지
 * 않는다.
 */
import { coupleOptions } from '@/lib/compatibility/coupleRawTables'
import { NAME, zoneOf, type CoupleInput, type CoupleOptions } from '@/lib/compatibility/coupleSheet'
import { ymdInTz } from '@/lib/destiny/fullDate'
import {
  bornRow,
  CHART_BODIES,
  isHoused,
  legendNeed,
  listed,
  ownNeeds,
  pillarsOf,
  todayNeed,
  unknownRows,
  type RowNeed,
  type TableNeed,
} from '@/lib/destiny/rawTables/manifest'
import { bodyName, L, pillarName } from '@/lib/destiny/rawTables/words'
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'

export function coupleNeeds(
  input: CoupleInput,
  opts: CoupleOptions & { lang: SheetLang }
): TableNeed[] {
  const { lang, sources, now } = opts
  const people = [
    ['A', input.a],
    ['B', input.b],
  ] as const
  const own = { ...coupleOptions(input, opts), lang }
  const { A, B } = NAME
  const table = listed(lang)
  /** 상대의 기둥이 나의 일간에게 무엇인가 — 기둥마다 하나. */
  const gods = (me: string, other: string, theirs: SheetPerson, of: 'A' | 'B'): RowNeed => ({
    starts: L(lang, `${other}'s pillars for ${me}'s Day Master `, `${me}의 일간 `),
    has: pillarsOf(theirs).map((k) => `${pillarName(k, lang)} `),
    of,
    label: L(lang, `${other}'s pillars for ${me}`, `${me}의 일간에게 ${other}의 기둥`),
  })
  /** 손님의 행성이 주인의 어느 하우스에 드는가 — 태어난 시간을 모르는 손님의 달은 자리가 범위라 없다. */
  const guests = (guest: string, host: string, p: SheetPerson): RowNeed => {
    const label = L(
      lang,
      `${guest}'s planets in ${host}'s houses`,
      `${guest}의 행성이 드는 ${host}의 하우스`
    )
    const bodies = CHART_BODIES.filter((b) => b !== 'Moon' || !p.birthTimeUnknown)
    return { starts: `${label}: `, has: bodies.map((b) => `${bodyName(b, lang)} `), label }
  }
  return [
    table('birth', null, 'head', {
      base: true,
      opens: A,
      rows: [
        ...people.map(([who, p]) => bornRow(p, lang, NAME[who])),
        ...people.flatMap(([who, p]) => unknownRows(p, sources, lang, who)),
      ],
    }),
    ...(sources.saju
      ? [
          ...legendNeed(lang),
          table('birth', 'saju', 'between saju', {
            rows: [
              gods(A, B, input.b, 'B'),
              gods(B, A, input.a, 'A'),
              {
                starts: L(
                  lang,
                  `${A}'s letters - ${B}'s letters`,
                  `${A}의 글자 - 만나는 ${B}의 글자`
                ),
                label: L(lang, 'letters that meet', '만나는 글자'),
              },
            ],
          }),
        ]
      : []),
    ...(sources.astro
      ? [
          table('birth', 'astro', 'between sky', {
            rows: [
              // 두 차트의 각도는 이름표가 없는 한 줄이다: 'Sun-Moon trine 1.2, …', 없으면 '-'.
              { starts: /^(?:-|[^{[:]+ \d+\.\d)(?:, |$)/, label: L(lang, 'aspects', '각도') },
              ...(isHoused(input.b, sources) ? [guests(A, B, input.a)] : []),
              ...(isHoused(input.a, sources) ? [guests(B, A, input.b)] : []),
            ],
          }),
        ]
      : []),
    ...people.flatMap(([who, p]) => ownNeeds(p, own, who)),
    todayNeed(ymdInTz(now, zoneOf(input, opts)), lang),
  ]
}
