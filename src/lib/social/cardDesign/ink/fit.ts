// Measured text fitting for the ink cards.
//
// Satori has no measure API and wraps text itself, so every line break is decided HERE, from the real
// advance widths of the bundled fonts (widths.ts, generated from the same unkerned, GPOS-free TTFs satori
// draws), and each line is then rendered as a row of nowrap word boxes (layouts.tsx <Lines>).
//
// Measured against satori at 3x (an offline spacing probe, during the design work): every word lands within
// 1px (at 3x) of where these tables put it. Satori applies no ligatures (one glyph per character), adds
// letter-spacing after every glyph, and sizes each text node to its advance width rounded UP (Math.ceil in
// its measure function), so a line of word boxes is sum(ceil(word)) + the gaps.
//
//  - headlines ('balance'): the fewest lines that fit, split so the lines are as even as possible;
//  - paragraphs ('para'): the fewest lines, a natural rag, never a one-word last line;
//  - both: no line ends on a weak word ("a", "the", "of" ...) when another split exists, and a short stub
//    line is avoided;
//  - sizes shrink step by step; when even the smallest size needs more lines than allowed the result says
//    `over: true` (the caller must shorten or swap the copy, never publish it clipped);
//  - optical word spacing: the gap between two words is set from the INK of their edge letters (right side
//    bearing of the last letter + left side bearing of the next), pulled part-way to the font's typical
//    gap. A plain space leaves 'Rat is' visibly tighter than 'is a' (t and i sit close to their edges);
//  - characters no bundled font can draw are listed in `missing` (satori would otherwise try to fetch a
//    fallback font at render time). `fontSafe()` maps the usual look-alikes first. Stems/branches ("(壬申)")
//    are fine: satori draws them from the loaded InkHanja font (no fetch: the ink render smoke test traps fetch), measured
//    here with InkHanja's advances;
//  - box fitting: with `maxH` + `lh`, the line limit at each size is what fits in that height, so a longer
//    text gets a smaller size in the same box and the art keeps its room.
import { HANJA, SB, WIDTHS } from './widths'

export type FontKey = 'serif500' | 'serifItalic' | 'sans400' | 'sans600'

// ---------------------------------------------------------------- glyph coverage

/** Look-alikes LLM copy uses that the subset fonts do not carry. Everything else missing is reported. */
const LOOKALIKE: Record<string, string> = {
  '\u00a0': ' ',
  '\u2002': ' ',
  '\u2003': ' ',
  '\u2007': ' ',
  '\u2009': ' ',
  '\u200a': ' ',
  '\u202f': ' ',
  '\u2010': '-',
  '\u2011': '-',
  '\u2012': '–',
  '\u2015': '—',
  '\u2212': '-',
  '\u2032': '’',
  '\u2033': '”',
  '\u2022': '·',
  '\u00ad': '',
  '\u200b': '',
  '\u200d': '',
  '\ufe0f': '',
}

/** Normalise whitespace and map look-alikes to characters `font` can draw. */
export function fontSafe(text: string, font: FontKey): string {
  const t = WIDTHS[font]
  let out = ''
  for (const ch of (text ?? '').replace(/[\t\r\n]+/g, ' '))
    out += ch in t || ch in HANJA ? ch : (LOOKALIKE[ch] ?? ch)
  return out.replace(/ {2,}/g, ' ').trim()
}

/** Characters in `text` neither the font nor the hanja fallback can draw. Empty = safe to render. */
export function missingGlyphs(text: string, font: FontKey): string[] {
  const t = WIDTHS[font]
  const miss = new Set<string>()
  for (const ch of text) if (!(ch in t) && !(ch in HANJA)) miss.add(ch)
  return [...miss]
}

/** `text` with look-alikes mapped and anything the font cannot draw dropped: the render-time safety net
 * (the plan still reports `missing`, so the copy gate can reject it instead). */
export function drawable(text: string, font: FontKey): string {
  const t = WIDTHS[font]
  return Array.from(fontSafe(text, font))
    .filter((c) => c in t || c in HANJA)
    .join('')
}

// ---------------------------------------------------------------- measuring

/** Advance width in px of `text` as satori sets it: letter-spacing is added after EVERY glyph. */
export function measure(text: string, font: FontKey, size: number, tracking = 0): number {
  const t = WIDTHS[font]
  let em = 0
  let n = 0
  for (const ch of text) {
    em += t[ch] ?? HANJA[ch] ?? t['?'] ?? 0.6 // a missing glyph is reported by missingGlyphs()
    n++
  }
  return em * size + tracking * n
}

// ---------------------------------------------------------------- optical word spacing

const SB_DEFAULT: [number, number] = [0.04, 0.04]
const OPTICAL_K = 0.6 // how far a gap moves toward the typical gap (0 = plain spaces, 1 = equal ink gaps)
const START = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
const END = 'abcdefghijklmnopqrstuvwxyz.,'
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}
/** The font's typical ink gap (rsb + lsb, em) between common word endings and word starts. */
const TYPICAL: Record<string, number> = Object.fromEntries(
  Object.keys(SB).map((f) => {
    const sb = SB[f]
    const r = median([...END].map((c) => (sb[c] ?? SB_DEFAULT)[1]))
    const l = median([...START].map((c) => (sb[c] ?? SB_DEFAULT)[0]))
    return [f, r + l]
  })
)
const lastChar = (w: string) => Array.from(w).pop() ?? ''
const firstChar = (w: string) => Array.from(w)[0] ?? ''

