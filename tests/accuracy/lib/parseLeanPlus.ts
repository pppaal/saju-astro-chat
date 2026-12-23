/**
 * parseLeanPlus — reads the LEAN+ counselor contexts (lean-plus PLAN.md sections 1-2) into
 * plain values the accuracy and cross checks walk. It only collects values; every check
 * recomputes them from an independent source (tests/accuracy/lib/sky.ts, Intl, published
 * tables).
 *
 * Destiny: `<birth_data>` (stable) + `<daily_context>` (daily):
 *   # Today: 2026-12-07 (…, Asia/Seoul)
 *   ## TIMING
 *   daeun now 壬辰 from around 2022-09-28 · next 癸巳 from around 2032-09-28   (F4 precise turn;
 *     between the whole-age date and the precise turn: `from <d> (exact turn around <d>; …)`)
 *   Annual 2026 丙午 (…) from 2026-02-04 [<verdict>] · next 2027 丁未 (…) from 2027-02-04 · 丁未 to natal: [<verdict>] <relation tokens | none>
 *   Monthly 庚子 (…) from 2026-12-07 (began today) [<verdict>] · next 辛丑 from 2027-01-05 …
 *   today's sky (<d>): Moon in Pisces, waxing crescent · strongest contact to the birth chart: …
 *   transits (orb≤3°):            `  Saturn(t) [square] Moon 0.4° applying · station <d> (0.4°) → separating · exact <d> · leaves orb <d>`
 *   fast exacts (14 days …):      `  <d> Mercury(t) [sextile] ASC · Venus(t) [trine] Moon R`
 *   slow exacts (12 months, by body; …): `  Jupiter(t): [opposition] Venus <d> R, <d> · [trine] Sun/Uranus <d>`
 *   stations (12 months; …): Saturn D <d> · Jupiter R <d> · …
 *   eclipses (…):                 `  <d> annular solar Aquarius 17°: Pluto [square] 1.95° (eclipse@H5)`
 *   solar return <d> (in force; …): <chart> · next return <d>
 *   progression: P-Sun Aquarius 16° / P-Moon~ Scorpio 2°–15°
 *   Profection: age 35 H12 Virgo (…), lord Mercury (Sagittarius H3) from <d> · next age 36 H1 Libra, lord Venus (Capricorn H4) from <d>
 *   ZR Spirit: L1 Gemini from <d> (peak) · next L1 Cancer from <d> · L2 … · next L2 Cancer from <d>
 *   ## MONTHS AHEAD (…)           `<d> 辛丑 (Companion/Indirect Resource): [<verdict>] <relation tokens>[ · void 戌]`
 *     (the 寅 row adds ` (Ipchun: the saju year turns; not Lunar New Year)` after the ten gods)
 *   <verdict> = the engine's judgment tail `supportive|mixed|pressing|steady[: reasons]`
 *     (src/lib/destiny/monthJudgment.ts); `verdictOf` reads it, `stripVerdict` drops it so the
 *     relation tokens parse as before.
 *   ## AT A GLANCE (…)            the same verdicts regrouped by the engine, every date an inclusive
 *     range `A~B` of full dates: `year by year: 2027 mixed <d>~<d> (now; <reasons>)`,
 *     `month by month: pressing <d>~<d> (now) · mixed <d>~<d> · …`, `hard stretches (…): <d>~<d>
 *     (now; <d>~<d> mixed) · …`, one line per part of life `love and people: friction <d>~<d>, …
 *     · warmth year 2027 (weak for new starts), <d>~<d> (light; pressing month) · no help <d>~<d>
 *     · sky Saturn <d>~<d> (Venus)`, `partner signs: ten-year cycle 丁丑 (now), year 2027,
 *     <d>~<d> (pressing month), …` and `next 14 days: supportive <d> · pressing <d>, <d> (weak
 *     for new starts)` (`glance` parses it).
 *   ## DAILY (…)                  `<d> Mon (today) 乙卯 (…) [<verdict>] · <relation tokens>`
 *     (reasons only on the today/tomorrow rows; the other rows carry the tone and the void tail)
 *
 * Compat (cachedUserContext): `== Participants ==` … `== Natal core ==` (`A: 乙亥/己卯/庚子/hour unknown
 * · Sun Pisces · Moon~ … · ASC unknown`) … `== Timing (one clock: <tz>; today <d>) ==` with
 * `daeun: A … | B …`, `annual …`, `month …`, per-pillar relation lines `  <干支> A (…): … | B (…): …`,
 * (older text: `months ahead …` rows `  <d> <干支> A: … | B: …`), eclipses
 * `  <d> <kind> <Sign> <deg>°: A … | B …`, per person `A slow transits (orb≤3° today):` (in-orb rows,
 * destiny grammar) and `A slow exacts (12 months, by body; …):` rows (same grammar as destiny slow
 * exacts), then one shared `stations …` line. After it `== COUPLE MONTHS (decided in code) ==`:
 * `<d> <干支>[ (now)] <tag>[ · A …][ · B …][ · seat A clash+harm, B union][ · pair trine][ · tie
 * shaken][ · commit]` rows (`coupleMonthRow`) and `summary (code) · …` lines.
 *
 * The grammar is matched loosely (optional ten-god groups, either side order) so that row
 * text the tracks polish does not silently drop values; every check also asserts that the
 * rows it needs were found.
 */

export const STEMS = '甲乙丙丁戊己庚辛壬癸'
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const P = `[${STEMS}][${BRANCHES}]`

/** The engine's year/month judgment tail (`[mixed: pressure in work; …]`, KO `[섞임: …]`). */
const VERDICT_TAIL_RE =
  / ?\[(supportive|mixed|pressing|steady|순함|섞임|버거움|잔잔함)(?::[^\]]*)?\]/
/** The 寅-month row's saju-year-turn tag. */
const IPCHUN_TAG_RE =
  / \((?:Ipchun: the saju year turns; not Lunar New Year|입춘 — 사주 해 바뀜, 설날 아님)\)/

/** A row without its verdict tail(s) and Ipchun tag — the relation grammar parses as before. */
export const stripVerdict = (line: string): string =>
  line.replace(new RegExp(VERDICT_TAIL_RE.source, 'g'), '').replace(IPCHUN_TAG_RE, '')

/** The first verdict tail on a row: its tone and reasons (null when the row has none). */
export function verdictOf(line: string): { tone: string; reasons: string | null } | null {
  const m = /\[(supportive|mixed|pressing|steady|순함|섞임|버거움|잔잔함)(?:: ([^\]]*))?\]/.exec(
    line
  )
  return m ? { tone: m[1], reasons: m[2] ?? null } : null
}
const D = `\\d{4}-\\d{2}-\\d{2}`
const SIGN =
  '(?:Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)'
const BODY = '(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Node|Chiron)'
const ASPECT = '(?:conjunction|sextile|square|trine|opposition)'

// ─── generic primitives ───

const TAGS = ['birth_data', 'daily_context'] as const

