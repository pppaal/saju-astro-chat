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
 *   Annual 2026 丙午 (…) from 2026-02-04 · next 2027 丁未 (…) from 2027-02-04
 *   Monthly 庚子 (…) from 2026-12-07 (began today) · next 辛丑 from 2027-01-05
 *   now and next (…):             `  decade 己亥: <facts>` / `  annual 2026 丙午: …` / `  next annual
 *     2027 丁未: …` / `  month 庚子: …`
 *   today's planets (<d>): Moon in Pisces, waxing crescent · strongest contact to the birth chart: …
 *   transits (orb≤3°):            `  Saturn(t) [square] Moon 0.4° applying · station <d> (0.4°) → separating · exact <d> · leaves orb <d>`
 *   fast exacts (14 days …):      `  <d> Mercury(t) [sextile] ASC · Venus(t) [trine] Moon R`
 *   slow exacts (12 months, by body; …): `  Jupiter(t): [opposition] Venus <d> R, <d> · [trine] Sun/Uranus <d>`
 *   stations (12 months; …): Saturn D <d> · Jupiter R <d> · …
 *   eclipses (…):                 `  <d> annular solar Aquarius 17°: Pluto [square] 1.95° (eclipse@H5)`
 *   solar return <d> (in force; …): <chart> · next return <d>
 *   progression: P-Sun Aquarius 16° / P-Moon~ Scorpio 2°–15°
 *   Profection: age 35 H12 Virgo (…), lord Mercury (Sagittarius H3) from <d> · next age 36 H1 Libra, lord Venus (Capricorn H4) from <d>
 *   ZR Spirit: L1 Gemini from <d> (peak) · next L1 Cancer from <d> · L2 … · next L2 Cancer from <d>
 *   ## MONTHS AHEAD (…)           `<d>~<d> 辛丑 (Companion/Indirect Resource): <facts>`
 *     (the 寅 row adds ` (Ipchun: the saju year turns; not Lunar New Year)` after the ten gods)
 *   <facts> = `<elements with their role> · <relation tokens>[ · void 戌][ · <love signs>]`
 *     (src/lib/destiny/periodFacts.ts); `periodFacts` splits it. No row carries an engine verdict
 *     (`verdictOf` finds the old `[pressing: …]` tail, so the checks can assert it is gone).
 *   ## AT A GLANCE (…)            the same rows indexed by part of life, dates as inclusive `A~B`:
 *     `work (month pillar): year 2027 丁癸 clash · <d>~<d> (now) 子卯 punishment · … · planets Saturn
 *     <d>~<d> ([square] MC <d>)` (`areaIndex` parses it).
 *   ## LOVE YEARS (…)             `rank 1 (tie): 2032 壬子 turns 40, seat union · …` (`loveYears`)
 *   ## DAILY (…)                  `<d> Mon (today) 乙卯 (…): <facts without love signs>`
 *
 * Compat (cachedUserContext): `== Participants ==` … `== Natal core ==` (`A: 乙亥/己卯/庚子/hour unknown
 * · Sun Pisces · Moon~ … · ASC unknown`) … `== Timing (one clock: <tz>; today <d>) ==` with
 * `daeun: A … | B …` (the precise turn, as on the destiny side), `annual …`, `month …`, per-pillar
 * relation lines `  <干支> A (…): … | B (…): …`,
 * (older text: `months ahead …` rows `  <d> <干支> A: … | B: …`), eclipses
 * `  <d> <kind> <Sign> <deg>°: A … | B …`, per person `A slow transits (orb≤3° today):` (in-orb rows,
 * destiny grammar) and `A slow exacts (12 months, by body; …):` rows (same grammar as destiny slow
 * exacts), then one shared `stations …` line. The couple tables put the same facts side by side, one
 * half per person (`coupleRow` splits them):
 *   == COUPLE YEARS ==    `2027 丁未 | A 37 (<gods>): <facts>[ · J11→12 S7][ · first Saturn return <d>] |
 *                         B 39 (…): …[ | pair: 卯酉 clash on the 辰酉 union]`, before it each person's
 *                         ten-year cycles `A 23~32 <d>~<d> 戊寅 (…): <facts>[ · to B 寅酉 resentment day]`
 *   == COUPLE MONTHS ==   `<d>~<d> <干支>[ (now)] | A (…): <facts>[ · planets Saturn [square] Venus <d>, …] | B …`
 *   both end with `at a glance · <fact>: A <spans> · B <spans>[ · both <spans>]` lines (`coupleGlance`).
 *   == COUPLE LOVE YEARS == `rank 1 (tie): 2027 丁未 (A 37 partner star; B 39 none)[ · …]`
 * Only `== Reading (decided in code) ==` is a verdict: the pair's one score, as the page shows it.
 *
 * The grammar is matched loosely (optional ten-god groups, either side order) so that row
 * text the tracks polish does not silently drop values; every check also asserts that the
 * rows it needs were found.
 */

