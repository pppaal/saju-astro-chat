/**
 * 다 만든 표의 글을 목록(manifest)과 맞춰 본다 — 방금 만든 글도, 저장소에서 꺼낸 글도 같은 잣대로. 순수하고 글만
 * 읽는다(1밀리초쯤). 글로 보는 까닭: 상담이 읽는 것이 바로 이 글이라, 만드는 어느 단계에서 빠졌든 여기서 드러난다.
 * 줄이 다 있어도 다른 사람의 것이면 없는 표다(owner.ts).
 */
import type { CounselorSheet, MissingTable } from '@/lib/destiny/counselorSheet'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import {
  placeOf,
  TITLES,
  type CycleNeed,
  type RowNeed,
  type SpanNeed,
  type TableName,
  type TableNeed,
  type Who,
} from '@/lib/destiny/rawTables/manifest'
import { callsPillarsOf, isStrange, pairNo, type Birth } from '@/lib/destiny/rawTables/owner'
import { L } from '@/lib/destiny/rawTables/words'
import type { SheetSource } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { DAEUN_LIST_MIN_LENGTH } from '@/lib/saju/daeunAge'

/** 빠진 것 — rows 가 없으면 표가 통째로 없다. */
export interface Gap {
  table: TableName
  who?: Who
  system: SheetSource | null
  /** 이것 없이는 그쪽(사주나 점성술)으로 답하지 않는다. */
  base: boolean
  rows?: string[]
  /** 줄은 있는데 이 사람이나 그때의 것이 아니다 — 글에서 빼낼 표의 첫머리(withoutStrange). */
  strange?: string
}
export type SheetText = Pick<CounselorSheet, 'birth' | 'today'>