/** Every `<tag>…</tag>` body in the text, in order (tags excluded). */
export function extractTagged(text: string, tag: (typeof TAGS)[number]): string[] {
  const out: string[] = []
  const re = new RegExp(`<${tag}>\\n?([\\s\\S]*?)\\n?</${tag}>`, 'g')
  for (const m of text.matchAll(re)) out.push(m[1])
  return out
}

/** Split on a separator at parenthesis depth 0. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (depth === 0 && s.startsWith(sep, i)) {
      out.push(cur)
      cur = ''
      i += sep.length - 1
      continue
    }
    const c = s[i]
    if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    cur += c
  }
  out.push(cur)
  return out
}

/** `## NAME …` (destiny) or `== NAME … ==` (compat) sections → their lines. */
export function sectionsOf(body: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  let cur = ''
  for (const raw of body.split('\n')) {
    const h = /^##\s+(.+)$/.exec(raw) ?? /^==\s+(.+?)\s+==\s*$/.exec(raw)
    if (h) {
      cur = h[1].trim()
      if (!out.has(cur)) out.set(cur, [])
      continue
    }
    if (cur && raw.trim()) out.get(cur)!.push(raw)
  }
  return out
}

/** Lines of the first section whose name starts with `prefix`. */
export function section(body: string, prefix: string): string[] {
  for (const [name, lines] of sectionsOf(body)) if (name.startsWith(prefix)) return lines
  return []
}

/**
 * The lines under a sub-header that ends with ':' (e.g. `transits (orb≤3°):`) — the
 * indented rows that follow it. A header with items on the same line returns [].
 */
export function subBlock(
  lines: string[],
  headerRe: RegExp
): { header: string | null; rows: string[] } {
  const i = lines.findIndex((l) => headerRe.test(l.trim()))
  if (i < 0) return { header: null, rows: [] }
  const rows: string[] = []
  for (let j = i + 1; j < lines.length; j++) {
    if (!/^\s/.test(lines[j])) break
    rows.push(lines[j])
  }
  return { header: lines[i].trim(), rows }
}

export const FULL_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g

/** Every full date 'YYYY-MM-DD' in the text. */
export const fullDates = (s: string): string[] => [...s.matchAll(FULL_DATE_RE)].map((m) => m[0])

/** Short dates 'MM-DD' not preceded by 'YYYY-' and not part of a time or a longer number (X2). */
export function bareShortDates(s: string): string[] {
  const out: string[] = []
  const re = /(?<![\d-])(\d{2})-(\d{2})(?![\d:-])/g
  for (const m of s.matchAll(re)) {
    const mm = Number(m[1])
    const dd = Number(m[2])
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) out.push(m[0])
  }
  return out
}

/**
 * Inclusive period ends (R2): `<date>~<date>`, `~<date>`, `<date>..<date>` and the old
 * `in orb to` / `in force since` wording. Age ranges such as `31~40` are not dates.
 */
export function inclusiveEnds(s: string): string[] {
  const out: string[] = []
  for (const m of s.matchAll(/(?:\d{4}-)?\d{2}-\d{2}\s*(?:~|\.\.)\s*(?:\d{4}-)?\d{2}-\d{2}/g))
    out.push(m[0])
  for (const m of s.matchAll(/\bin orb to\b|\bin force since\b/g)) out.push(m[0])
  return out
}

/**
 * The text without the two blocks whose header defines its own `A~B = from A through B` (chat10
 * r3): the `## AT A GLANCE` / `## 한눈에` section and the heavy-runs lines (header + indented rows).
 * R2 (no inclusive ends, no `~date`) still holds everywhere else.
 */