export const STEMS = '甲乙丙丁戊己庚辛壬癸'
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const P = `[${STEMS}][${BRANCHES}]`

/** The 寅-month row's saju-year-turn tag. */
const IPCHUN_TAG_RE =
  / \((?:Ipchun: the saju year turns; not Lunar New Year|입춘 — 사주 해 바뀜, 설날 아님)\)/

/** An engine verdict tail (`[pressing: …]` / `[버거움]`) on a row — none may be left (null). */
export const verdictOf = (line: string): string | null =>
  /\[(?:supportive|mixed|pressing|steady|순함|섞임|버거움|잔잔함)(?::[^\]]*)?\]/.exec(line)?.[0] ??
  null

/** One period's facts (`<elements> · <relations>[ · <parts of life>][ · <love signs>]`), split into its columns. */
export interface PeriodFactsCell {
  /** `Metal balancing/Water rival` · `Fire helper x2` (null when the row has no element column). */
  elements: string | null
  /** The relation tokens (void included), or `no natal relation`. */
  relations: string
  /** The relations in words, by part of life: `home: lightly opposed, work: joined x2` ('' when none). */
  areas: string
  loveSigns: string[]
}
const AREAS_RE = /^(?:home|work|close ties|self|plans): /
const EL = '(?:Wood|Fire|Earth|Metal|Water)(?: (?:balancing|helper|burdening|rival|neither))?'
const ELEMENTS_RE = new RegExp(`^${EL}(?:/${EL}| x2)$`)
const LOVE_SIGNS_RE =
  /^(?:partner star|seat union|seat clash|peach blossom)(?:, (?:partner star|seat union|seat clash|peach blossom))*$/

/** `Metal balancing/Water rival` · `Fire helper x2` → the stem's and the branch's element with its role. */
export const elementPair = (cell: string): Array<{ element: string; role: string }> =>
  cell
    .replace(/^(.*) x2$/, '$1/$1')
    .split('/')
    .map((x) => {
      const [element, role] = x.split(' ')
      return { element, role }
    })

