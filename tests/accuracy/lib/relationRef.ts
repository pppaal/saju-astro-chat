/**
 * Independent reference for the luck-pillar x natal relation tokens the LEAN+ contexts print
 * (next annual pillar, MONTHS AHEAD rows, DAILY rows, compat Timing sides).
 *
 * Token grammar (src/lib/destiny/relationTokens.ts):
 *   `<luck><natal> <kind[,kind]> <pillar[,pillar]>[ (<third> absent | <third> not in year/month/day)]`
 *   `<luck><natal…> trine <pillar,…> (<Element>)`
 *   `void <branch>`
 * Relations are written here from the textbook tables, not imported from the engine, so a
 * wrong engine table shows up as a mismatch.
 */
export const STEM_COMBINE = ['甲己', '乙庚', '丙辛', '丁壬', '戊癸']
/** 天干沖, the four-pair convention (STEM_CLASH_MODE '4'). */
export const STEM_CLASH = ['甲庚', '乙辛', '丙壬', '丁癸']
export const BRANCH_CLASH = ['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥']
export const BRANCH_UNION = ['子丑', '寅亥', '卯戌', '辰酉', '巳申', '午未']
export const BRANCH_HARM = ['子未', '丑午', '寅巳', '卯辰', '申亥', '酉戌']
export const BRANCH_RESENTMENT = ['子未', '丑午', '寅酉', '卯申', '辰亥', '巳戌']
export const BRANCH_BREAK = ['子酉', '丑辰', '寅亥', '卯午', '巳申', '未戌']
export const TRINES: Array<{ group: string; element: string }> = [
  { group: '申子辰', element: 'Water' },
  { group: '亥卯未', element: 'Wood' },
  { group: '寅午戌', element: 'Fire' },
  { group: '巳酉丑', element: 'Metal' },
]
const PUNISH_TRIOS = ['寅巳申', '丑戌未']
const SELF_PUNISH = '辰午酉亥'

const has = (list: string[], a: string, b: string) => list.includes(a + b) || list.includes(b + a)

export const STEM_KINDS = ['combine', 'clash'] as const
export const BRANCH_KINDS = [
  'clash',
  'union',
  'harm',
  'resentment',
  'break',
  'punishment',
  'half-trine',
] as const

/**
 * 刑 per docs/doctrine/saju.md (hyeong.ts): self 辰午酉亥, 子卯, and the 三刑 trio pairs except
 * the two that are clashes (寅申, 丑未 are 沖, not 刑).
 */
export function isPunishment(a: string, b: string): boolean {
  if (a === b) return SELF_PUNISH.includes(a)
  if (has(['子卯'], a, b)) return true
  if (has(BRANCH_CLASH, a, b)) return false
  return PUNISH_TRIOS.some((t) => t.includes(a) && t.includes(b))
}

function trineOf(a: string, b: string) {
  return a !== b ? (TRINES.find((t) => t.group.includes(a) && t.group.includes(b)) ?? null) : null
}

/** Pairwise relation kinds between a luck character and a natal character (same layer). */
export function pairKinds(luck: string, natal: string, layer: 'stem' | 'branch'): string[] {
  if (layer === 'stem') {
    const out: string[] = []
    if (has(STEM_COMBINE, luck, natal)) out.push('combine')
    if (has(STEM_CLASH, luck, natal)) out.push('clash')
    return out
  }
  const out: string[] = []
  if (has(BRANCH_CLASH, luck, natal)) out.push('clash')
  if (has(BRANCH_UNION, luck, natal)) out.push('union')
  if (has(BRANCH_HARM, luck, natal)) out.push('harm')
  if (has(BRANCH_RESENTMENT, luck, natal)) out.push('resentment')
  if (has(BRANCH_BREAK, luck, natal)) out.push('break')
  if (isPunishment(luck, natal)) out.push('punishment')
  return out
}

export type PillarWord = 'year' | 'month' | 'day' | 'hour'
export type NatalPillars = Partial<Record<PillarWord, string | null>>

export interface RelToken {
  chars: string
  kinds: string[]
  pillars: string[]
  tag: string | null
  element: string | null
  raw: string
}