export function withoutRangeBlocks(s: string): string {
  const out: string[] = []
  let inGlance = false
  let inHeavy = false
  for (const line of s.split('\n')) {
    if (/^##\s/.test(line)) inGlance = /^##\s+(AT A GLANCE|한눈에)/.test(line)
    if (inHeavy && !/^\s/.test(line)) inHeavy = false
    if (/^(heavy runs|무거운 구간) \(A~B = /.test(line)) inHeavy = true
    if (inGlance || inHeavy) continue
    out.push(line)
  }
  return out.join('\n')
}

/**
 * The engine's own verdict blocks (rich counselor). Destiny: `## LIFE MAP` / `## YEAR TABLE`
 * (KO `## 평생 흐름` / `## 해마다`). Compat: every `== … (decided in code) ==` block (KO
 * `== … (코드가 …) ==`) and the per-turn `## COUPLE YEAR DETAIL` / `## 커플 그해 달마다`. Their
 * rows are verdicts graded in code, like the MONTHS AHEAD tails, and their headers define
 * `from~through` ranges, so R2 and the no-verdict-words rule do not apply to them.
 */
const CODE_DECIDED_HEAD =
  /^(## (LIFE MAP|YEAR TABLE|평생 흐름|해마다|COUPLE YEAR DETAIL|커플 그해 달마다)(?= |$)|== .*\((decided in code|코드가 [^)]*)\) ==$)/

function splitCodeDecided(s: string): { rest: string[]; blocks: string[] } {
  const rest: string[] = []
  const blocks: string[] = []
  let inBlock = false
  for (const line of s.split('\n')) {
    if (/^(## |== |<\/?\w+>$)/.test(line)) inBlock = CODE_DECIDED_HEAD.test(line)
    ;(inBlock ? blocks : rest).push(line)
  }
  return { rest, blocks }
}

/** The text without the code-decided verdict blocks (see `CODE_DECIDED_HEAD`). */
export const withoutCodeDecided = (s: string): string => splitCodeDecided(s).rest.join('\n')

/** Only the code-decided verdict blocks (see `CODE_DECIDED_HEAD`). */
export const codeDecidedBlocks = (s: string): string => splitCodeDecided(s).blocks.join('\n')

/** The A~B ranges inside the `withoutRangeBlocks` blocks — each one a full date (or `now`/`지금`) to a full date. */
export function rangeBlockSpans(s: string): string[] {
  const kept = new Set(withoutRangeBlocks(s).split('\n'))
  const out: string[] = []
  for (const line of s.split('\n')) {
    if (kept.has(line)) continue
    for (const m of line.matchAll(/(?:now|지금|[^\s(]*\d)~(?:past )?[^\s),]+/g)) out.push(m[0])
  }
  return out
}

/** Prototype token heuristic (ctx-raw/tok.py): ASCII / 3.8 + 1.2 per non-ASCII char. */
export function estimateTokens(s: string): number {
  let ascii = 0
  let all = 0
  for (const ch of s) {
    all++
    if (ch.charCodeAt(0) < 128) ascii++
  }
  return Math.round(ascii / 3.8 + (all - ascii) * 1.2)
}

export const duplicates = (keys: string[]): string[] => {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const k of keys) (seen.has(k) ? dup : seen).add(k)
  return [...dup]
}

// ─── transit items (shared by destiny and compat) ───

export interface DatedPass {
  ymd: string
  retro: boolean
}

export interface TransitItem {
  /** in-orb row, fast-exact list item, slow-exact list row. */
  kind: 'inorb' | 'fast' | 'slow'
  body: string
  aspect: string
  target: string
  /** `~Target`: the natal point varies over the birth day (time unknown). */
  targetVaries: boolean
  /** In-orb rows: today's orb (deg). */
  orb?: number
  /** Exact instants' civil dates (in-orb `exact …`, fast list date, slow list dates). */
  exacts: DatedPass[]
  /** In-orb rows: `station <d>` dates. */
  stations: string[]
  /** In-orb rows: `leaves orb <d>`. */
  leavesOrb?: string
  raw: string
}

/** `Body(t) [aspect] Target` — targets that share every date are grouped `Sun/~Venus`. */
const MENTION_RE = new RegExp(
  `(${BODY})\\(t\\) \\[(${ASPECT})\\] (~?[A-Za-z.]+(?:/~?[A-Za-z.]+)*)`,
  'g'
)

/**
 * Transit items of an in-orb row or a fast-exact line (slow exact rows: slowByBodyItems).
 * `kind` decides how the trailing text is read; `lineDate` is the leading date of a
 * fast-exact line.
 */
export function transitItems(
  line: string,
  kind: 'inorb' | 'fast',
  lineDate?: string
): TransitItem[] {
  const ms = [...line.matchAll(MENTION_RE)]
  const out: TransitItem[] = []
  ms.forEach((m, i) => {
    const start = m.index!
    const end = i + 1 < ms.length ? ms[i + 1].index! : line.length
    const seg = line.slice(start, end).replace(/[\s·|]+$/, '')
    const tail = seg.slice(m[0].length)
    const item: TransitItem = {
      kind,
      body: m[1],
      aspect: m[2],
      target: '',
      targetVaries: false,
      exacts: [],
      stations: [],
      raw: seg,
    }
    const orb = /^\s+(\d+(?:\.\d+)?)°/.exec(tail)
    if (kind === 'inorb') {
      if (orb) item.orb = Number(orb[1])
      for (const e of tail.matchAll(new RegExp(`\\bexact ((?:${D})(?:, ${D})*)`, 'g')))
        for (const d of e[1].split(', ')) item.exacts.push({ ymd: d, retro: false })
      for (const s of tail.matchAll(new RegExp(`\\bstation (${D})`, 'g'))) item.stations.push(s[1])
      const lo = new RegExp(`leaves orb (${D})`).exec(tail)
      if (lo) item.leavesOrb = lo[1]
    } else {
      if (!lineDate) throw new Error(`fast exact without a line date: ${line}`)
      item.exacts.push({ ymd: lineDate, retro: /\sR$/.test(seg) })
    }
    // one item per target of a grouped row (same body, aspect and dates)
    for (const tgt of m[3].split('/')) {
      out.push({
        ...item,
        target: tgt.replace(/^~/, ''),
        targetVaries: tgt.startsWith('~'),
        exacts: item.exacts.map((e) => ({ ...e })),
        stations: [...item.stations],
      })
    }
  })
  return out
}

/**
 * Slow-exact row grouped by body (destiny and compat share it):
 * `  Jupiter(t): [square] Fortune <d> R, <d> · [trine] Sun/~Venus <d>`.
 * One item per (aspect, target); targets sharing every date are grouped `Sun/~Venus`.
 */
/**
 * Time-unknown `~Moon` range windows (F2) — `  Neptune(t) [square] ~Moon: in range now · leaves
 * range 2027-01-25 · noon exact 2027-04-23 R` under `slow transits to ~Moon (…):`.
 */
export interface MoonArcRow {
  body: string
  aspect: string
  inAtStart: boolean
  events: Array<{ kind: 'enter' | 'leave' | 'noonExact'; ymd: string; retro: boolean }>
  raw: string
}

export function moonArcRow(line: string): MoonArcRow | null {
  const m = /^\s*(\w+)\(t\) \[(\w+)\] ~Moon: (.*)$/.exec(line)
  if (!m) return null
  const events: MoonArcRow['events'] = []
  let inAtStart = false
  for (const part of m[3].split(' · ')) {
    const p = part.trim()
    if (p === 'in range now') {
      inAtStart = true
      continue
    }
    const e = new RegExp(`^(enters range|leaves range|noon exact) (${D})( R)?$`).exec(p)
    if (!e) continue
    const kind = e[1] === 'enters range' ? 'enter' : e[1] === 'leaves range' ? 'leave' : 'noonExact'
    events.push({ kind, ymd: e[2], retro: !!e[3] })
  }
  return { body: m[1], aspect: m[2], inAtStart, events, raw: line.trim() }
}

const moonArcRows = (rows: string[]): MoonArcRow[] =>
  rows.map(moonArcRow).filter((r): r is MoonArcRow => !!r)

export function slowByBodyItems(line: string): TransitItem[] {
  const m = new RegExp(`^\\s*(${BODY})\\(t\\): (.*)$`).exec(line)
  if (!m) return []
  const body = m[1]
  return splitTop(m[2], ' · ').flatMap((part) => {
    const pm = new RegExp(`^\\[(${ASPECT})\\] (~?[A-Za-z.]+(?:/~?[A-Za-z.]+)*) (.*)$`).exec(
      part.trim()
    )
    if (!pm) return []
    const exacts = [...pm[3].matchAll(new RegExp(`(${D})( R)?`, 'g'))].map((d) => ({
      ymd: d[1],
      retro: !!d[2],
    }))
    return pm[2].split('/').map(
      (tgt): TransitItem => ({
        kind: 'slow',
        body,
        aspect: pm[1],
        target: tgt.replace(/^~/, ''),
        targetVaries: tgt.startsWith('~'),
        exacts: exacts.map((e) => ({ ...e })),
        stations: [],
        raw: `${body}(t) ${part.trim()}`,
      })
    )
  })
}

export interface StationItem {
  body: string
  kind: 'R' | 'D'
  ymd: string
}

export function stationItems(line: string): StationItem[] {
  const body = line.includes(':') ? line.slice(line.indexOf(':') + 1) : line
  return [...body.matchAll(new RegExp(`(${BODY}) ([RD]) (${D})`, 'g'))].map((m) => ({
    body: m[1],
    kind: m[2] as 'R' | 'D',
    ymd: m[3],
  }))
}

export interface EclipseContact {
  target: string
  targetVaries: boolean
  aspect: string
  orb: number
}

export interface EclipseRow {
  ymd: string
  /** e.g. 'annular solar', 'penumbral lunar'. */
  kind: string
  sign: string
  deg: number
  /** Destiny: one side. Compat: per side. */
  contacts: EclipseContact[]
  sides?: { A: EclipseContact[]; B: EclipseContact[]; Araw: string; Braw: string }
  house?: number
  raw: string
}

const CONTACT_RE = /(~?)([A-Za-z.]+) \[(\w+)\] (\d+(?:\.\d+)?)°/g
const contactsOf = (s: string): EclipseContact[] =>
  [...s.matchAll(CONTACT_RE)].map((m) => ({
    target: m[2],
    targetVaries: m[1] === '~',
    aspect: m[3],
    orb: Number(m[4]),
  }))

export function eclipseRow(line: string): EclipseRow | null {
  const m = new RegExp(
    `^\\s*(${D}) ((?:total|annular|partial|hybrid|penumbral) (?:solar|lunar)) (${SIGN}) (\\d+)°:? ?(.*)$`
  ).exec(line)
  if (!m) return null
  const rest = m[5]
  const row: EclipseRow = {
    ymd: m[1],
    kind: m[2],
    sign: m[3],
    deg: Number(m[4]),
    contacts: [],
    raw: line.trim(),
  }
  const sides = /(?:^|\s)A:? (.*?) \| B:? (.*)$/.exec(rest)
  if (sides) {
    row.sides = { A: contactsOf(sides[1]), B: contactsOf(sides[2]), Araw: sides[1], Braw: sides[2] }
  } else {
    row.contacts = contactsOf(rest)
  }
  const h = /\(eclipse@H(\d+)\)/.exec(rest)
  if (h) row.house = Number(h[1])
  return row
}

// ─── saju rows ───

export interface MonthRow {
  ymd: string
  pillar: string
  tenGods: string | null
  /** Destiny: the relation tokens. Compat: per side. */
  relations: string
  sides?: { A: string; B: string }
  /** `void X` branches flagged on the row (destiny) or per side (compat). */
  voids: string[]
  voidSides?: { A: boolean; B: boolean }
  /**
   * R8 pointer row: the month pillar equals the (next) annual pillar, so the row points at the
   * annual row instead of repeating its relations — `same natal relations as next annual 丁未
   * above` (destiny) / `A, B: same natal relations as the annual 丙午 row above` (compat).
   */
  sameAsAnnual?: string
  /** The engine's verdict tail on the row (destiny rows; null on compat rows). */
  verdict: { tone: string; reasons: string | null } | null
  /** The 寅 row's `(Ipchun: the saju year turns; not Lunar New Year)` tag. */
  ipchun: boolean
  raw: string
}

const SAME_AS_ANNUAL = new RegExp(
  `same natal relations as (?:the )?(?:next )?annual (${P})(?: row)? above`
)

/** A `== COUPLE MONTHS (decided in code) ==` row (compat). */
export interface CoupleMonthRow {
  ymd: string
  pillar: string
  now: boolean
  /** both+ · clear · A- · B- · both- */
  tag: string
  /** What the month branch does to each spouse seat: union, clash, punishment, harm. */
  seats: { A: string[]; B: string[] }
  /** 'trine' (completes a trine with both day branches) · 'tieShaken'. */
  pair: string[]
  commit: boolean
  raw: string
}

export function coupleMonthRow(line: string): CoupleMonthRow | null {
  const m = new RegExp(`^(${D}) (${P})( \\(now\\))? (both\\+|clear|A-|B-|both-)(.*)$`).exec(
    line.trim()
  )
  if (!m) return null
  const parts = m[5].split(' · ').slice(1)
  const seats: CoupleMonthRow['seats'] = { A: [], B: [] }
  const seat = parts.find((x) => x.startsWith('seat '))
  if (seat)
    for (const side of seat.slice(5).split(', ')) {
      const [who, kinds] = side.split(' ')
      if (who === 'A' || who === 'B') seats[who] = kinds.split('+')
    }
  return {
    ymd: m[1],
    pillar: m[2],
    now: !!m[3],
    tag: m[4],
    seats,
    pair: [
      ...(parts.includes('pair trine') ? ['trine'] : []),
      ...(parts.includes('tie shaken') ? ['tieShaken'] : []),
    ],
    commit: parts.includes('commit'),
    raw: line.trim(),
  }
}

export function monthRow(line: string): MonthRow | null {
  const m = new RegExp(`^\\s*(${D}) (${P})(?: \\(([^)]*)\\))?:? ?(.*)$`).exec(stripVerdict(line))
  if (!m) return null
  const rest = m[4]
  const row: MonthRow = {
    ymd: m[1],
    pillar: m[2],
    tenGods: m[3] ?? null,
    relations: rest,
    voids: [...rest.matchAll(new RegExp(`\\bvoid ([${BRANCHES}])`, 'g'))].map((v) => v[1]),
    verdict: verdictOf(line),
    ipchun: IPCHUN_TAG_RE.test(line),
    raw: line.trim(),
  }
  const same = SAME_AS_ANNUAL.exec(rest)
  if (same) {
    row.sameAsAnnual = same[1]
    return row
  }
  const sides = /^A(?: \([^)]*\))?:? (.*?) \| B(?: \([^)]*\))?:? (.*)$/.exec(rest)
  if (sides) {
    row.sides = { A: sides[1], B: sides[2] }
    row.voidSides = { A: /\bvoid\b/.test(sides[1]), B: /\bvoid\b/.test(sides[2]) }
  }
  return row
}

export interface DailyRow {
  ymd: string
  weekday: string
  /** Tagged `today` — the user's (viewer's) local today; the birth-tz today when no viewer date is printed (H4). */
  today: boolean
  /** Tagged `tomorrow` — the day after the tagged today. */
  tomorrow: boolean
  pillar: string
  tenGods: string | null
  relations: string
  voids: string[]
  /** The engine's day verdict (chat10), as on the month rows. */
  verdict: { tone: string; reasons: string | null } | null
  raw: string
}

export function dailyRow(line: string): DailyRow | null {
  const m = new RegExp(`^(${D})\\b(.*?)\\s(${P})(?=\\s|$)(.*)$`).exec(stripVerdict(line).trim())
  if (!m) return null
  const wd = /(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.exec(m[2])
  const rest = m[4]
  const tg = /^\s*\(([^)]*)\)/.exec(rest)
  // `(today)` / `(tomorrow)` — tags are '; '-joined inside one paren.
  const tags = (/\(([^)]*)\)/.exec(m[2])?.[1] ?? '').split(';').map((t) => t.trim())
  return {
    ymd: m[1],
    weekday: wd ? wd[1] : '',
    today: tags.includes('today'),
    tomorrow: tags.includes('tomorrow'),
    pillar: m[3],
    tenGods: tg ? tg[1] : null,
    relations: rest.replace(/^\s*\([^)]*\)/, '').replace(/^\s*·\s*/, ''),
    voids: [...rest.matchAll(new RegExp(`\\bvoid ([${BRANCHES}])`, 'g'))].map((v) => v[1]),
    verdict: verdictOf(line),
    raw: line.trim(),
  }
}

