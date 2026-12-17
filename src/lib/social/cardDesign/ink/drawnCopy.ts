// The last check before an ink card is drawn: every text the renderer will receive, read from the element
// tree itself (function components called the way satori calls them), checked with the copy pipeline's own
// rules. Earlier checks read the copy before the card transforms it — the render clean-up, the one-animal
// cut, each font's glyph set and look-alikes, settle()'s word-boundary cut, a fallback title — and each new
// transform opened a new gap between the text the checks read and the text the card draws. This reads the
// result of all of them, so a future transform is covered without a new check.
//
// Pure: no clock, no network, no logging (request.inkCardFromQuery decides and logs).
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { bannedHits, copySafetyHits } from '@/lib/social/publicTextRules'
import { Lines } from './layouts'

type Props = Record<string, unknown> & { children?: ReactNode; style?: { marginLeft?: unknown } }
type Component = (props: Props) => ReactNode

// The layouts nest a few dozen levels at most; a deeper tree is a bug, not a card.
const DEPTH_MAX = 200

/**
 * Every text the renderer will draw for `root`, in paint order: a host element's own text children are one
 * text (a label, a folio, a list item, a caps line); a fitted block (layouts.Lines: one box per word, so
 * satori never re-wraps what fit.ts measured) is ONE text — its words in reading order, a word whose box
 * has no gap before it glued to the previous one (a break after a dash: "nine—|five"), rows joined by a
 * space — plus the fitted text itself (fit.text) when that reads differently. Images draw no copy: the
 * art is outlines, and the one word art carries (the tarot face's printed card name) comes from a fixed
 * table of 78 names that the tests check with the same rules.
 */
export function drawnCopy(root: ReactNode): string[] {
  const out: string[] = []
  visit(root, out, 0)
  return out
}

function push(out: string[], text: string): void {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t && !out.includes(t)) out.push(t)
}

function visit(node: unknown, out: string[], depth: number): void {
  if (depth > DEPTH_MAX) throw new Error('ink card tree too deep')
  if (node == null || typeof node === 'boolean') return
  if (typeof node === 'string' || typeof node === 'number') return push(out, String(node))
  if (Array.isArray(node)) {
    for (const n of node) visit(n, out, depth + 1)
    return
  }
  if (!isValidElement(node)) return
  const el = node as ReactElement<Props>
  if (typeof el.type === 'function') {
    const drawn = (el.type as Component)(el.props)
    if (el.type === Lines) {
      const words: string[] = []
      block(drawn, words, false, depth + 1)
      push(out, words.join(''))
      const f = el.props.f as { text?: unknown } | undefined
      if (typeof f?.text === 'string') push(out, f.text)
      return
    }
    return visit(drawn, out, depth + 1)
  }
  // a host element (div, img …) or a fragment: its own text children are one text; nested elements theirs
  const kids = ([] as unknown[]).concat(el.props.children ?? []).flat(Infinity)
  let own = ''
  for (const k of kids) if (typeof k === 'string' || typeof k === 'number') own += String(k)
  push(out, own)
  for (const k of kids) if (k !== null && typeof k === 'object') visit(k, out, depth + 1)
}

/**
 * The words of one fitted block in reading order. `glued` = this element sits after a sibling with no gap
 * before it (marginLeft 0): its text joins the previous word without a space.
 */
function block(node: unknown, words: string[], glued: boolean, depth: number): void {
  if (depth > DEPTH_MAX) throw new Error('ink card tree too deep')
  if (node == null || typeof node === 'boolean') return
  if (typeof node === 'string' || typeof node === 'number') {
    const w = String(node).trim()
    if (w) words.push(words.length && !glued ? ` ${w}` : w)
    return
  }
  if (Array.isArray(node)) {
    node.forEach((n, i) => block(n, words, glued && i === 0, depth + 1))
    return
  }
  if (!isValidElement(node)) return
  const el = node as ReactElement<Props>
  if (typeof el.type === 'function')
    return block((el.type as Component)(el.props), words, glued, depth + 1)
  const kids = ([] as unknown[]).concat(el.props.children ?? []).flat(Infinity)
  kids.forEach((k, i) => {
    const style = isValidElement(k) ? (k as ReactElement<Props>).props.style : undefined
    // a word box sets its gap explicitly (0 after a dash break); a row sets none and starts a new line
    const noGap = i > 0 && style != null && 'marginLeft' in style && Number(style.marginLeft) === 0
    block(k, words, (glued && i === 0) || noGap, depth + 1)
  })
}

// Verdicts by text: the same labels ("DestinyPal", the category words, the CTA line) are on every card.
// Bounded: a public route can send any text, so the map is cleared when full.
const verdicts = new Map<string, readonly string[]>()
const VERDICTS_MAX = 4096

/**
 * The copy pipeline's rules on one drawn text: bannedHits and copySafetyHits, both as one drawn field
 * (field: the forms each ink font sets and the look-alike reads — publicTextRules.drawnForms) and with the
 * holiday rules on (a card URL does not know its publish date, so it is read as if it were a holiday,
 * like the one-animal cut's re-check).
 */
export function drawnTextHits(text: string): readonly string[] {
  const seen = verdicts.get(text)
  if (seen) return seen
  const hits = [
    ...new Set([
      ...bannedHits(text, { field: true }),
      ...copySafetyHits(text, { field: true, onHoliday: true }),
    ]),
  ]
  if (verdicts.size >= VERDICTS_MAX) verdicts.clear()
  verdicts.set(text, hits)
  return hits
}

/** Rule names any of `texts` hits (empty = every drawn text passes). */
export function unsafeDrawnCopy(texts: readonly string[]): string[] {
  const hits = new Set<string>()
  for (const t of texts) for (const h of drawnTextHits(t)) hits.add(h)
  return [...hits]
}