/** Split a relation tail (`a · b · c`, or `none` / `no natal relation`) into tokens. */
export function parseRelationTokens(tail: string): {
  tokens: RelToken[]
  voids: string[]
  none: boolean
} {
  const t = tail.trim()
  if (!t || /^(none|no relation|no natal relation)$/.test(t))
    return { tokens: [], voids: [], none: true }
  const tokens: RelToken[] = []
  const voids: string[] = []
  for (const part of t.split(' · ').map((x) => x.trim())) {
    const v = /^void ([子丑寅卯辰巳午未申酉戌亥])$/.exec(part)
    if (v) {
      voids.push(v[1])
      continue
    }
    const m =
      /^([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]{2,4}) ([a-z-]+(?:,[a-z-]+)*) ((?:year|month|day|hour)(?:,(?:year|month|day|hour))*)(?: \(([^)]*)\))?$/.exec(
        part
      )
    if (!m) throw new Error(`unparsed relation token: "${part}" in "${tail}"`)
    const kinds = m[2].split(',')
    tokens.push({
      chars: m[1],
      kinds,
      pillars: m[3].split(','),
      tag: kinds.includes('trine') ? null : (m[4] ?? null),
      element: kinds.includes('trine') ? (m[4] ?? null) : null,
      raw: part,
    })
  }
  return { tokens, voids, none: false }
}

/**
 * The full trine a luck branch makes through a natal *day* branch, against the textbook groups:
 * present exactly when luck + the natal branches hold all three, and naming every pillar in it.
 */
export function trineIssues(luck: string, natal: NatalPillars, tail: string): string[] {
  const lb = luck[1]
  const group = TRINES.find((t) => t.group.includes(lb))!
  const inIt = (['year', 'month', 'day', 'hour'] as PillarWord[]).filter((p) => {
    const b = natal[p]?.[1]
    return !!b && b !== lb && group.group.includes(b)
  })
  const full =
    inIt.includes('day') && new Set(inIt.map((p) => natal[p]![1])).size === 2
      ? `${lb}${inIt.map((p) => natal[p]![1]).join('')} trine ${inIt.join(',')} (${group.element})`
      : ''
  return tail === full ? [] : [`trine "${tail}", want "${full}"`]
}

const STEMS = '甲乙丙丁戊己庚辛壬癸'

/**
 * Compare a relation tail with the reference for `luck` (a pillar like 丁未) against the natal
 * pillars (hour omitted when the birth time is unknown). Returns human-readable issues; empty
 * means the tail is sound (every token true) and complete for the pairwise relations
 * (combine, clash, union, harm, resentment, break, punishment).
 */