/**
 * One `## AT A GLANCE` item: a range of months `A~B` or a whole saju year, with its tails. For a
 * range, `key` is its first day and `start`/`end` its first and last day (both full dates).
 */
export interface GlanceItem {
  /** `YYYY-MM-DD` (a range opening that day) or `year 2027` / `2027년 전체`. */
  key: string
  start?: string
  end?: string
  light: boolean
  weak: boolean
  /** Tagged as sitting in a pressing month (or year) — on the warmth/mixed items and partner signs. */
  pressing: boolean
  /** Tagged now (the range holds the current month). */
  now: boolean
  /** An act item's sky tail: the slow planets over it, as printed (`Saturn`, `Neptune`). */
  sky: string[]
}
export interface Glance {
  /** `year by year`: tone and range of each saju year listed. */
  years: Array<{
    year: number
    tone: string
    start: string
    end: string
    now: boolean
    /** The year's reasons (or its 'nothing helps' note) and void tail, as printed. */
    reasons: string[]
  }>
  /**
   * `month by month` runs, in order: tone + the first and last day of the run, and the whole hard
   * stretch (its first day) when the run sits inside a longer one.
   */
  runs: Array<{ tone: string; start: string; end: string; now: boolean; stretch: string | null }>
  /** `hard stretches`: first and last day, plus the easier months joined inside. */
  stretches: Array<{ start: string; end: string; now: boolean; between: string[] }>
  /**
   * Per part of life (`love and people`, `work`, … / KO labels): items by mark (`friction`, `mixed`,
   * `warmth`, `none` = no help, `act` = the months to act in; `actNone` when it says none).
   */
  areas: Map<string, Partial<Record<string, GlanceItem[]>>>
  partner: GlanceItem[]
  /** `next 14 days`: the supportive and pressing days, by tone word as printed. */
  days: Array<{ tone: string; ymd: string; weak: boolean }>
  /** The month note on the `next 14 days` head (`pressing month through <d>`), as printed. */
  daysMonth: string | null
  /** The current ten-year cycle's pillar when it is a partner sign. */
  decadePartner: string | null
  lines: string[]
}