/** Gap in px between word `a` and word `b` (replaces the space character). */
export function wordGap(
  a: string,
  b: string,
  font: FontKey,
  size: number,
  tracking = 0,
  optical = true
): number {
  const sp = WIDTHS[font][' '] ?? 0.25
  if (!optical) return sp * size + tracking
  const sb = SB[font]
  const ink = (sb[lastChar(a)] ?? SB_DEFAULT)[1] + (sb[firstChar(b)] ?? SB_DEFAULT)[0]
  const em = Math.min(sp * 1.45, Math.max(sp * 0.6, sp + OPTICAL_K * (TYPICAL[font] - ink)))
  return em * size + tracking
}

// ---------------------------------------------------------------- tokens

interface Tok {
  w: string
  /** a space separates this token from the previous one (false after a dash break: "nine—five") */
  sp: boolean
}

/**
 * Words, plus a break opportunity after an unspaced em/en dash or slash, and after the hyphen of a
 * compound ("Earth-|Horse"; both sides >= 3 letters). Breaking at a hyphen costs a little (lineCost).
 */
function tokens(text: string): Tok[] {
  const out: Tok[] = []
  for (const word of text.split(' ').filter(Boolean)) {
    const parts = word.split(/(?<=[—–/])(?=\S)|(?<=\p{L}{3}-)(?=\p{L}{3})/u)
    parts.forEach((p, i) => out.push({ w: p, sp: i === 0 }))
  }
  return out
}

