// Tables in Markdown out of the records of a run.
import { CRITERIA, type CriterionId, type joinChoices } from './blind'
import type { TurnRecord } from './job'

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN
}
const show = (n: number, digits = 0) => (Number.isFinite(n) ? n.toFixed(digits) : '-')

export function table(head: string[], rows: Array<Array<string | number>>): string {
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n')
}

export const tokensOf = (r: TurnRecord): number => r.sizes.reduce((sum, s) => sum + s.tokens, 0)

/** One row per version. Times of a free run show the preparation only. */
export function numbers(byVersion: Record<string, TurnRecord[]>): string {
  const pick = (rs: TurnRecord[], read: (r: TurnRecord) => number | undefined) =>
    rs.map(read).filter((n): n is number => typeof n === 'number')
  const rows = Object.entries(byVersion).map(([version, rs]) => {
    const asked = rs.filter((r) => r.metrics.calls > 0)
    const first = asked.filter((r) => r.turn === 1)
    const later = asked.filter((r) => r.turn > 1)
    const paid = asked.filter((r) => r.paid)
    const money = pick(paid, (r) => r.metrics.usdMicro / 1_000_000)
    return [
      version,
      rs.length,
      show(mean(first.filter((r) => r.lang === 'ko').map(tokensOf))),
      show(mean(first.filter((r) => r.lang === 'en').map(tokensOf))),
      show(mean(later.map(tokensOf))),
      show(median(pick(first, (r) => r.metrics.chartMs))),
      show(median(pick(later, (r) => r.metrics.chartMs))),
      show(median(pick(asked, (r) => r.metrics.modelStartMs))),
      show(median(pick(paid, (r) => r.metrics.firstTextMs)) / 1000, 1),
      show(median(pick(paid, (r) => r.metrics.totalMs)) / 1000, 1),
      show(mean(pick(paid, (r) => r.metrics.outputTokens))),
      show(mean(pick(paid, (r) => r.metrics.answerChars))),
      show(mean(money), 3),
      money.length ? show(mean(money) * money.length, 2) : '-',
      show(mean(pick(paid, (r) => r.datesNotInRequest.length)), 1),
      paid.filter((r) => r.cutOff).length,
      rs.reduce((sum, r) => sum + r.metrics.missingTables, 0),
    ]
  })
  return table(
    [
      'version',
      'questions',
      'input KO first',
      'input EN first',
      'input later',
      'chart ms first',
      'chart ms later',
      'ms to the call',
      's to first letter',
      's in all',
      'output tokens',
      'letters',
      '$ each',
      '$ in all',
      'dates not in request',
      'cut off',
      'missing tables',
    ],
    rows
  )
}

const KINDS = [
  ['ko', 'destiny', 'Korean, one person'],
  ['en', 'destiny', 'English, one person'],
  ['ko', 'compat', 'Korean, a couple'],
  ['en', 'compat', 'English, a couple'],
] as const

/** The heading without names, dates and explanations, so that the same block of two people has the same name. */
const blockName = (where: string, title: string) => {
  const name = title.replace(/^[^:,]{1,40}: /, '').split(',')[0]
  const plain = name.replace(/\d[\d.~:-]*/g, '#').replace(/\|/g, '/')
  return where === 'user' ? plain : `${where}: ${plain}`
}

/** Estimated tokens per block of the first question, one table per kind: the languages name and weigh blocks differently. */
export function blocks(byVersion: Record<string, TurnRecord[]>): string {
  const versions = Object.keys(byVersion)
  return KINDS.flatMap(([lang, route, kind]) => {
    const asked = versions.map((v) =>
      byVersion[v].filter(
        (r) => r.turn === 1 && r.lang === lang && r.route === route && r.sizes.length
      )
    )
    if (!asked.flat().length) return []
    const sums = new Map<string, number[]>()
    asked.forEach((records, v) => {
      for (const s of records.flatMap((r) => r.sizes)) {
        const name = blockName(s.where, s.title)
        const row = sums.get(name) ?? versions.map(() => 0)
        row[v] += s.tokens / records.length
        sums.set(name, row)
      }
    })
    const rows = [...sums].sort((a, b) => Math.max(...b[1]) - Math.max(...a[1]))
    const all = versions.map((_, v) => rows.reduce((sum, [, row]) => sum + row[v], 0))
    return [
      `### ${kind} (${asked.map((records) => records.length).join(', ')} questions)`,
      table(
        ['block', ...versions],
        [...rows, ['in all', all] as [string, number[]]].map(([name, row]) => [
          name,
          ...row.map((n) => show(n)),
        ])
      ),
    ]
  }).join('\n\n')
}

export function readingResult(result: ReturnType<typeof joinChoices>): string {
  const { scores, faults, unread } = result
  const parts = scores.map((s) =>
    [
      `## ${s.one} against ${s.other}`,
      table(
        ['', `${s.one} better`, 'same', `${s.other} better`],
        [
          ['in all', s.won, s.same, s.lost],
          ...(Object.entries(s.byCriterion) as Array<[CriterionId, number[]]>).map(([id, n]) => [
            CRITERIA[id],
            ...n,
          ]),
        ]
      ),
      `A split at least this uneven comes by chance ${show(s.chance * 100)} times in 100.`,
    ].join('\n\n')
  )
  return [
    ...parts,
    '## Good enough, and faults',
    table(
      ['version', 'talks read', 'satisfying', 'real faults', 'differences of school'],
      Object.entries(faults).map(([v, f]) => [v, f.read, f.good, f.real, f.school])
    ),
    unread.length ? `Pairs not read: ${unread.length}.` : 'All pairs were read.',
  ].join('\n\n')
}