const cellsOf = (row: string) => row.split(' | ')
/** 칸 수는 맞는데 속이 비었거나 계산되지 않은 값이 글로 적힌 줄. 닿는 것이 없는 칸은 '-' 다. */
const isHollow = (row: string): boolean =>
  /\|\s*(?:\||$)|\b(?:undefined|null|NaN|Infinity)\b|Invalid Date|\[object /.test(row)
const fits = (row: string, { starts, cells = 1, has = [] }: RowNeed): boolean =>
  (typeof starts === 'string' ? row.startsWith(starts) : starts.test(row)) &&
  (cells === 1 || cellsOf(row).length >= cells) &&
  has.every((x) => row.includes(x)) &&
  !isHollow(row)
const RANGE = /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/

/** 이어지는 기간들과 그 사이의 빈 동안. */
function spansOf(rows: readonly string[], at: number, cells: number) {
  const spans = rows.flatMap((row) => {
    const own = cellsOf(row)
    const hit = own.length >= cells && !isHollow(row) ? RANGE.exec(own[at] ?? '') : null
    return hit ? [{ row, from: hit[1], through: hit[2] }] : []
  })
  const holes = spans.flatMap((s, i) => {
    const next = addDaysYmd(s.through, 1)
    const after = spans[i + 1]
    return after && after.from !== next ? [`${next}~${addDaysYmd(after.from, -1)}`] : []
  })
  return { spans, holes }
}

function spanGaps(rows: readonly string[], { at, cells, from, through }: SpanNeed): string[] {
  const { spans, holes } = spansOf(rows, at, cells)
  const [first, last] = [spans[0], spans.at(-1)]
  if (!first || !last) return [`${from}~${through}`]
  return [
    ...(first.from > from ? [`${from}~${addDaysYmd(first.from, -1)}`] : []),
    ...holes,
    ...(last.through < through ? [`${addDaysYmd(last.through, 1)}~${through}`] : []),
  ]
}

/**
 * 열 줄이 넘는 대운은 만 나이로 지금까지 늘린다(daeunListLength). 날짜는 만 나이와 한 해까지 어긋날 수 있고, 저장된
 * 글은 30일까지 묵는다.
 */
const LAST_CYCLE_SLACK_DAYS = 400

/**
 * 첫 대운은 월주에서 한 칸이다 — 날짜만으로는 첫 줄이 빠진 것을 모른다(첫 대운은 태어난 날부터 10년 반 사이
 * 어디에서나 시작한다). 월주를 읽지 못하면 원국이 빠진 것이라 여기서는 말하지 않는다.
 */
function cycleGaps(
  rows: readonly string[],
  month: string | undefined,
  { cells, lastYear, today }: CycleNeed
): string[] {
  const { spans, holes } = spansOf(rows, 1, cells)
  const [first, last] = [spans[0], spans.at(-1)]
  if (!first || !last) return []
  const born = pairNo(month)
  const steps = spans.map((s) => (pairNo(cellsOf(s.row)[2]) - born + 60) % 60)
  const starts = steps[0] === 1 || steps[0] === 59
  const step = (i: number) => (steps[0] === 1 ? i + 1 : 59 - i)
  const next = addDaysYmd(last.through, 1)
  const reachesNow =
    spans.length >= DAEUN_LIST_MIN_LENGTH &&
    last.through >= addDaysYmd(today, -LAST_CYCLE_SLACK_DAYS)
  return [
    ...(Number.isNaN(born) || starts ? [] : [`~${addDaysYmd(first.from, -1)}`]),
    ...holes,
    ...(starts && !holes.length
      ? spans.flatMap((s, i) => (steps[i] === step(i) ? [] : [`${s.from}~${s.through}`]))
      : []),
    ...(Number(next.slice(0, 4)) <= lastYear && !reachesNow ? [`${next}~`] : []),
  ]
}

/** 글에서 빠진 것 — 하나도 없으면 []. */
export function gapsIn(needs: readonly TableNeed[], text: SheetText): Gap[] {
  const [birth, today] = [text.birth, text.today].map((t) =>
    t.split('\n\n').map((b) => b.split('\n'))
  )
  const blocks = { birth, today }
  const rowsOf = (n: TableNeed | undefined) =>
    n && blocks[n.part].find((b) => b[0].startsWith(n.opens))
  const birthOf = (who: Who | undefined): Birth => {
    const of = (table: TableName) => rowsOf(needs.find((x) => x.table === table && x.who === who))
    return { natal: of('natal'), chart: of('chart') }
  }
  return needs.flatMap((n): Gap[] => {
    const gap = { table: n.table, ...(n.who ? { who: n.who } : {}), system: n.system }
    const rows = rowsOf(n)
    // 머리만 있고 줄이 없으면 없는 표다. 회귀는 머리와 같은 줄에 있다.
    const bare = rows?.length === 1 && n.opens.startsWith('[') && n.table !== 'returns'
    // 읽히는 기간이 하나도 없는 대운도 없는 표다.
    const unread = !!rows && !!n.cycles && !spansOf(rows, 1, n.cycles.cells).spans.length
    if (!rows || bare || unread) return [{ ...gap, base: !!n.base }]
    const { natal, chart } = birthOf(n.who)
    const called = n.rows.filter((r) => r.of).map((r) => [r, birthOf(r.of).natal] as const)
    if (
      isStrange(n, rows, { natal, chart }) ||
      called.some(([r, own]) => rows.some((row) => fits(row, r) && !callsPillarsOf(row, own)))
    )
      return [{ ...gap, base: !!n.base, strange: n.opens }]
    const month = natal?.find((r) => /^(?:month|월주): /.test(r))
    const wrong = n.rows.filter((r) => !rows.some((row) => fits(row, r)))
    const labels = [
      ...wrong.map((r) => r.label),
      ...(n.span ? spanGaps(rows, n.span) : []),
      ...(n.least && rows.length - 1 < n.least ? [`${rows.length - 1}/${n.least}`] : []),
      ...(n.cycles ? cycleGaps(rows, month, n.cycles) : []),
    ]
    return labels.length
      ? [{ ...gap, base: !!n.base && wrong.some((r) => r.core), rows: [...new Set(labels)] }]
      : []
  })
}

/** 이 사람이나 그때의 것이 아닌 표를 뺀 글 — '계산하지 못했다'고 알리는 표가 글에 있으면 안 된다. */
export function withoutStrange(text: SheetText, gaps: readonly Gap[]): SheetText {
  const strange = gaps.flatMap((g) => g.strange ?? [])
  if (!strange.length) return text
  const cut = (part: string) =>
    part
      .split('\n\n')
      .filter((b) => !strange.some((opens) => b.startsWith(opens)))
      .join('\n\n')
  return { birth: cut(text.birth), today: cut(text.today) }
}

/** 이미 알고 적어 둔 것이 아닌 빠짐 — 저장된 글이 상했는지는 이것으로 안다. */
export const newGaps = (gaps: readonly Gap[], known: readonly MissingTable[] = []): Gap[] =>
  gaps.filter(
    (g) =>
      !known.some(
        (m) =>
          m.table === g.table &&
          m.who === g.who &&
          (!m.rows || !!g.rows?.every((r) => m.rows?.includes(r)))
      )
  )

/** 상담과 저장소가 아는 꼴로 — asked 는 질문이 부른 때의 줄이다. */
export const missingOf = (gaps: readonly Gap[], asked = false): MissingTable[] =>
  gaps.map(({ table, who, rows }) => ({
    table,
    ...(who ? { who } : {}),
    ...(rows ? { rows } : {}),
    ...(asked ? { asked } : {}),
  }))

/** 질문이 부른 때의 줄을 만드는 일이 통째로 멈췄다 — 어떤 표였는지도 모른다. */
export const ASKED_ROWS: MissingTable = { table: 'asked', asked: true }

/**
 * 메모(mustTell)가 읽는 표가 다 있나 — 빠진 표의 자리를 말하게 되면 안 된다. 자미두수 표만 빠졌으면 메모에서 자미두수만
 * 뺀다.
 */
export const readableFor = (
  missing: readonly MissingTable[]
): { tell: boolean; ziwei: boolean } => {
  const lost = missing.filter((m) => !m.table.startsWith('ziwei'))
  return { tell: !lost.length, ziwei: lost.length === missing.length }
}

/** 줄이 많으면 처음과 끝만 — 한 줄로 알리는 말이다. */
const MOST_LABELS = 4
const labelsOf = (rows: readonly string[]) =>
  rows.length > MOST_LABELS ? `${rows[0]} … ${rows.at(-1)}` : rows.join(', ')

/** 이번에 없는 표를 알리는 한 줄 — 질문과 함께 간다(캐시 밖). 두 사람이면 이름 자리는 나중에 채운다. */
export function missingNote(missing: readonly MissingTable[], lang: SheetLang): string {
  if (!missing.length) return ''
  const time = L(lang, 'for the time asked about', '물어본 때')
  const items = missing.map(({ table, who, rows, asked }) => {
    if (table === 'asked') return L(lang, `the rows ${time}`, `${time}의 줄`)
    const of = who ? `${placeOf(who)}: ` : ''
    const some = rows ? L(lang, `rows ${labelsOf(rows)}`, `${labelsOf(rows)} 줄`) : ''
    const which = [asked ? time : '', some].filter(Boolean).join(', ')
    return `${of}${TITLES[table][lang]}${which ? ` (${which})` : ''}`
  })
  return L(
    lang,
    `[Data note] Could not be calculated this time: ${items.join('; ')}. Say nothing from it and never guess it. If the question needs it, say in one short sentence that this part could not be calculated just now.\n\n`,
    `[데이터 안내] 이번에 계산하지 못한 자료: ${items.join('; ')}. 여기서 나온 것처럼 말하지 말고 짐작하지도 말 것. 질문에 꼭 필요하면 그 부분은 지금 계산하지 못했다고 한 문장으로 짧게 말할 것.\n\n`
  )
}