/** `A~B` → both ends as full dates (a year-less `MM-DD` end is read inside A's year). */
const SPAN = `${D}~(?:${D}|\\d{2}-\\d{2})`
export function glanceSpan(span: string): { start: string; end: string } | null {
  const m = new RegExp(`^(${D})~(${D}|\\d{2}-\\d{2})$`).exec(span.trim())
  if (!m) return null
  return { start: m[1], end: m[2].length === 5 ? `${m[1].slice(0, 4)}-${m[2]}` : m[2] }
}
const GLANCE_ITEM_RE = new RegExp(`^(${SPAN}|year \\d{4}|\\d{4}년 전체)(?: \\(([^)]*)\\))?$`)
const glanceItem = (s: string): GlanceItem | null => {
  const m = GLANCE_ITEM_RE.exec(s.trim())
  if (!m) return null
  const tails = (m[2] ?? '').split(';').map((t) => t.trim())
  const span = glanceSpan(m[1])
  return {
    key: span ? span.start : m[1],
    ...(span ?? {}),
    light: tails.includes('light') || tails.includes('약하게'),
    weak: tails.includes('weak for new starts') || tails.includes('새로 시작하기엔 약함'),
    pressing: tails.some((t) => /^(pressing (month|year)|버거운 (달|해))$/.test(t)),
    now: tails.includes('now') || tails.includes('지금'),
    sky: tails
      .filter((t) => /^(sky|하늘) /.test(t))
      .flatMap((t) => t.replace(/^(sky|하늘) /, '').split(/ and |·/)),
  }
}
const GLANCE_MARKS = new Map([
  ['friction', 'friction'],
  ['mixed', 'mixed'],
  ['warmth', 'warmth'],
  ['마찰', 'friction'],
  ['섞임', 'mixed'],
  ['온기', 'warmth'],
  ['no help', 'none'],
  ['도움 없음', 'none'],
  ['act', 'act'],
  ['움직일 때', 'act'],
])