export function periodFacts(tail: string): PeriodFactsCell {
  const parts = tail
    .split(' · ')
    .map((x) => x.trim())
    .filter(Boolean)
  const elements = ELEMENTS_RE.test(parts[0] ?? '') ? parts.shift()! : null
  const loveSigns = LOVE_SIGNS_RE.test(parts.at(-1) ?? '') ? parts.pop()!.split(', ') : []
  const areas = AREAS_RE.test(parts.at(-1) ?? '') ? parts.pop()! : ''
  return { elements, relations: parts.join(' · '), areas, loveSigns }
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
 * The text without the blocks whose header defines its own `A~B` range: `## AT A GLANCE` / `##
 * 한눈에`, `## LIFE MAP` / `## 평생 표` and `## MONTHS AHEAD` / `## 향후 월운` (`from~through`), the
 * couple tables (cycles, months and glance lines), the picked times (`PICKED BY THE CALCULATION` /
 * `계산이 고른 때`) and the slow-runs lines (header + indented rows).
 * R2 (no inclusive ends, no `~date`) still holds everywhere else.
 */
export function withoutRangeBlocks(s: string): string {
  const out: string[] = []
  let inGlance = false
  let inHeavy = false
  for (const line of s.split('\n')) {
    if (/^(##|==)\s/.test(line))
      inGlance =
        /^(##|==)\s+(AT A GLANCE|한눈에|LIFE MAP|평생 표|MONTHS AHEAD|향후 월운|COUPLE |커플 |PICKED BY |계산이 고른 때)/.test(
          line
        )
    if (inHeavy && !/^\s/.test(line)) inHeavy = false
    if (/^(slow runs|느린 구간) \(A~B = /.test(line)) inHeavy = true
    if (inGlance || inHeavy) continue
    out.push(line)
  }
  return out.join('\n')
}

/**
 * The one block graded in code: the pair's reading (`== Reading (decided in code) ==`, KO `== 판정
 * (코드가 내림) ==`), the score line the compatibility page shows. Every timing table carries facts.
 */
const CODE_DECIDED_HEAD = /^== .*\((decided in code|코드가 [^)]*)\) ==$/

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

/** The text without the pair's reading (see `CODE_DECIDED_HEAD`). */
export const withoutCodeDecided = (s: string): string => splitCodeDecided(s).rest.join('\n')

/**
 * The text without the picked times: rows in which code names the best and the hard times. They say
 * so on purpose; the tables they are counted from still carry facts only.
 */
export function withoutPicked(s: string): string {
  let inBlock = false
  return s
    .split('\n')
    .filter((line) => {
      if (/^(## |== |# |<\/?\w+>$)/.test(line))
        inBlock = /^(?:##|==) (?:PICKED BY THE CALCULATION|계산이 고른 때)/.test(line)
      return !inBlock
    })
    .join('\n')
}

/** Only the pair's reading (see `CODE_DECIDED_HEAD`). */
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
  /** The month's last day (`2027-01-05~2027-02-03 辛丑 …`); null on a row that gives the start only. */
  through: string | null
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
  /** `Metal balancing/Water rival` — the elements it brings with their roles (null on compat rows). */
  elements: string | null
  /** The relations in words, by part of life. */
  areas: string
  loveSigns: string[]
  /** The 寅 row's `(Ipchun: the saju year turns; not Lunar New Year)` tag. */
  ipchun: boolean
  raw: string
}

const SAME_AS_ANNUAL = new RegExp(
  `same natal relations as (?:the )?(?:next )?annual (${P})(?: row)? above`
)

/** One person's half of a couple row: the period's facts, then what the slow planets do there. */
export interface CoupleHalf extends PeriodFactsCell {
  /** Year rows: the age reached that year. */
  age: number | null
  tenGods: string | null
  /** Year rows: `J11→12→1 S7→8`. */
  houses: string | null
  /** Month rows: `Saturn [square] Venus 2027-03-01`, one per exact date. */
  sky: string[]
  /** Year rows: dated life milestones. */
  milestones: string[]
}

/** A `== COUPLE YEARS ==` / `== COUPLE MONTHS ==` / `## COUPLE YEAR DETAIL` row. */
export interface CoupleRow {
  /** The saju year (`2027`) or the month's first day. */
  key: string
  /** Month rows: the month's last day. */
  through: string | null
  pillar: string
  now: boolean
  A: CoupleHalf
  B: CoupleHalf
  /** What the branch does to the two day branches together. */
  pair: string | null
  raw: string
}

function coupleHalf(cell: string, who: 'A' | 'B'): CoupleHalf | null {
  const m = new RegExp(`^${who}(?: (\\d+))?(?: \\(([^)]*)\\))?: (.+)$`).exec(cell)
  if (!m) return null
  const facts: string[] = []
  const half = { houses: null as string | null, sky: [] as string[], milestones: [] as string[] }
  for (const part of m[3].split(' · ')) {
    if (part.startsWith('planets ')) half.sky.push(...part.slice(8).split(', '))
    else if (/^[JS]\d+(?:→\d+)*(?: S\d+(?:→\d+)*)?$/.test(part)) half.houses = part
    else if (new RegExp(` ${D}$`).test(part)) half.milestones.push(part)
    else facts.push(part)
  }
  return {
    ...periodFacts(facts.join(' · ')),
    age: m[1] ? Number(m[1]) : null,
    tenGods: m[2] ?? null,
    ...half,
  }
}

export function coupleRow(line: string): CoupleRow | null {
  const [head, a, b, pair] = line.trim().split(' | ')
  const m = new RegExp(`^(?:(${D})~(${D})|(\\d{4})) (${P})( \\(now\\))?$`).exec(head)
  const [A, B] = [coupleHalf(a ?? '', 'A'), coupleHalf(b ?? '', 'B')]
  if (!m || !A || !B) return null
  return {
    key: m[1] ?? m[3],
    through: m[2] ?? null,
    pillar: m[4],
    now: !!m[5],
    A,
    B,
    pair: pair?.replace(/^pair: /, '') ?? null,
    raw: line.trim(),
  }
}

/** One person's ten-year cycle above the COUPLE YEARS rows. */
export interface CoupleCycle {
  who: 'A' | 'B'
  startAge: number
  endAge: number
  from: string
  through: string
  pillar: string
  tenGods: string
  /**
   * What it does to the partner's day pillar (`寅酉 resentment day`), one token per relation; a trine
   * it completes in the partner's chart names every pillar in it (`酉丑巳 trine year,day (Metal)`).
   */
  toPartner: string[]
  facts: PeriodFactsCell
  raw: string
}

export function coupleCycle(line: string): CoupleCycle | null {
  const m = new RegExp(
    `^([AB]) (\\d+)~(\\d+) (${D})~(${D}) (${P}) \\(([^)]*)\\): (.*?)(?: · to [AB] (.*))?$`
  ).exec(line.trim())
  if (!m) return null
  return {
    who: m[1] as 'A' | 'B',
    startAge: Number(m[2]),
    endAge: Number(m[3]),
    from: m[4],
    through: m[5],
    pillar: m[6],
    tenGods: m[7],
    toPartner: m[9]?.split(', ') ?? [],
    facts: periodFacts(m[8]),
    raw: line.trim(),
  }
}

/**
 * `at a glance · <fact>: A <spans> · B <spans>[ · both <spans>]` — the rows a fact holds for. A chart
 * with no such element at all prints `none (this chart has no burdening element)`.
 */
export interface CoupleGlance {
  fact: string
  A: string[]
  B: string[]
  both: string[]
}

export function coupleGlance(line: string): CoupleGlance | null {
  const m = /^at a glance · ([^:]+): A (.+?) · B (.+?)(?: · both (.+))?$/.exec(line.trim())
  if (!m) return null
  const spans = (x: string | undefined) => (!x || /^none(?: \(|$)/.test(x) ? [] : x.split(', '))
  return { fact: m[1], A: spans(m[2]), B: spans(m[3]), both: spans(m[4]) }
}

export function monthRow(line: string): MonthRow | null {
  const m = new RegExp(`^\\s*(${D})(?:~(${D}))? (${P})(?: \\(([^)]*)\\))?:? ?(.*)$`).exec(
    line.replace(IPCHUN_TAG_RE, '')
  )
  if (!m) return null
  const rest = m[5]
  const facts = periodFacts(rest)
  const row: MonthRow = {
    ymd: m[1],
    through: m[2] ?? null,
    pillar: m[3],
    tenGods: m[4] ?? null,
    relations: facts.elements ? facts.relations : rest,
    voids: [...rest.matchAll(new RegExp(`\\bvoid ([${BRANCHES}])`, 'g'))].map((v) => v[1]),
    elements: facts.elements,
    areas: facts.areas,
    loveSigns: facts.loveSigns,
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
  elements: string | null
  /** The relations in words, by part of life. */
  areas: string
  raw: string
}

export function dailyRow(line: string): DailyRow | null {
  const m = new RegExp(`^(${D})\\b(.*?)\\s(${P})(?=\\s|$)(.*)$`).exec(line.trim())
  if (!m) return null
  const wd = /(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.exec(m[2])
  const rest = m[4]
  const tg = /^\s*\(([^)]*)\)/.exec(rest)
  const facts = periodFacts(rest.replace(/^\s*\([^)]*\)/, '').replace(/^\s*[:·]\s*/, ''))
  // `(today)` / `(tomorrow)` — tags are '; '-joined inside one paren.
  const tags = (/\(([^)]*)\)/.exec(m[2])?.[1] ?? '').split(';').map((t) => t.trim())
  return {
    ymd: m[1],
    weekday: wd ? wd[1] : '',
    today: tags.includes('today'),
    tomorrow: tags.includes('tomorrow'),
    pillar: m[3],
    tenGods: tg ? tg[1] : null,
    relations: facts.relations,
    voids: [...rest.matchAll(new RegExp(`\\bvoid ([${BRANCHES}])`, 'g'))].map((v) => v[1]),
    elements: facts.elements,
    areas: facts.areas,
    raw: line.trim(),
  }
}

/**
 * One `## AT A GLANCE` item: a month `A~B` (full dates) or a whole saju year, with the relations
 * that touch that part of life. `key` is the range's first day, or `year 2027` / `2027년 전체`.
 */
export interface AreaIndexItem {
  key: string
  start?: string
  end?: string
  /** Tagged now (the range holds the current month). */
  now: boolean
  /** The relation tokens (pillar word dropped) and `partner star`, as printed. */
  facts: string[]
}
export interface AreaIndex {
  /** By the line's head: `love and people (day branch)`, `work (month pillar)`, … */
  areas: Map<string, { items: AreaIndexItem[]; sky: string | null }>
  lines: string[]
}

/** `## AT A GLANCE` / `## 한눈에` (null when the block is absent). */
export function areaIndex(daily: string): AreaIndex | null {
  const lines = [...section(daily, 'AT A GLANCE'), ...section(daily, '한눈에')]
  if (!lines.length) return null
  const areas: AreaIndex['areas'] = new Map()
  for (const line of lines) {
    const colon = line.indexOf(': ')
    if (colon < 0) continue
    const row: { items: AreaIndexItem[]; sky: string | null } = { items: [], sky: null }
    for (const part of splitTop(line.slice(colon + 2), ' · ')) {
      const sky = /^(?:planets|행성) (.*)$/.exec(part)
      if (sky) {
        row.sky = sky[1]
        continue
      }
      const m = new RegExp(
        `^(?:(${D})~(${D})( \\((?:now|지금)\\))?|(year \\d{4}|\\d{4}년 전체)) (.+)$`
      ).exec(part)
      if (!m) continue
      row.items.push({
        key: m[1] ?? m[4],
        ...(m[1] ? { start: m[1], end: m[2] } : {}),
        now: !!m[3],
        facts: splitTop(m[5], ', '),
      })
    }
    areas.set(line.slice(0, colon).trim(), row)
  }
  return { areas, lines }
}

/** `## LOVE YEARS` / `## 연애의 해` rows: each rank's years with the signs behind them. */
export interface LoveYearRank {
  rank: number
  tie: boolean
  years: Array<{ year: number; age: number; signs: string[] }>
}
export function loveYears(daily: string): LoveYearRank[] {
  return [...section(daily, 'LOVE YEARS'), ...section(daily, '연애의 해')].flatMap((line) => {
    const m = /^(?:rank (\d+)|(\d+)위)( \((?:tie|동점)\))?: (.*)$/.exec(line.trim())
    if (!m) return []
    const years = m[4].split(' · ').flatMap((x) => {
      const y = new RegExp(`^(\\d{4})(?: ${P})? (?:turns |만 )(\\d+)(?:세가 되는 해)?, (.*)$`).exec(
        x
      )
      return y ? [{ year: +y[1], age: +y[2], signs: y[3].split(', ') }] : []
    })
    return [{ rank: +(m[1] ?? m[2]), tie: !!m[3], years }]
  })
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

  const an = line(/^Annual /)
  const anm = an
    ? new RegExp(
        `^Annual (\\d{4}) (${P})(?: \\([^)]*\\))? from (${D})(?: · next (\\d{4}) (${P})(?: \\([^)]*\\))? from (${D}))?`
      ).exec(an)
    : null
  /** `  next annual 2027 丁未: <facts>` in the `now and next` block. */
  const nowNext = (label: string) =>
    timing
      .map((l) => new RegExp(`^\\s+${label}(?: \\d{4})? (${P}): (.*)$`).exec(l))
      .find((m): m is RegExpExecArray => !!m)
  const nextAnnualRow = nowNext('next annual')
  const annual = anm
    ? {
        year: Number(anm[1]),
        pillar: anm[2],
        from: anm[3],
        next: anm[4]
          ? {
              year: Number(anm[4]),
              pillar: anm[5],
              from: anm[6],
              relations:
                nextAnnualRow?.[1] === anm[5] ? periodFacts(nextAnnualRow[2]).relations : null,
            }
          : null,
        raw: an!,
      }
    : null

  const mo = line(/^Monthly /)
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
        raw: mo!,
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
  daeun: { A: CoupleDaeun | null; B: CoupleDaeun | null; raw: string | null }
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
  /** `== COUPLE YEARS ==`: ten saju years back to thirty ahead, and the cycles over them. */
  coupleYears: { cycles: CoupleCycle[]; rows: CoupleRow[]; glance: CoupleGlance[] }
  /** `== COUPLE MONTHS ==`: this month and the next 12. */
  coupleMonths: { rows: CoupleRow[]; glance: CoupleGlance[] }
  eclipses: EclipseRow[]
  stations: StationItem[]
  stationLines: number
  slow: { A: TransitItem[]; B: TransitItem[] }
  /** Per person: time-unknown `~Moon` range windows (`A slow transits to ~Moon (…):`). */
  moonArc: { A: MoonArcRow[]; B: MoonArcRow[] }
}

/** One side of the couple `daeun:` line. */
export interface CoupleDaeun {
  pillar: string
  from: string
  /** `from around <d>`: the precise turn, not a birthday. */
  around: boolean
  /** `from <d> (exact turn around <d>)`: the whole-age date passed, the precise turn not yet. */
  exactTurn: string | null
  next: { pillar: string; from: string } | null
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

const found = <T>(rows: Array<T | null>): T[] => rows.filter((r): r is NonNullable<typeof r> => !!r)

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
      `\\b${k} (?:\\d+~\\d+ )?(${P}) from (around )?(${D})(?: \\(exact turn around (${D})[^)]*\\))?(?: · next (${P}) from (?:around )?(${D}))?`
    ).exec(dl)
    if (!m) return null
    return {
      pillar: m[1],
      from: m[3],
      around: !!m[2],
      exactTurn: m[4] ?? null,
      next: m[5] ? { pillar: m[5], from: m[6] } : null,
    }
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
    coupleYears: {
      cycles: found(sec('COUPLE YEARS').lines.map(coupleCycle)),
      rows: found(sec('COUPLE YEARS').lines.map(coupleRow)),
      glance: found(sec('COUPLE YEARS').lines.map(coupleGlance)),
    },
    coupleMonths: {
      rows: found(sec('COUPLE MONTHS').lines.map(coupleRow)),
      glance: found(sec('COUPLE MONTHS').lines.map(coupleGlance)),
    },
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