/** Words a line should not end on (they belong with what follows). */
const WEAK = new Set(
  'a an the of to in on at by for from with and or but nor as is are was be your my our their its his her this that these those no not so if into onto than then when who whom whose which while per via & —'.split(
    ' '
  )
)
const weakEnd = (w: string) => {
  const bare = w.toLowerCase().replace(/[“”"'’‘(]/g, '')
  return WEAK.has(bare) && !/[.,;:!?]$/.test(w)
}

// ---------------------------------------------------------------- line breaking

export type FitMode = 'balance' | 'para'

/** One set line: the words and the px gap before each (gaps[0] = 0). */
export interface SetLine {
  text: string
  words: string[]
  gaps: number[]
  width: number
}

interface Metrics {
  tw: number[] // token widths
  gap: number[] // gap before token i (0 for i=0 or no space)
}

/** A word box is as wide as satori sizes a text node: its advance width rounded UP to a whole pixel. */
export const boxW = (word: string, font: FontKey, size: number, tracking = 0) =>
  Math.ceil(measure(word, font, size, tracking))

function metrics(ts: Tok[], font: FontKey, size: number, tr: number, optical: boolean): Metrics {
  const tw = ts.map((t) => boxW(t.w, font, size, tr))
  const gap = ts.map((t, i) => (i && t.sp ? wordGap(ts[i - 1].w, t.w, font, size, tr, optical) : 0))
  return { tw, gap }
}

/** Width of tokens i..j-1 on one line. */
const span = (m: Metrics, i: number, j: number) => {
  let w = 0
  for (let k = i; k < j; k++) w += m.tw[k] + (k > i ? m.gap[k] : 0)
  return w
}

function greedyCount(m: Metrics, maxW: number): number {
  let n = 0
  let w = -1
  for (let k = 0; k < m.tw.length; k++) {
    if (w < 0) {
      w = m.tw[k]
      n++
    } else if (w + m.gap[k] + m.tw[k] <= maxW) w += m.gap[k] + m.tw[k]
    else {
      w = m.tw[k]
      n++
    }
  }
  return n
}

/**
 * Best split of the tokens into exactly `n` lines no wider than maxW (dynamic programming over break
 * points). balance: lines as even as possible. para: full lines, any rag on the last. Both pay for a weak
 * line end, a one-word last line and a stub line.
 */
function bestSplit(ts: Tok[], m: Metrics, n: number, mode: FitMode, maxW: number): number[] | null {
  const N = ts.length
  if (n > N) return null
  const total = span(m, 0, N)
  const target = mode === 'balance' ? Math.min(maxW, total / n) : maxW
  const lineCost = (i: number, j: number, last: boolean): number => {
    const w = span(m, i, j)
    if (w > maxW + 0.01) return Infinity
    let c = 0
    if (mode === 'balance') c += ((target - w) / maxW) ** 2 * 100
    else if (!last) c += ((maxW - w) / maxW) ** 2 * 100
    if (!last && weakEnd(ts[j - 1].w)) c += 14
    if (!last && ts[j - 1].w.endsWith('-')) c += 10 // hyphen break: only when it helps
    if (last && n > 1 && j - i === 1 && N >= 3) c += 60 // one-word last line
    if (n > 1 && w < maxW * (mode === 'balance' ? 0.42 : 0.22)) c += 18 // stub line
    return c
  }
  const memo = new Map<number, { cost: number; cut: number }>()
  const solve = (k: number, i: number): { cost: number; cut: number } => {
    const key = k * 4096 + i
    const hit = memo.get(key)
    if (hit) return hit
    let best = { cost: Infinity, cut: -1 }
    if (k === 1) best = { cost: lineCost(i, N, true), cut: N }
    else
      for (let j = i + 1; j <= N - (k - 1); j++) {
        if (span(m, i, j) > maxW) break
        const c = lineCost(i, j, false)
        if (c === Infinity) continue
        const rest = solve(k - 1, j)
        if (c + rest.cost < best.cost) best = { cost: c + rest.cost, cut: j }
      }
    memo.set(key, best)
    return best
  }
  if (solve(n, 0).cost === Infinity) return null
  const cuts: number[] = []
  let i = 0
  for (let k = n; k >= 1; k--) {
    i = solve(k, i).cut
    cuts.push(i)
  }
  return cuts
}

// ---------------------------------------------------------------- fit

export interface Fit {
  size: number
  /** the set lines as plain text (for logs, alt text and tests) */
  lines: string[]
  /** the set lines with their word gaps, for rendering */
  set: SetLine[]
  /** widest line in px */
  width: number
  /** true when the copy cannot fit in maxLines at the smallest size: shorten it, never publish clipped */
  over: boolean
  /** characters the font cannot draw (after fontSafe) */
  missing: string[]
  /** the text actually set (fontSafe applied) */
  text: string
  font: FontKey
  /** letter-spacing in px at the chosen size */
  tracking: number
}

export interface FitOpts {
  font: FontKey
  maxW: number
  maxLines: number
  /** candidate sizes, largest first */
  sizes: number[]
  /** letter-spacing in em (negative for tight display type) */
  trackingEm?: number
  mode?: FitMode
  upper?: boolean
  /** false = plain spaces (default: optical word spacing) */
  optical?: boolean
  /** box height in px: with `lh`, the line limit at each size = floor(maxH / (size * lh)) (capped by maxLines) */
  maxH?: number
  lh?: number
}

/** Line limit at `size`: maxLines, or what fits in the box height when one is given. */
const linesAt = (o: FitOpts, size: number) =>
  o.maxH && o.lh
    ? Math.max(1, Math.min(o.maxLines, Math.floor((o.maxH + 0.5) / (size * o.lh))))
    : o.maxLines

export function fit(raw: string, o: FitOpts): Fit {
  const text = fontSafe(o.upper ? (raw ?? '').toUpperCase() : (raw ?? ''), o.font)
  const missing = missingGlyphs(text, o.font)
  const ts = tokens(text)
  const mode = o.mode ?? 'balance'
  const optical = o.optical ?? true
  const mk = (size: number, m: Metrics, cuts: number[], over: boolean): Fit => {
    const set: SetLine[] = []
    let i = 0
    for (const j of cuts) {
      const words = ts.slice(i, j).map((t) => t.w)
      const gaps = ts.slice(i, j).map((_, k) => (k ? m.gap[i + k] : 0))
      const text = ts
        .slice(i, j)
        .map((t, k) => (k && t.sp ? ' ' : '') + t.w)
        .join('')
      set.push({ text, words, gaps, width: span(m, i, j) })
      i = j
    }
    return {
      size,
      lines: set.map((l) => l.text),
      set,
      width: set.length ? Math.max(...set.map((l) => l.width)) : 0,
      over,
      missing,
      text,
      font: o.font,
      tracking: (o.trackingEm ?? 0) * size,
    }
  }
  if (!ts.length) return mk(o.sizes[0], { tw: [], gap: [] }, [], false)
  for (const size of o.sizes) {
    const m = metrics(ts, o.font, size, (o.trackingEm ?? 0) * size, optical)
    if (m.tw.some((w) => w > o.maxW)) continue // one word wider than the box
    const n = greedyCount(m, o.maxW)
    if (n > linesAt(o, size)) continue
    const cuts = bestSplit(ts, m, n, mode, o.maxW)
    if (cuts) return mk(size, m, cuts, false)
  }
  // cannot fit: report the smallest size and every line it would need (the caller decides; nothing is cut)
  const size = o.sizes[o.sizes.length - 1]
  const m = metrics(ts, o.font, size, (o.trackingEm ?? 0) * size, optical)
  const wide = Math.max(o.maxW, ...m.tw)
  const cuts = bestSplit(ts, m, greedyCount(m, wide), mode, wide) ?? [ts.length]
  return mk(size, m, cuts, true)
}

/** Height of a fitted block in px. */
export const blockH = (f: Fit, lh: number) => Math.ceil(f.set.length * f.size * lh)

/** Size steps from `max` down to `min` (inclusive), `step` px apart. */
export function steps(max: number, min: number, step = 4): number[] {
  const out: number[] = []
  for (let s = max; s > min; s -= step) out.push(s)
  out.push(min)
  return out
}