/** `## AT A GLANCE` / `## 한눈에` (null when the block is absent). */
export function glance(daily: string): Glance | null {
  const lines = [...section(daily, 'AT A GLANCE'), ...section(daily, '한눈에')]
  if (!lines.length) return null
  const out: Glance = {
    years: [],
    runs: [],
    stretches: [],
    areas: new Map(),
    partner: [],
    days: [],
    daysMonth: null,
    decadePartner: null,
    lines,
  }
  for (const line of lines) {
    const colon = line.indexOf(': ')
    if (colon < 0) continue
    const head = line.slice(0, colon).trim()
    const body = line.slice(colon + 2)
    if (/^(year by year|해마다)$/.test(head)) {
      for (const part of body.split(' · ')) {
        // `2027 steady <d>~<d> (now; nothing helps or pushes against it)` — tails: now, reasons, void
        const m = new RegExp(`^(\\d{4}) (\\S+) (${SPAN})(?: \\(([^)]*)\\))?$`).exec(part.trim())
        if (!m) continue
        const tails = (m[4] ?? '').split('; ').map((t) => t.trim())
        out.years.push({
          year: +m[1],
          tone: m[2],
          ...glanceSpan(m[3])!,
          now: tails.includes('now') || tails.includes('지금'),
          reasons: tails.filter((t) => t && t !== 'now' && t !== '지금'),
        })
      }
    } else if (/^(month by month|달마다)$/.test(head)) {
      for (const part of body.split(' · ')) {
        // `pressing <d>~<d> (now; hard stretch <d>~<d>)` — tails: now, the stretch it sits in
        const m = new RegExp(`^(\\S+) (${SPAN})(?: \\(([^)]*)\\))?$`).exec(part.trim())
        if (!m) continue
        const tails = (m[3] ?? '').split('; ').map((t) => t.trim())
        const st = tails.find((t) => /^(hard stretch|힘든 구간) /.test(t))
        out.runs.push({
          tone: m[1],
          ...glanceSpan(m[2])!,
          now: tails.includes('now') || tails.includes('지금'),
          stretch: st
            ? (glanceSpan(st.replace(/^(hard stretch|힘든 구간) /, ''))?.start ?? null)
            : null,
        })
      }
    } else if (/^(hard stretches|힘든 구간)(?=\s|$)/.test(head)) {
      for (const part of body.split(' · ')) {
        const m = new RegExp(`^(${SPAN})(?: \\(([^)]*)\\))?$`).exec(part.trim())
        if (!m) continue
        const tails = (m[2] ?? '').split('; ').map((t) => t.trim())
        out.stretches.push({
          ...glanceSpan(m[1])!,
          now: tails.includes('now') || tails.includes('지금'),
          // `<d>~<d> mixed inside it` / `<d>~<d> 섞임도 그 안`
          between: tails
            .map((t) => glanceSpan(t.split(' ')[0])?.start)
            .filter((x): x is string => !!x),
        })
      }
    } else if (/^(next \d+ days|앞으로 \d+일)(?: \(|$)/.test(head)) {
      out.daysMonth = /\((.*)\)$/.exec(head)?.[1] ?? null
      for (const part of body.split(' · ')) {
        const sp = part.indexOf(' ')
        out.days.push(
          ...part
            .slice(sp + 1)
            .split(', ')
            .map((x) => ({ tone: part.slice(0, sp), ymd: x.slice(0, 10), weak: /\(/.test(x) }))
        )
      }
    } else if (/^(partner signs|배우자 별)$/.test(head)) {
      const parts = body.split(', ')
      const decade = /^(?:ten-year cycle|대운) (\S{2}) \((?:now|지금)\)$/.exec(parts[0] ?? '')
      out.decadePartner = decade ? decade[1] : null
      out.partner = parts
        .slice(decade ? 1 : 0)
        .map(glanceItem)
        .filter((x): x is GlanceItem => !!x)
    } else {
      const byMark: Partial<Record<string, GlanceItem[]>> = {}
      for (const part of body.split(' · ')) {
        const two = /^(no help|도움 없음|움직일 때) /.exec(part)
        const sp = two ? two[0].length - 1 : part.indexOf(' ')
        const mark = GLANCE_MARKS.get(part.slice(0, sp))
        if (!mark) continue
        const rest = part.slice(sp + 1)
        if (mark === 'act' && /^(none|없음)$/.test(rest)) {
          byMark.actNone = []
          continue
        }
        byMark[mark] = rest
          .split(', ')
          .map(glanceItem)
          .filter((x): x is GlanceItem => !!x)
      }
      out.areas.set(head, byMark)
    }
  }
  return out
}

/** `<alt> if born before HH:MM` / `<alt> if born HH:MM or later` (time-unknown pillar note). */
export interface PillarAltNote {
  alt: string
  hm: string
  /** The alternative applies before the switch (true) or from it on (false). */
  before: boolean
}

export function pillarAltNotes(s: string): PillarAltNote[] {
  const out: PillarAltNote[] = []
  for (const m of s.matchAll(
    new RegExp(`(${P}) if born (before )?(\\d{2}:\\d{2})( or later)?`, 'g')
  ))
    out.push({ alt: m[1], hm: m[3], before: !!m[2] && !m[4] })
  return out
}

// ─── astro points ───

export interface DegPoint {
  sign: string
  deg: number
  min: number
}

const SIGN_LIST = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
]
export const lonOfPoint = (p: DegPoint): number =>
  SIGN_LIST.indexOf(p.sign) * 30 + p.deg + p.min / 60

/** `Moon~ Gemini 19°32'–Cancer 2°08' … (noon Gemini 25°52')` (the start sign repeats when omitted). */
export function moonRange(
  s: string
): { start: DegPoint; end: DegPoint; noon: DegPoint | null } | null {
  const m = new RegExp(
    `Moon~ (${SIGN}) (\\d+)°(?:(\\d+)')?\\s*[–-]\\s*(?:(${SIGN}) )?(\\d+)°(?:(\\d+)')?`
  ).exec(s)
  if (!m) return null
  const noon = new RegExp(`noon (${SIGN}) (\\d+)°(?:(\\d+)')?`).exec(s.slice(m.index))
  return {
    start: { sign: m[1], deg: Number(m[2]), min: Number(m[3] ?? 0) },
    end: { sign: m[4] ?? m[1], deg: Number(m[5]), min: Number(m[6] ?? 0) },
    noon: noon ? { sign: noon[1], deg: Number(noon[2]), min: Number(noon[3] ?? 0) } : null,
  }
}

/** `P-Moon~ Scorpio 2°–15°` / `P-Moon~ Libra 28°–Scorpio 11°`. */
export function progressedRange(
  s: string,
  body: 'Sun' | 'Moon'
): { start: DegPoint; end: DegPoint } | null {
  const m = new RegExp(
    `P-${body}~ (${SIGN}) (\\d+)°(?:(\\d+)')?\\s*[–-]\\s*(?:(${SIGN}) )?(\\d+)°(?:(\\d+)')?`
  ).exec(s)
  if (!m) return null
  return {
    start: { sign: m[1], deg: Number(m[2]), min: Number(m[3] ?? 0) },
    end: { sign: m[4] ?? m[1], deg: Number(m[5]), min: Number(m[6] ?? 0) },
  }
}

// ─── destiny ───

export interface ProfectionPart {
  age: number
  house: number
  sign: string
  lord: string
  lordSign: string
  lordHouse: number
  from: string
}

export interface ZrPart {
  level: 1 | 2
  sign: string
  from: string
  tags: string | null
  next: { sign: string; from: string } | null
}

export interface DestinyParsed {
  stable: string
  /** The `<daily_context>` text as given. */
  dailyText: string
  header: string | null
  today: string | null
  clockTz: string | null
  /** `· viewer's local date: <d> (<tz>)` on the # Today line, when the viewer's date differs. */
  viewer: { ymd: string; tz: string } | null
  natalPillars: { year?: string; month?: string; day?: string; hour?: string | null; raw: string[] }
  dayAlt: PillarAltNote[]
  natalMoon: ReturnType<typeof moonRange>
  daeunNow: {
    pillar: string
    /** The printed from-date (F4: the precise turn, or the whole-age date in the gap). */
    from: string
    /** `from around <d>` — the precise turn. */
    around: boolean
    /** The gap note's `exact turn around <d>` (the whole-age date passed, the precise turn not). */
    exactTurn: string | null
    next: { pillar: string; from: string } | null
  } | null
  annual: {
    year: number
    pillar: string
    from: string
    next: { year: number; pillar: string; from: string; relations: string | null } | null
    raw: string
  } | null
  monthly: {
    pillar: string
    from: string
    beganToday: boolean
    next: { pillar: string; from: string } | null
    raw: string
  } | null
  transits: TransitItem[]
  fastExacts: TransitItem[]
  slowExacts: TransitItem[]
  /** Time-unknown `~Moon` range windows (empty when the birth time is known). */
  moonArc: MoonArcRow[]
  stations: StationItem[]
  stationLines: number
  eclipses: EclipseRow[]
  solarReturn: { inForce: string; next: string; chart: string; raw: string } | null
  progression: string | null
  profection: { cur: ProfectionPart; next: ProfectionPart | null; raw: string } | null
  zr: { parts: ZrPart[]; raw: string } | null
  monthsAhead: MonthRow[]
  daily: DailyRow[]
}

const profPart = (s: string): ProfectionPart | null => {
  const m = new RegExp(
    `age (\\d+) H(\\d+) (${SIGN})(?: \\([^)]*\\))?, lord (\\w+) \\((${SIGN}) H(\\d+)\\) from (${D})`
  ).exec(s)
  return m
    ? {
        age: Number(m[1]),
        house: Number(m[2]),
        sign: m[3],
        lord: m[4],
        lordSign: m[5],
        lordHouse: Number(m[6]),
        from: m[7],
      }
    : null
}

export function parseDestiny(stableContext: string, dailyContext: string): DestinyParsed {
  const stable = extractTagged(stableContext, 'birth_data')[0] ?? stableContext
  const daily = extractTagged(dailyContext, 'daily_context')[0] ?? dailyContext
  const header = daily.split('\n').find((l) => l.startsWith('# ')) ?? null
  const today = header ? (new RegExp(D).exec(header)?.[0] ?? null) : null
  const clockTz = header
    ? (/([A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?|UTC)/.exec(header)?.[1] ?? null)
    : null
  const vm = header ? new RegExp(`viewer's local date: (${D}) \\(([^)]+)\\)`).exec(header) : null
  const viewer = vm ? { ymd: vm[1], tz: vm[2] } : null

  const pillarLines = subBlock(section(stable, 'SAJU'), /^pillars:/).rows
  const pick = (k: string) => {
    const l = pillarLines.find((x) => new RegExp(`^\\s*${k}\\b`).test(x))
    return l ? (new RegExp(P).exec(l)?.[0] ?? null) : undefined
  }
  const natalPillars = {
    year: pick('year') ?? undefined,
    month: pick('month') ?? undefined,
    day: pick('day') ?? undefined,
    hour: pick('hour') ?? null,
    raw: pillarLines,
  }
  const dayLine = pillarLines.find((x) => /^\s*day\b/.test(x)) ?? ''
  const dayAlt = pillarAltNotes(dayLine)
  const natalMoon = moonRange(stable)

  const timing = section(daily, 'TIMING')
  const line = (re: RegExp) => timing.find((l) => re.test(l.trim()))?.trim() ?? null

  const dn = line(/^daeun now /)
  const dnm = dn
    ? new RegExp(
        `^daeun now (${P}).*? from (around )?(${D})(?: \\(exact turn around (${D})[^)]*\\))?(?: \\(began today\\))?(?: · next (${P}) from (?:around )?(${D}))?`
      ).exec(dn)
    : null
  const daeunNow = dnm
    ? {
        pillar: dnm[1],
        from: dnm[3],
        around: !!dnm[2],
        exactTurn: dnm[4] ?? null,
        next: dnm[5] ? { pillar: dnm[5], from: dnm[6] } : null,
      }
    : null

  const anRaw = line(/^Annual /)
  const an = anRaw ? stripVerdict(anRaw) : null
  const anm = an
    ? new RegExp(
        `^Annual (\\d{4}) (${P})(?: \\([^)]*\\))? from (${D})(?: · next (\\d{4}) (${P})(?: \\([^)]*\\))? from (${D})(?:(?::| · (?:${P}) to natal:)\\s*(.*))?)?`
      ).exec(an)
    : null
  const annual = anm
    ? {
        year: Number(anm[1]),
        pillar: anm[2],
        from: anm[3],
        next: anm[4]
          ? { year: Number(anm[4]), pillar: anm[5], from: anm[6], relations: anm[7] ?? null }
          : null,
        raw: anRaw!,
      }
    : null

  const moRaw = line(/^Monthly /)
  const mo = moRaw ? stripVerdict(moRaw) : null
  const mom = mo
    ? new RegExp(
        `^Monthly (${P})(?: \\([^)]*\\))? from (${D})( \\(began today\\))?(?: · next (${P}) from (${D}))?`
      ).exec(mo)
    : null
  const monthly = mom
    ? {
        pillar: mom[1],
        from: mom[2],
        beganToday: !!mom[3],
        next: mom[4] ? { pillar: mom[4], from: mom[5] } : null,
        raw: moRaw!,
      }
    : null

  const transits = subBlock(timing, /^transits\b/).rows.flatMap((l) => transitItems(l, 'inorb'))
  const fastExacts = subBlock(timing, /^fast exacts\b/).rows.flatMap((l) => {
    const d = new RegExp(`^\\s*(${D})`).exec(l)
    return d ? transitItems(l, 'fast', d[1]) : []
  })
  const slowExacts = subBlock(timing, /^slow exacts\b/).rows.flatMap(slowByBodyItems)
  const moonArc = moonArcRows(subBlock(timing, /^slow transits to ~Moon\b/).rows)
  const stationLinesAll = timing.filter((l) => /^stations\b/.test(l.trim()))
  const stations = stationLinesAll.flatMap(stationItems)
  const eclipses = subBlock(timing, /^eclipses\b/)
    .rows.map(eclipseRow)
    .filter((r): r is EclipseRow => !!r)

  const sr = line(/^solar return /)
  const srm = sr
    ? new RegExp(`^solar return (${D}) \\(in force[^)]*\\)(?::? (.*?))? · next return (${D})`).exec(
        sr
      )
    : null
  const solarReturn = srm ? { inForce: srm[1], chart: srm[2] ?? '', next: srm[3], raw: sr! } : null

  const progression = line(/^progression:/)

  const pf = line(/^Profection:/)
  let profection: DestinyParsed['profection'] = null
  if (pf) {
    const [curS, nextS] = pf.split(/ · next /)
    const cur = profPart(curS)
    if (cur) profection = { cur, next: nextS ? profPart(nextS) : null, raw: pf }
  }

  const zl = line(/^ZR Spirit:/)
  let zr: DestinyParsed['zr'] = null
  if (zl) {
    const parts: ZrPart[] = []
    for (const m of zl.matchAll(
      new RegExp(`(?<!next )L([12]) (${SIGN}) from (${D})(?: \\(([^)]*)\\))?`, 'g')
    )) {
      const nx = new RegExp(`next L${m[1]} (${SIGN}) from (${D})`).exec(zl)
      parts.push({
        level: Number(m[1]) as 1 | 2,
        sign: m[2],
        from: m[3],
        tags: m[4] ?? null,
        next: nx ? { sign: nx[1], from: nx[2] } : null,
      })
    }
    zr = { parts, raw: zl }
  }

  const monthsAhead = section(daily, 'MONTHS AHEAD')
    .map(monthRow)
    .filter((r): r is MonthRow => !!r)
  const dailyRows = section(daily, 'DAILY')
    .map(dailyRow)
    .filter((r): r is DailyRow => !!r)

  return {
    stable,
    dailyText: daily,
    header,
    today,
    clockTz,
    viewer,
    natalPillars,
    dayAlt,
    natalMoon,
    daeunNow,
    annual,
    monthly,
    transits,
    fastExacts,
    slowExacts,
    moonArc,
    stations,
    stationLines: stationLinesAll.length,
    eclipses,
    solarReturn,
    progression,
    profection,
    zr,
    monthsAhead,
    daily: dailyRows,
  }
}

// ─── compat ───

export interface NatalCoreSide {
  pillars: string[]
  hourUnknown: boolean
  sun: { sign: string; deg: number | null } | null
  moon: {
    varies: boolean
    sign: string | null
    deg: number | null
    range: ReturnType<typeof moonRange>
  }
  asc: { sign: string; deg: number | null } | 'unknown' | null
  /** Mercury/Venus/Mars — sign (or 'A/B' across a cusp when the time is unknown) and natal house. */
  inner: Record<'Mercury' | 'Venus' | 'Mars', { sign: string; house: number | null } | null>
  raw: string
}

export interface CompatParsed {
  text: string
  meta: { A: string | null; B: string | null }
  natalCore: { A: NatalCoreSide | null; B: NatalCoreSide | null }
  timingHeader: string | null
  clockTz: string | null
  today: string | null
  timing: string[]
  daeun: {
    A: { pillar: string; from: string; next: { pillar: string; from: string } | null } | null
    B: { pillar: string; from: string; next: { pillar: string; from: string } | null } | null
    raw: string | null
  }
  annual: {
    year: number
    pillar: string
    from: string
    next: { year: number; pillar: string; from: string } | null
    raw: string
  } | null
  month: {
    pillar: string
    from: string
    beganToday: boolean
    next: { pillar: string; from: string } | null
    raw: string
  } | null
  /** `  <干支> A (…): … | B (…): …` relation lines (current/next annual, current month). */
  pillarRelations: Array<{ pillar: string; A: string; B: string; raw: string }>
  /** Older text only — the raw `months ahead` rows (now `coupleMonths`). */
  monthsAhead: MonthRow[]
  /** `== COUPLE MONTHS (decided in code) ==`: this month and the next 12. */
  coupleMonths: CoupleMonthRow[]
  eclipses: EclipseRow[]
  stations: StationItem[]
  stationLines: number
  slow: { A: TransitItem[]; B: TransitItem[] }
  /** Per person: time-unknown `~Moon` range windows (`A slow transits to ~Moon (…):`). */
  moonArc: { A: MoonArcRow[]; B: MoonArcRow[] }
}

function natalCoreSide(line: string): NatalCoreSide {
  const pillars = [...line.matchAll(new RegExp(P, 'g'))].map((m) => m[0])
  const sun = new RegExp(`\\bSun (${SIGN})(?: (\\d+)°)?`).exec(line)
  const moonVar = /\bMoon~/.test(line)
  const moonPt = new RegExp(`\\bMoon (${SIGN})(?: (\\d+)°)?`).exec(line)
  const asc = new RegExp(`\\bASC (unknown|(${SIGN})(?: (\\d+)°)?)`).exec(line)
  return {
    pillars: pillars.slice(0, 4),
    hourUnknown: /hour unknown/.test(line),
    sun: sun ? { sign: sun[1], deg: sun[2] ? Number(sun[2]) : null } : null,
    moon: {
      varies: moonVar,
      sign: moonPt ? moonPt[1] : null,
      deg: moonPt?.[2] ? Number(moonPt[2]) : null,
      range: moonVar ? moonRange(line) : null,
    },
    asc: asc
      ? asc[1] === 'unknown'
        ? 'unknown'
        : { sign: asc[2], deg: asc[3] ? Number(asc[3]) : null }
      : null,
    inner: Object.fromEntries(
      (['Mercury', 'Venus', 'Mars'] as const).map((n) => {
        const m = new RegExp(`\\b${n} (${SIGN}(?:/${SIGN})?)(?: (\\d+)H)?`).exec(line)
        return [n, m ? { sign: m[1], house: m[2] ? Number(m[2]) : null } : null]
      })
    ) as NatalCoreSide['inner'],
    raw: line.trim(),
  }
}

export function parseCompat(text: string): CompatParsed {
  const sections = sectionsOf(text)
  const sec = (prefix: string) => {
    for (const [name, lines] of sections) if (name.startsWith(prefix)) return { name, lines }
    return { name: null as string | null, lines: [] as string[] }
  }
  const metaLines = text.split('\n').filter((l) => l.startsWith('[Meta]'))
  const core = sec('Natal core').lines
  const coreOf = (k: 'A' | 'B') => {
    const l = core.find((x) => x.trim().startsWith(`${k}:`))
    return l ? natalCoreSide(l) : null
  }
  const t = sec('Timing')
  const timingHeader = t.name ? `== ${t.name} ==` : null
  const clockTz = t.name ? (/one clock: ([^;)]+)/.exec(t.name)?.[1].trim() ?? null) : null
  const today = t.name ? (new RegExp(`today (${D})`).exec(t.name)?.[1] ?? null) : null
  const timing = t.lines
  const tl = (re: RegExp) => timing.find((l) => re.test(l.trim()))?.trim() ?? null

  const dl = tl(/^daeun:/)
  const daeunSide = (k: 'A' | 'B') => {
    if (!dl) return null
    const m = new RegExp(
      `\\b${k} (?:\\d+~\\d+ )?(${P}) from (${D})(?: · next (${P}) from (${D}))?`
    ).exec(dl)
    return m ? { pillar: m[1], from: m[2], next: m[3] ? { pillar: m[3], from: m[4] } : null } : null
  }

  const al = tl(/^annual /)
  const am = al
    ? new RegExp(
        `^annual (\\d{4}) (${P}) from (${D})(?: · next (\\d{4}) (${P}) from (${D}))?`
      ).exec(al)
    : null
  const ml = tl(/^month /)
  const mm = ml
    ? new RegExp(
        `^month (${P}) from (${D})( \\(began today\\))?(?: · next (${P}) from (${D}))?`
      ).exec(ml)
    : null

  const pillarRelations = timing
    .map((l) =>
      new RegExp(`^\\s+(${P}) A(?: \\([^)]*\\))?: (.*?) \\| B(?: \\([^)]*\\))?: (.*)$`).exec(l)
    )
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ pillar: m[1], A: m[2], B: m[3], raw: m[0].trim() }))

  const monthsAhead = subBlock(timing, /^months ahead\b/)
    .rows.map(monthRow)
    .filter((r): r is MonthRow => !!r)
  const eclipses = subBlock(timing, /^eclipses\b/)
    .rows.map(eclipseRow)
    .filter((r): r is EclipseRow => !!r)
  const stationLinesAll = timing.filter((l) => /^stations\b/.test(l.trim()))
  const sideRows = (k: 'A' | 'B') => [
    ...subBlock(timing, new RegExp(`^${k} slow transits\\b(?! to ~Moon)`)).rows.flatMap((l) =>
      transitItems(l, 'inorb')
    ),
    ...subBlock(timing, new RegExp(`^${k} slow exacts\\b`)).rows.flatMap(slowByBodyItems),
  ]

  return {
    text,
    meta: {
      A: metaLines.find((l) => /^\[Meta\] A\b/.test(l)) ?? null,
      B: metaLines.find((l) => /^\[Meta\] B\b/.test(l)) ?? null,
    },
    natalCore: { A: coreOf('A'), B: coreOf('B') },
    timingHeader,
    clockTz,
    today,
    timing,
    daeun: { A: daeunSide('A'), B: daeunSide('B'), raw: dl },
    annual: am
      ? {
          year: Number(am[1]),
          pillar: am[2],
          from: am[3],
          next: am[4] ? { year: Number(am[4]), pillar: am[5], from: am[6] } : null,
          raw: al!,
        }
      : null,
    month: mm
      ? {
          pillar: mm[1],
          from: mm[2],
          beganToday: !!mm[3],
          next: mm[4] ? { pillar: mm[4], from: mm[5] } : null,
          raw: ml!,
        }
      : null,
    pillarRelations,
    monthsAhead,
    coupleMonths: sec('COUPLE MONTHS')
      .lines.map(coupleMonthRow)
      .filter((r): r is CoupleMonthRow => !!r),
    eclipses,
    stations: stationLinesAll.flatMap(stationItems),
    stationLines: stationLinesAll.length,
    slow: { A: sideRows('A'), B: sideRows('B') },
    moonArc: {
      A: moonArcRows(subBlock(timing, /^A slow transits to ~Moon\b/).rows),
      B: moonArcRows(subBlock(timing, /^B slow transits to ~Moon\b/).rows),
    },
  }
}

// ─── keys for the duplicate check (X3) ───

/** `body|aspect|target|ymd` for every printed exact (in-orb, fast, slow). */
export const exactKeys = (items: TransitItem[], prefix = ''): string[] =>
  items.flatMap((t) => t.exacts.map((e) => `${prefix}${t.body}|${t.aspect}|${t.target}|${e.ymd}`))