export function relationIssues(luck: string, natal: NatalPillars, tail: string): string[] {
  const issues: string[] = []
  let parsed: ReturnType<typeof parseRelationTokens>
  try {
    parsed = parseRelationTokens(tail)
  } catch (e) {
    return [(e as Error).message]
  }
  const positions = (['year', 'month', 'day', 'hour'] as PillarWord[]).filter((p) => natal[p])
  const natalBranches = positions.map((p) => natal[p]![1])
  const ymdBranches = (['year', 'month', 'day'] as PillarWord[])
    .filter((p) => natal[p])
    .map((p) => natal[p]![1])
  const [ls, lb] = [luck[0], luck[1]]

  // soundness
  for (const tok of parsed.tokens) {
    if (tok.kinds.includes('trine')) {
      const g = TRINES.find(
        (t) => [...t.group].every((c) => tok.chars.includes(c)) && tok.chars.length === 3
      )
      if (!g || tok.chars[0] !== lb) issues.push(`${tok.raw}: not a 三合 group led by ${lb}`)
      else if (tok.element !== g.element)
        issues.push(`${tok.raw}: element ${tok.element}, want ${g.element}`)
      tok.pillars.forEach((p, i) => {
        if (natal[p as PillarWord]?.[1] !== tok.chars[i + 1])
          issues.push(`${tok.raw}: ${p} branch is not ${tok.chars[i + 1]}`)
      })
      continue
    }
    if (tok.chars.length !== 2) {
      issues.push(`${tok.raw}: pair token must have 2 characters`)
      continue
    }
    const [a, b] = [tok.chars[0], tok.chars[1]]
    const layer = STEMS.includes(a) ? 'stem' : 'branch'
    if (a !== (layer === 'stem' ? ls : lb))
      issues.push(`${tok.raw}: first character is not the luck ${layer} of ${luck}`)
    for (const p of tok.pillars) {
      const np = natal[p as PillarWord]
      if (!np) issues.push(`${tok.raw}: natal ${p} pillar is not available`)
      else if ((layer === 'stem' ? np[0] : np[1]) !== b)
        issues.push(`${tok.raw}: natal ${p} ${layer} is not ${b}`)
    }
    const want = pairKinds(a, b, layer)
    for (const k of tok.kinds) {
      if (k === 'half-trine') {
        const g = trineOf(a, b)
        if (!g || layer !== 'branch') {
          issues.push(`${tok.raw}: ${a}${b} is not a half-trine pair`)
          continue
        }
        const third = [...g.group].find((c) => c !== a && c !== b)!
        if (tok.tag) {
          const m = /^(.) (absent|not in year\/month\/day)$/.exec(tok.tag)
          if (!m || m[1] !== third)
            issues.push(`${tok.raw}: missing-branch tag should name ${third}`)
          else if (m[2] === 'absent' && natalBranches.includes(third))
            issues.push(`${tok.raw}: ${third} is present in the chart`)
          else if (m[2] !== 'absent' && ymdBranches.includes(third))
            issues.push(`${tok.raw}: ${third} is present in year/month/day`)
          else if (m[2] === 'absent' && !natal.hour)
            issues.push(`${tok.raw}: hour unknown, "absent" over-claims`)
        }
      } else if (!want.includes(k)) {
        issues.push(`${tok.raw}: ${a}${b} is not ${k} (reference: ${want.join(',') || 'none'})`)
      }
    }
  }

  // completeness (pairwise kinds; half-trine/trine conventions are engine-defined)
  for (const p of positions) {
    const np = natal[p]!
    for (const [layer, a, b] of [
      ['stem', ls, np[0]],
      ['branch', lb, np[1]],
    ] as const) {
      for (const k of pairKinds(a, b, layer)) {
        const tok = parsed.tokens.find((t) => t.chars === a + b && !t.kinds.includes('trine'))
        if (!tok || !tok.kinds.includes(k) || !tok.pillars.includes(p))
          issues.push(`missing ${a}${b} ${k} ${p} (luck ${luck})`)
      }
    }
  }
  return issues
}

const PARTS_OF_LIFE = [
  ['home', 'year', null],
  ['work', 'month', null],
  ['close ties', 'day', 'branch'],
  ['self', 'day', 'stem'],
  ['plans', 'hour', null],
] as const

/**
 * The words a period row says by part of life (`home: lightly opposed, work: joined x2`), written
 * again from the pillars: combine, union and a full trine join, a half-trine joins lightly, a clash
 * opposes, break, punishment, harm and resentment oppose lightly; `x2` = the stem and the branch
 * both. Several things at one pillar are all said; a light one is not said beside the strong one of
 * its kind.
 */
export function areaIssues(luck: string, natal: NatalPillars, areas: string): string[] {
  const group = TRINES.find((t) => t.group.includes(luck[1]))!.group
  const others = Object.values(natal).flatMap((p) =>
    p && p[1] !== luck[1] && group.includes(p[1]) ? [p[1]] : []
  )
  const full = new Set(others).size === 2
  // 半合 needs the group's middle branch (子 卯 午 酉) as one of the two
  const heart = (b: string) => [luck[1], b].includes(group[1])
  const want = PARTS_OF_LIFE.flatMap(([name, pillar, only]) => {
    const p = natal[pillar]
    if (!p) return []
    const layers = [
      only === 'branch' ? [] : pairKinds(luck[0], p[0], 'stem'),
      only === 'stem'
        ? []
        : [
            ...pairKinds(luck[1], p[1], 'branch'),
            ...(!others.includes(p[1]) ? [] : full ? ['trine'] : heart(p[1]) ? ['half-trine'] : []),
          ],
    ]
    const count = (kinds: string[]) => layers.filter((l) => l.some((k) => kinds.includes(k))).length
    const strong = (n: number, word: string) => (n === 2 ? `${word} x2` : n ? word : '')
    const joined = strong(count(['combine', 'union', 'trine']), 'joined')
    const opposed = strong(count(['clash']), 'opposed')
    const words = [
      joined || (count(['half-trine']) ? 'lightly joined' : ''),
      opposed || (count(['break', 'punishment', 'harm', 'resentment']) ? 'lightly opposed' : ''),
    ].filter(Boolean)
    return words.length ? [`${name}: ${words.join(' + ')}`] : []
  }).join(', ')
  return areas === want ? [] : [`parts of life "${areas}", want "${want}"`]
}
