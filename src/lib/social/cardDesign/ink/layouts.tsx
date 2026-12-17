// "Ink" layouts for satori (next/og). Flexbox only: every div with more than one child sets display:flex.
// Rules learned the hard way: no style value may be undefined; no overflow:hidden on the root
// (satori turns it into a clip-path on every descendant, ~3x slower); several drawings in one row are ONE
// svg (each <img> is a separate resvg decode); all line breaks are decided by fit.ts, never by satori;
// ornaments are SVG, never text glyphs (a missing glyph makes @vercel/og fetch a fallback font).
//
// Measured fitting: every layout is split into a pure plan*() (fits + vertical budget, no SVG, no
// satori) and the component that draws the plan. Text is box-fitted: each headline/body has a fixed box
// (width x height); a longer text gets a smaller size in the same box, so the art keeps its room and the
// page never reflows. plan*().over is the publish gate: true when copy cannot fit its box at the smallest
// size (or, as a safety net, when the page's vertical budget is exceeded).
/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- satori (ImageResponse) draws raw <img> only, and the output is itself an image, so alt is meaningless */
import type { CSSProperties, ReactNode } from 'react'
import {
  ELEMENT_INK,
  ELEMENT_LABEL,
  FIELD,
  FONT,
  INK,
  INK_2,
  INK_3,
  NIGHT,
  NIGHT_ACCENT,
  NIGHT_INK,
  NIGHT_INK_2,
  NIGHT_INK_3,
  PAPER,
  PAPER_SHADE,
  SAFE,
  SEAL,
  SIZE,
  TYPE,
  type Element,
  type FieldKey,
} from './tokens'
import { groupSvg, nestSvg, svgUri, type Inks } from './art/svg'
import { paperMarksSvg, paperStyle, sealWearSvg, type PaperTone } from './art/paper'
import { animalSvg, type Animal } from './art/zodiac'
import { moonPhasesSvg, planetSvg, solsticeSvg, wavesSvg, type Planet } from './art/sky'
import { elementSvg } from './art/elements'
import { sixtyRingSvg } from './art/ring'
import { tarotInfo, tarotSvg, TAROT_SUIT_ELEMENT } from './art/tarot'
import { blockH, drawable, fit, measure, steps, type Fit, type FontKey } from './fit'
import { HANJA_SET } from './hanjaSet'

// ---------------------------------------------------------------- theme

export type Tone = 'day' | 'night' | FieldKey
interface Theme {
  tone: Tone
  paper: PaperTone
  bg: string
  ink: string
  ink2: string
  ink3: string
  /** second ink for art on this page; null = use the subject's element colour */
  deep: string | null
  kicker: string
}
const DAY: Theme = {
  tone: 'day',
  paper: 'day',
  bg: PAPER,
  ink: INK,
  ink2: INK_2,
  ink3: INK_3,
  deep: null,
  kicker: INK_2,
}
const NIGHT_T: Theme = {
  tone: 'night',
  paper: 'night',
  bg: NIGHT,
  ink: NIGHT_INK,
  ink2: NIGHT_INK_2,
  ink3: NIGHT_INK_3,
  deep: null,
  kicker: NIGHT_ACCENT,
}
export function theme(t: Tone = 'day'): Theme {
  if (t === 'day') return DAY
  if (t === 'night') return NIGHT_T
  const f = FIELD[t]
  return {
    tone: t,
    paper: 'field',
    bg: f.bg,
    ink: f.ink,
    ink2: f.ink2,
    ink3: f.ink3,
    deep: f.deep,
    kicker: f.ink2,
  }
}

// ---------------------------------------------------------------- art keys (what a post's `a` param would carry)

export type ArtKey =
  | { kind: 'animal'; animal: Animal; element: Element }
  /** any of the 78 cards (src/lib/tarot/cardNameIndex.ts ids); reversed = drawn upside down */
  | { kind: 'tarot'; id: number; reversed?: boolean }
  | { kind: 'solstice' }
  | { kind: 'moon' }
  | { kind: 'planet'; planet: Planet; element?: Element }
  | { kind: 'element'; element: Element }
  | { kind: 'ring'; today: number }

/** A tarot face in this page's inks: brass on the night page, the suit's element colour on cream. */
export function tarotFace(id: number, t: Theme): string {
  if (t.tone === 'night')
    return tarotSvg(id, { ink: t.ink, paper: t.bg, accent: NIGHT_ACCENT }, '#232a3d')
  if (t.tone === 'day') {
    const suit = tarotInfo(id).suit
    return tarotSvg(
      id,
      { ink: t.ink, paper: t.bg, accent: ELEMENT_INK[suit ? TAROT_SUIT_ELEMENT[suit] : 'earth'] },
      PAPER_SHADE
    )
  }
  return tarotSvg(id, { ink: t.ink, paper: t.bg, accent: t.deep ?? ELEMENT_INK.earth }, t.bg)
}

function artSrc(a: ArtKey, t: Theme): string {
  const inks: Inks = { ink: t.ink, paper: t.bg, accent: t.deep ?? NIGHT_ACCENT }
  switch (a.kind) {
    case 'animal':
      return animalSvg(a.animal, { ...inks, accent: t.deep ?? ELEMENT_INK[a.element] })
    case 'tarot':
      return tarotFace(a.id, t)
    case 'solstice':
      return solsticeSvg({ ...inks, accent: t.deep ?? ELEMENT_INK.earth })
    case 'moon':
      return moonPhasesSvg(inks)
    case 'planet':
      return planetSvg(
        a.planet,
        { ...inks, accent: t.deep ?? ELEMENT_INK[a.element ?? 'earth'] },
        { disc: true, size: 400 }
      )
    case 'element':
      return elementSvg(a.element, inks, 400, t.deep ?? undefined)
    case 'ring':
      return sixtyRingSvg(inks, a.today)
  }
}

// ---------------------------------------------------------------- primitives

const col = (s: CSSProperties = {}): CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  ...s,
})
const row = (s: CSSProperties = {}): CSSProperties => ({
  display: 'flex',
  flexDirection: 'row',
  ...s,
})

function Page(p: {
  t: Theme
  w: number
  h: number
  pad: { x: number; top: number; bottom: number }
  children: ReactNode
  grainSeed?: number
}) {
  return (
    <div
      style={col({
        width: p.w,
        height: p.h,
        ...paperStyle(p.t.paper, p.t.bg),
        position: 'relative',
        color: p.t.ink,
        fontFamily: FONT.sans,
      })}
    >
      <img
        src={svgUri(paperMarksSvg(p.w, p.h, p.t.paper, p.grainSeed ?? 7))}
        width={p.w}
        height={p.h}
        style={{ position: 'absolute', top: 0, left: 0 }}
      />
      <div
        style={col({
          position: 'absolute',
          top: 0,
          left: 0,
          width: p.w,
          height: p.h,
          paddingLeft: p.pad.x,
          paddingRight: p.pad.x,
          paddingTop: p.pad.top,
          paddingBottom: p.pad.bottom,
        })}
      >
        {p.children}
      </div>
    </div>
  )
}

const FAMILY: Record<FontKey, CSSProperties> = {
  serif500: { fontFamily: FONT.serif, fontWeight: 500, fontStyle: 'normal' },
  serifItalic: { fontFamily: FONT.serif, fontWeight: 500, fontStyle: 'italic' },
  sans400: { fontFamily: FONT.sans, fontWeight: 400, fontStyle: 'normal' },
  sans600: { fontFamily: FONT.sans, fontWeight: 600, fontStyle: 'normal' },
}

/**
 * A fitted block: one row per line, one nowrap box per word with the gap fit.ts measured (optical word
 * spacing), so satori never re-wraps or re-spaces what was measured. flexShrink 0: a word box must never
 * be squeezed below its text width (the next word would overprint it). The last copy check
 * (drawnCopy.ts) reads one Lines as one text: a text drawn in several boxes must be a Lines.
 */
export function Lines(p: { f: Fit; color: string; lh: number; align?: 'left' | 'center' }) {
  return (
    <div style={col({ alignItems: p.align === 'center' ? 'center' : 'flex-start' })}>
      {p.f.set.map((l, i) => (
        <div
          key={i}
          style={row({
            ...FAMILY[p.f.font],
            fontSize: p.f.size,
            lineHeight: p.lh,
            letterSpacing: p.f.tracking,
            color: p.color,
            whiteSpace: 'nowrap',
          })}
        >
          {l.words.map((w, k) => (
            <div key={k} style={{ display: 'flex', flexShrink: 0, marginLeft: l.gaps[k] }}>
              {drawable(w, p.f.font)}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

const HEAD_TRACK = -0.018
const HEAD_LH = 1.02
const BODY_LH = 1.36
const KICK_LH = 1.1
/** headline in a box maxW x boxH (lines per size = what fits in boxH) */
const headFit = (
  text: string,
  maxW: number,
  sizes: number[],
  boxH: number,
  lh = HEAD_LH,
  maxLines = 4
) =>
  fit(text, {
    font: 'serif500',
    maxW,
    maxLines,
    sizes,
    trackingEm: HEAD_TRACK,
    mode: 'balance',
    maxH: boxH,
    lh,
  })
/** body copy in a box maxW x boxH */
const bodyFit = (text: string, maxW: number, sizes: number[], boxH: number) =>
  fit(text, { font: 'sans400', maxW, maxLines: 9, sizes, mode: 'para', maxH: boxH, lh: BODY_LH })
const kickFit = (text: string, maxW: number, sizes: number[]) =>
  fit(text, { font: 'serifItalic', maxW, maxLines: 1, sizes })
const lineFit = (
  text: string,
  font: FontKey,
  maxW: number,
  sizes: number[],
  trackingEm = 0,
  upper = false
) => fit(text, { font, maxW, maxLines: 1, sizes, trackingEm, upper })
const CAPS_TRACK = 4.5 / TYPE.caps // em

// ---------------------------------------------------------------- plans

export interface Plan {
  fits: Record<string, Fit>
  /** vertical budget problems ("art 212 < 260") */
  overflow: string[]
  /** fits[*].over or overflow: do not publish this copy in this layout */
  over: boolean
  /** characters the fonts cannot draw (stripped at render; the copy should be fixed) */
  missing: string[]
  /** kept for report compatibility (box fitting has no levels) */
  level: number
  /** layout numbers the component needs */
  n: Record<string, number>
}

function done(
  level: number,
  fits: Record<string, Fit | null>,
  overflow: string[],
  n: Record<string, number>
): Plan {
  const f: Record<string, Fit> = {}
  for (const [k, v] of Object.entries(fits)) if (v) f[k] = v
  const vals = Object.values(f)
  return {
    fits: f,
    overflow,
    over: overflow.length > 0 || vals.some((v) => v.over),
    missing: [...new Set(vals.flatMap((v) => v.missing))],
    level,
    n,
  }
}

/** Letter-spaced caps. Uppercased HERE, before drawable(): satori's textTransform would uppercase after the
 * glyph check, and a lowercase letter the font has can uppercase into one it lacks (a remote font fetch). */
function Caps(p: { children: string; color: string; size?: number; spacing?: number }) {
  return (
    <div
      style={{
        display: 'flex',
        fontFamily: FONT.sans,
        fontWeight: 600,
        fontSize: p.size ?? TYPE.caps,
        letterSpacing: p.spacing ?? 4.5,
        color: p.color,
        lineHeight: 1.1,
        whiteSpace: 'nowrap',
      }}
    >
      {drawable(String(p.children ?? '').toUpperCase(), 'sans600')}
    </div>
  )
}

/** Masthead: caps left/right over a printer's double rule (thick + hairline). ~58px tall. */
function Masthead(p: { left: string; right?: string; t: Theme }) {
  return (
    <div style={col({ width: '100%' })}>
      <div
        style={row({ justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: 18 })}
      >
        <Caps color={p.t.ink}>{p.left}</Caps>
        {p.right ? <Caps color={p.t.ink2}>{p.right}</Caps> : <div style={{ display: 'flex' }} />}
      </div>
      <div style={{ display: 'flex', height: 4, background: p.t.ink }} />
      <div style={{ display: 'flex', height: 1.5, background: p.t.ink, marginTop: 5 }} />
    </div>
  )
}
const MAST_H = 58
const FOOT_H = 64

/** Masthead left + right must share one line (caps 27px, 4.5px tracking) with at least 40px between them. */
function mastFit(m: { left: string; right?: string } | undefined, w: number): Fit | null {
  if (!m) return null
  const txt = m.right ? `${m.left} ${m.right}` : m.left
  return lineFit(txt, 'sans600', w - 40, [TYPE.caps], CAPS_TRACK, true)
}

function Footer(p: { t: Theme; folio?: string; arrow?: boolean }) {
  return (
    <div style={col({ width: '100%' })}>
      <div style={{ display: 'flex', height: 1.5, background: p.t.ink, opacity: 0.85 }} />
      <div style={row({ justifyContent: 'space-between', alignItems: 'center', paddingTop: 16 })}>
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.serif,
            fontWeight: 500,
            fontSize: 36,
            color: p.t.ink,
            letterSpacing: -0.3,
          }}
        >
          DestinyPal
        </div>
        <div style={row({ alignItems: 'center', gap: 14 })}>
          {p.folio ? (
            <div
              style={{
                display: 'flex',
                fontFamily: FONT.sans,
                fontWeight: 400,
                fontSize: TYPE.folio,
                color: p.t.ink2,
                letterSpacing: 1,
              }}
            >
              {drawable(p.folio, 'sans400')}
            </div>
          ) : null}
          {p.arrow ? <img src={svgUri(arrowSvg(p.t.ink))} width={58} height={24} /> : null}
        </div>
      </div>
    </div>
  )
}

const arrowSvg = (ink: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="58" height="24" viewBox="0 0 58 24"><path d="M2 12 C18 11 36 13 54 12 M43 4 L55 12 L43 20" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`

/** Only characters the bundled hanja subset can draw: anything else would trigger a font fetch. */
export function sealChars(s: string): string {
  return Array.from(s)
    .filter((c) => HANJA_SET.has(c))
    .slice(0, 2)
    .join('')
}

/** Seal (dojang): characters reversed out of red, slightly rotated, with uneven ink. */
function Seal(p: { chars: string; size: number; rotate?: number }) {
  const chars = Array.from(sealChars(p.chars))
  if (!chars.length) return null
  const fs = chars.length > 1 ? Math.round(p.size * 0.4) : Math.round(p.size * 0.62)
  return (
    <div
      style={col({
        width: p.size,
        height: p.size,
        background: SEAL,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        transform: `rotate(${p.rotate ?? -3}deg)`,
        position: 'relative',
      })}
    >
      <div
        style={col({
          alignItems: 'center',
          justifyContent: 'center',
          border: `${Math.max(2, Math.round(p.size * 0.022))}px solid ${PAPER}`,
          width: p.size - p.size * 0.14,
          height: p.size - p.size * 0.14,
        })}
      >
        {chars.map((c, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              fontFamily: FONT.hanja,
              fontWeight: 900,
              fontSize: fs,
              lineHeight: 1.02,
              color: PAPER,
            }}
          >
            {c}
          </div>
        ))}
      </div>
      <img
        src={svgUri(sealWearSvg(p.size, PAPER, chars.length + p.size))}
        width={p.size}
        height={p.size}
        style={{ position: 'absolute', top: 0, left: 0 }}
      />
    </div>
  )
}

/** Text colour that reads on an element chip (earth/metal are light: ink; the rest: paper). */
const chipText = (e: Element) => (e === 'earth' || e === 'metal' ? INK : PAPER)

/** Today's pillar (graft from "bold", redrawn as an almanac block): stem band over branch band. */
function PillarBlock(p: {
  stem: string
  stemEl: Element
  stemLabel: string
  branch: string
  branchEl: Element
  branchLabel: string
  t: Theme
  size?: number
}) {
  const s = p.size ?? 128
  const cell = (ch: string, el: Element, top: boolean) => (
    <div
      style={col({
        width: s,
        height: s,
        background: ELEMENT_INK[el],
        alignItems: 'center',
        justifyContent: 'center',
        borderTop: top ? 'none' : `3px solid ${p.t.ink}`,
      })}
    >
      <div
        style={{
          display: 'flex',
          fontFamily: FONT.hanja,
          fontWeight: 900,
          fontSize: Math.round(s * 0.6),
          lineHeight: 1,
          color: chipText(el),
        }}
      >
        {sealChars(ch)}
      </div>
    </div>
  )
  return (
    <div style={row({ alignItems: 'center', gap: 22 })}>
      <div style={col({ border: `4px solid ${p.t.ink}` })}>
        {cell(p.stem, p.stemEl, true)}
        {cell(p.branch, p.branchEl, false)}
      </div>
      <div style={col({ height: s * 2 + 8, justifyContent: 'space-around' })}>
        <div style={col({ gap: 6 })}>
          <Caps color={p.t.ink3} size={22} spacing={3}>
            Top
          </Caps>
          <div
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontWeight: 500,
              fontSize: 36,
              color: p.t.ink,
              lineHeight: 1,
            }}
          >
            {drawable(p.stemLabel, 'serif500')}
          </div>
        </div>
        <div style={col({ gap: 6 })}>
          <Caps color={p.t.ink3} size={22} spacing={3}>
            Bottom
          </Caps>
          <div
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontWeight: 500,
              fontSize: 36,
              color: p.t.ink,
              lineHeight: 1,
            }}
          >
            {drawable(p.branchLabel, 'serif500')}
          </div>
        </div>
      </div>
    </div>
  )
}

/** A tarot card as a slightly tilted object on the page (graft from "bold"). Reversed = turned 180. */
function TiltCard(p: { id: number; reversed?: boolean; t: Theme; h: number; tilt?: number }) {
  const w = Math.round(p.h * 0.625)
  const deg = (p.tilt ?? -4) + (p.reversed ? 180 : 0)
  return (
    <div style={{ display: 'flex', width: w, height: p.h, transform: `rotate(${deg}deg)` }}>
      <img src={svgUri(tarotFace(p.id, p.t))} width={w} height={p.h} />
    </div>
  )
}

/** One art key drawn at height h: the moon is a wide strip (phases over waves), a tarot card a tilted card. */
function ArtFigure(p: { art: ArtKey; t: Theme; h: number; tilt?: number }) {
  if (p.art.kind === 'moon') {
    return (
      <div style={col({ alignItems: 'center', gap: 26, width: '100%' })}>
        <img src={svgUri(artSrc(p.art, p.t))} width={880} height={211} />
        {p.h >= 360 ? (
          <img
            src={svgUri(wavesSvg({ ink: p.t.ink3, paper: p.t.bg, accent: NIGHT_ACCENT }, 800, 3))}
            width={660}
            height={118}
          />
        ) : null}
      </div>
    )
  }
  if (p.art.kind === 'tarot')
    return <TiltCard id={p.art.id} reversed={p.art.reversed} t={p.t} h={p.h} tilt={p.tilt ?? -4} />
  return <img src={svgUri(artSrc(p.art, p.t))} width={p.h} height={p.h} />
}

// ---------------------------------------------------------------- feed specs

interface Base {
  masthead?: { left: string; right?: string }
  folio?: string
  tone?: Tone
}
export interface PillarInfo {
  stem: string
  stemEl: Element
  stemLabel: string
  branch: string
  branchEl: Element
  branchLabel: string
}
/**
 * Feed copy mapping (route params): `h` (the draft hook, <= 60) -> headline; `t` (the subject name,
 * e.g. "Wood Rat day", "The Star") -> kicker / eyebrow; `b` (optional, <= 180) -> body.
 */
export type FeedSpec =
  | (Base & {
      layout: 'almanac'
      art: ArtKey
      seal?: string
      pillar?: PillarInfo
      kicker: string
      headline: string
      body?: string
    })
  | (Base & {
      layout: 'cover'
      eyebrow: string
      headline: string
      body?: string
      art: ArtKey | 'pillars'
      arrow?: boolean
    })
  | (Base & {
      layout: 'plate'
      art: ArtKey
      headline: string
      notes: Array<{ label: string; text: string }>
    })
  | (Base & {
      layout: 'numeral'
      numeral: string
      art: ArtKey
      seal: string
      headline: string
      body?: string
    })
  | (Base & { layout: 'elements'; focus: Element; headline: string; body?: string })
  | (Base & { layout: 'week'; headline: string; body?: string; days: WeekDay[] })

export interface WeekDay {
  wd: string
  date: string
  stem: string
  stemEl: Element
  branch: string
  branchEl: Element
}

const FEED = SIZE.feed
const FP = SAFE.feed
const CONTENT_W = FEED.width - FP.x * 2 // 912
const INNER_H = FEED.height - FP.top - FP.bottom // 1206

// Type ladders (largest first) and text boxes. Box heights are chosen so the art keeps at least its minimum
// with the longest copy the pipeline allows (hook 60, body 180): see fit/report.json.
const PAGE_HEAD = steps(TYPE.pageHead, 64, 4) // 104 … 64
const COVER_HEAD = steps(TYPE.coverHead, 70, 4) // 118 … 70
const BODY_38 = [38, 36, 34, 32]
const BODY_36 = [36, 34, 32, 30]
const HEAD_BOX = 250 // 2 lines at 104, 3 lines from 80 down
const COVER_BOX = 300 // 2 lines at 118, 3 lines from 102 down
const BODY_BOX = 236 // 4 lines at 38, 5 lines from 34 down
const NUM_ART = 400
const NUM_RIGHT = CONTENT_W - NUM_ART - 24 // 488
const NUM_HEAD_BOX = 300
const WEEK_STRIP_H = 372
const ELEMENT_ROW_H = 180

export function planFeed(spec: FeedSpec): Plan {
  const avail = INNER_H - (spec.masthead ? MAST_H : 0) - FOOT_H
  const mast = mastFit(spec.masthead, CONTENT_W)
  switch (spec.layout) {
    case 'almanac': {
      const isCard = spec.art.kind === 'tarot'
      const k = kickFit(spec.kicker, CONTENT_W, steps(TYPE.kicker, 38, 4))
      const h = headFit(spec.headline, CONTENT_W, PAGE_HEAD, HEAD_BOX)
      const b = spec.body ? bodyFit(spec.body, CONTENT_W - 10, BODY_38, BODY_BOX) : null
      const textH =
        blockH(k, KICK_LH) + 16 + blockH(h, HEAD_LH) + (b ? 22 + blockH(b, BODY_LH) : 0) + 34
      const artMin = isCard ? 300 : spec.art.kind === 'moon' ? 240 : 260
      const artH = Math.min(isCard ? 540 : 500, avail - textH - 60)
      return done(0, { mast, k, h, b }, artH < artMin ? [`art ${artH} < ${artMin}`] : [], { artH })
    }
    case 'cover': {
      const e = lineFit(spec.eyebrow, 'sans600', CONTENT_W, [TYPE.caps, 25, 23], CAPS_TRACK, true)
      const h = headFit(spec.headline, CONTENT_W, COVER_HEAD, COVER_BOX, 0.98)
      const b = spec.body ? bodyFit(spec.body, CONTENT_W, BODY_38, BODY_BOX) : null
      const top = spec.masthead ? 44 : 6
      const textH = top + 30 + 26 + blockH(h, 0.98) + (b ? 30 + blockH(b, BODY_LH) : 0)
      const artMin = spec.art === 'pillars' ? 250 : 280
      const artH = Math.min(560, avail - textH - 50)
      return done(0, { mast, e, h, b }, artH < artMin ? [`art ${artH} < ${artMin}`] : [], { artH })
    }
    case 'plate': {
      const h = headFit(spec.headline, CONTENT_W, PAGE_HEAD, HEAD_BOX)
      const notes = spec.notes
        .slice(0, 2)
        .map((n) => bodyFit(n.text, (CONTENT_W - 48) / 2, BODY_36, 245))
      const notesH = Math.max(0, ...notes.map((n) => blockH(n, BODY_LH))) + 40
      const artH = Math.min(580, avail - 48 - blockH(h, HEAD_LH) - notesH - 70)
      const fits: Record<string, Fit | null> = { mast, h }
      notes.forEach((n, i) => (fits[`note${i}`] = n))
      return done(0, fits, artH < 260 ? [`art ${artH} < 260`] : [], { artH })
    }
    case 'numeral': {
      const h = headFit(spec.headline, NUM_RIGHT, steps(86, 56, 4), NUM_HEAD_BOX, HEAD_LH, 5)
      const rowAvail = avail - (Math.round(290 * 0.9) + 44 + 22) - 2
      // body in the right column when it fits there, else full width under the art row
      const rightBox = rowAvail - 20 - blockH(h, HEAD_LH) - 22
      const bR = spec.body ? bodyFit(spec.body, NUM_RIGHT, [34, 32, 30], rightBox) : null
      if (!bR || !bR.over) {
        const artH = Math.min(NUM_ART + 30, rowAvail - 10)
        return done(0, { mast, h, b: bR }, artH < 300 ? [`art ${artH} < 300`] : [], {
          artH,
          below: 0,
        })
      }
      const b = bodyFit(spec.body as string, CONTENT_W, BODY_36, 200)
      const rowH = rowAvail - (24 + blockH(b, BODY_LH) + 30)
      const artH = Math.min(NUM_ART + 30, rowH - 10)
      const of =
        blockH(h, HEAD_LH) > rowH - 20
          ? [`head ${blockH(h, HEAD_LH)} > ${rowH - 20}`]
          : artH < 280
            ? [`art ${artH} < 280`]
            : []
      return done(0, { mast, h, b }, of, { artH, below: 1 })
    }
    case 'elements': {
      const h = headFit(spec.headline, CONTENT_W, PAGE_HEAD, HEAD_BOX)
      const b = spec.body ? bodyFit(spec.body, CONTENT_W, BODY_38, BODY_BOX) : null
      const artH = Math.min(
        400,
        avail - 48 - blockH(h, HEAD_LH) - ELEMENT_ROW_H - (b ? blockH(b, BODY_LH) : 0) - 68 - 50
      )
      return done(0, { mast, h, b }, artH < 200 ? [`art ${artH} < 200`] : [], { artH })
    }
    case 'week': {
      const h = headFit(spec.headline, CONTENT_W, PAGE_HEAD, HEAD_BOX)
      const b = spec.body ? bodyFit(spec.body, CONTENT_W, BODY_36, BODY_BOX) : null
      const used = 44 + blockH(h, HEAD_LH) + WEEK_STRIP_H + 30 + (b ? blockH(b, BODY_LH) : 0) + 34
      return done(0, { mast, h, b }, used > avail ? [`text ${used} > ${avail}`] : [], {
        slack: avail - used,
      })
    }
  }
}

export function FeedPost({ spec, plan }: { spec: FeedSpec; plan?: Plan }) {
  const t = theme(spec.tone)
  const p = plan ?? planFeed(spec)
  return (
    <Page t={t} w={FEED.width} h={FEED.height} pad={FP}>
      {spec.masthead ? (
        <Masthead left={spec.masthead.left} right={spec.masthead.right} t={t} />
      ) : null}
      <FeedBody spec={spec} t={t} p={p} />
      <Footer t={t} folio={spec.folio} arrow={spec.layout === 'cover' && spec.arrow} />
    </Page>
  )
}

function FeedBody({ spec, t, p }: { spec: FeedSpec; t: Theme; p: Plan }) {
  const F = p.fits
  const artH = Math.max(120, p.n.artH ?? 0)
  switch (spec.layout) {
    case 'almanac': {
      return (
        <div style={col({ flexGrow: 1, width: '100%' })}>
          <div
            style={row({
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: spec.pillar ? 'space-between' : 'center',
              position: 'relative',
              paddingLeft: spec.pillar ? 10 : 0,
            })}
          >
            <ArtFigure art={spec.art} t={t} h={artH} />
            {spec.pillar ? (
              <PillarBlock
                {...spec.pillar}
                t={t}
                size={Math.min(128, Math.round((artH - 20) / 2.6))}
              />
            ) : null}
            {spec.seal && !spec.pillar ? (
              <div style={{ display: 'flex', position: 'absolute', right: 30, bottom: 24 }}>
                <Seal chars={spec.seal} size={128} />
              </div>
            ) : null}
          </div>
          <div style={col({ paddingBottom: 34 })}>
            <Lines f={F.k} color={t.kicker} lh={KICK_LH} />
            <div style={{ display: 'flex', height: 16 }} />
            <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
            {F.b ? <div style={{ display: 'flex', height: 22 }} /> : null}
            {F.b ? <Lines f={F.b} color={t.ink2} lh={BODY_LH} /> : null}
          </div>
        </div>
      )
    }
    case 'cover': {
      const top = spec.masthead ? 44 : 6
      return (
        <div style={col({ flexGrow: 1, width: '100%', paddingTop: top })}>
          <Caps color={t.ink2} size={F.e.size} spacing={F.e.tracking}>
            {F.e.text}
          </Caps>
          <div style={{ display: 'flex', height: 26 }} />
          <Lines f={F.h} color={t.ink} lh={0.98} />
          {F.b ? <div style={{ display: 'flex', height: 30 }} /> : null}
          {F.b ? <Lines f={F.b} color={t.ink2} lh={BODY_LH} /> : null}
          <div
            style={row({
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingBottom: 16,
            })}
          >
            {spec.art === 'pillars' ? (
              <PillarStamps t={t} size={Math.max(110, Math.min(188, artH - 110))} />
            ) : (
              // ArtFigure keeps each drawing's own shape: a tarot card stays 5:8 (and turns when reversed),
              // the moon stays a wide strip. A raw square <img> squashed both.
              <ArtFigure art={spec.art} t={t} h={artH} />
            )}
          </div>
        </div>
      )
    }
    case 'plate': {
      const noteW = (CONTENT_W - 48) / 2
      return (
        <div style={col({ flexGrow: 1, width: '100%', paddingTop: 48 })}>
          <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
          <div style={row({ flexGrow: 1, alignItems: 'center', justifyContent: 'center' })}>
            <img src={svgUri(artSrc(spec.art, t))} width={Math.round(artH * 1.6)} height={artH} />
          </div>
          <div style={row({ gap: 48, paddingBottom: 34 })}>
            {spec.notes.slice(0, 2).map((n, i) => (
              <div key={i} style={col({ width: noteW, gap: 12 })}>
                <Caps color={t.ink3} size={24}>
                  {n.label}
                </Caps>
                <Lines f={F[`note${i}`]} color={t.ink2} lh={BODY_LH} />
              </div>
            ))}
          </div>
        </div>
      )
    }
    case 'numeral': {
      const below = p.n.below === 1
      return (
        <div style={col({ flexGrow: 1, width: '100%' })}>
          <div
            style={row({
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 44,
              paddingBottom: 22,
            })}
          >
            <div
              style={{
                display: 'flex',
                fontFamily: FONT.serif,
                fontWeight: 500,
                fontSize: 290,
                lineHeight: 0.9,
                letterSpacing: -10,
                color: t.ink,
              }}
            >
              {drawable(spec.numeral, 'serif500')}
            </div>
            <Seal chars={spec.seal} size={150} rotate={4} />
          </div>
          <div style={{ display: 'flex', height: 1.5, background: t.ink }} />
          <div style={row({ flexGrow: 1, alignItems: 'center', gap: 24, marginLeft: -30 })}>
            <img src={svgUri(artSrc(spec.art, t))} width={artH} height={artH} />
            <div style={col({ width: NUM_RIGHT })}>
              <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
              {F.b && !below ? <div style={{ display: 'flex', height: 22 }} /> : null}
              {F.b && !below ? <Lines f={F.b} color={t.ink2} lh={BODY_LH} /> : null}
            </div>
          </div>
          {F.b && below ? (
            <div style={col({ paddingTop: 24, paddingBottom: 30 })}>
              <Lines f={F.b} color={t.ink2} lh={BODY_LH} />
            </div>
          ) : null}
        </div>
      )
    }
    case 'elements': {
      return (
        <div style={col({ flexGrow: 1, width: '100%', paddingTop: 48 })}>
          <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
          <div style={row({ flexGrow: 1, alignItems: 'center', justifyContent: 'center' })}>
            <img
              src={svgUri(
                elementSvg(spec.focus, { ink: t.ink, paper: t.bg }, artH, t.deep ?? undefined)
              )}
              width={artH}
              height={artH}
            />
          </div>
          <ElementRow focus={spec.focus} t={t} />
          {F.b ? (
            <div style={{ display: 'flex', paddingTop: 34, paddingBottom: 34 }}>
              <Lines f={F.b} color={t.ink2} lh={BODY_LH} />
            </div>
          ) : (
            <div style={{ display: 'flex', height: 34 }} />
          )}
        </div>
      )
    }
    case 'week': {
      return (
        <div style={col({ flexGrow: 1, width: '100%', paddingTop: 44 })}>
          <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
          <div style={row({ flexGrow: 1, alignItems: 'center' })}>
            <WeekStrip days={spec.days} t={t} />
          </div>
          {F.b ? (
            <div style={{ display: 'flex', paddingBottom: 34 }}>
              <Lines f={F.b} color={t.ink2} lh={BODY_LH} />
            </div>
          ) : null}
        </div>
      )
    }
  }
}

const ELEMENTS: Element[] = ['wood', 'fire', 'earth', 'metal', 'water']

/** The five marks drawn as ONE svg (one resvg decode), labels as HTML under fixed-width columns. */
function ElementRow(p: {
  focus?: Element
  t: Theme
  counts?: Partial<Record<Element, number>>
  size?: number
  width?: number
}) {
  const sz = p.size ?? 120
  const W = p.width ?? CONTENT_W
  const colW = W / 5
  const dotsH = p.counts ? 44 : 0
  const parts: string[] = []
  ELEMENTS.forEach((e, i) => {
    const x = Math.round(i * colW + (colW - sz) / 2)
    parts.push(
      nestSvg(
        elementSvg(
          e,
          { ink: p.t.ink, paper: p.t.bg },
          sz,
          p.t.deep && p.focus !== e ? p.t.deep : undefined
        ),
        x,
        0,
        sz,
        sz
      )
    )
    if (p.counts) {
      const n = p.counts[e] ?? 0
      for (let k = 0; k < 3; k++) {
        const cx = i * colW + colW / 2 + (k - 1) * 36
        parts.push(
          `<circle cx="${cx}" cy="${sz + 26}" r="12" fill="${k < n ? ELEMENT_INK[e] : 'none'}" stroke="${p.t.ink}" stroke-width="3"/>`
        )
      }
    }
  })
  return (
    <div style={col({ width: W })}>
      <img src={svgUri(groupSvg(W, sz + dotsH, parts))} width={W} height={sz + dotsH} />
      <div style={row({ width: W, marginTop: 8 })}>
        {ELEMENTS.map((e) => (
          <div key={e} style={col({ width: colW, alignItems: 'center', gap: 6 })}>
            <div
              style={{
                display: 'flex',
                fontFamily: FONT.serif,
                fontWeight: 500,
                fontSize: 40,
                color: p.focus && p.focus !== e ? p.t.ink3 : p.t.ink,
              }}
            >
              {ELEMENT_LABEL[e]}
            </div>
            {p.focus === e ? (
              <div style={{ display: 'flex', width: 70, height: 4, background: p.t.ink }} />
            ) : (
              <div style={{ display: 'flex', height: 4 }} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A week as seven almanac columns: weekday, date, the day's two characters in their element colours. */
function WeekStrip(p: { days: WeekDay[]; t: Theme }) {
  const W = CONTENT_W
  const cw = Math.floor(W / 7)
  return (
    <div
      style={row({
        width: W,
        borderTop: `3px solid ${p.t.ink}`,
        borderBottom: `3px solid ${p.t.ink}`,
      })}
    >
      {p.days.map((d, i) => (
        <div
          key={i}
          style={col({
            width: cw,
            alignItems: 'center',
            paddingTop: 22,
            paddingBottom: 24,
            gap: 10,
            borderLeft: i ? `1.5px solid ${p.t.ink}` : 'none',
          })}
        >
          <Caps color={p.t.ink2} size={24} spacing={3}>
            {d.wd}
          </Caps>
          <div
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontWeight: 500,
              fontSize: 56,
              lineHeight: 1,
              color: p.t.ink,
            }}
          >
            {drawable(d.date, 'serif500')}
          </div>
          <div style={col({ border: `3px solid ${p.t.ink}`, marginTop: 6 })}>
            {[
              [d.stem, d.stemEl],
              [d.branch, d.branchEl],
            ].map(([ch, el], j) => (
              <div
                key={j}
                style={col({
                  width: 84,
                  height: 84,
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: ELEMENT_INK[el as Element],
                  borderTop: j ? `2px solid ${p.t.ink}` : 'none',
                })}
              >
                <div
                  style={{
                    display: 'flex',
                    fontFamily: FONT.hanja,
                    fontWeight: 900,
                    fontSize: 52,
                    lineHeight: 1,
                    color: chipText(el as Element),
                  }}
                >
                  {sealChars(ch)}
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontStyle: 'italic',
              fontWeight: 500,
              fontSize: 30,
              color: p.t.ink,
              marginTop: 4,
            }}
          >
            {ELEMENT_LABEL[d.stemEl]}
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- four pillars (synthetic example chart)

interface Pillar {
  label: string
  stem: string
  stemEl: Element
  branch: string
  branchEl: Element
}
/** Synthetic example (no real person): born Dec 20, 1994, 10 a.m. in Seoul. Pillars from the repo's saju engine. */
const EXAMPLE_PILLARS: Pillar[] = [
  { label: 'Year', stem: '甲', stemEl: 'wood', branch: '戌', branchEl: 'earth' },
  { label: 'Month', stem: '丙', stemEl: 'fire', branch: '子', branchEl: 'water' },
  { label: 'Day', stem: '庚', stemEl: 'metal', branch: '辰', branchEl: 'earth' },
  { label: 'Hour', stem: '辛', stemEl: 'metal', branch: '巳', branchEl: 'fire' },
]

/** Cover art: the four pillars as four seal stamps (size = stamp edge; ~size + 100 tall in all). */
function PillarStamps(p: { size?: number; t: Theme }) {
  const s = p.size ?? 188
  return (
    <div style={row({ gap: Math.round(s * 0.16), alignItems: 'flex-end' })}>
      {EXAMPLE_PILLARS.map((pl, i) => (
        <div key={i} style={col({ alignItems: 'center', gap: 18 })}>
          <Seal chars={pl.stem + pl.branch} size={s} rotate={[-3, 2, -1, 3][i]} />
          <div style={row({ gap: 8, marginTop: 6 })}>
            <Chip el={pl.stemEl} ink={p.t.ink} />
            <Chip el={pl.branchEl} ink={p.t.ink} />
          </div>
          <Caps color={p.t.ink2} size={26} spacing={4}>
            {pl.label}
          </Caps>
        </div>
      ))}
    </div>
  )
}

function Chip(p: { el: Element; size?: number; ink?: string }) {
  const s = p.size ?? 26
  return (
    <div
      style={{
        display: 'flex',
        width: s,
        height: s,
        background: ELEMENT_INK[p.el],
        border: `3px solid ${p.ink ?? INK}`,
      }}
    />
  )
}

/** Chart height for a cell height: caps header (~50) + two cells. */
const chartH = (cellH: number) => 50 + cellH * 2 + 8

function PillarChart(p: { highlight?: number; t: Theme; only?: number; cellH?: number }) {
  const ch = p.cellH ?? 236
  return (
    <div style={row({ gap: 18, width: '100%' })}>
      {EXAMPLE_PILLARS.map((pl, i) => {
        const hi = p.highlight === i
        const empty = p.only !== undefined && p.only !== i
        const cell = (c: string, el: Element, top: boolean) => (
          <div
            style={col({
              alignItems: 'center',
              justifyContent: 'center',
              height: ch,
              gap: 6,
              background: hi && top ? SEAL : 'transparent',
              borderTop: top ? 'none' : `2px ${empty ? 'dashed' : 'solid'} ${p.t.ink}`,
            })}
          >
            {empty ? (
              <div
                style={{
                  display: 'flex',
                  fontFamily: FONT.serif,
                  fontWeight: 500,
                  fontSize: Math.round(ch * 0.4),
                  lineHeight: 1,
                  color: p.t.ink3,
                }}
              >
                ?
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  fontFamily: FONT.hanja,
                  fontWeight: 900,
                  fontSize: Math.round(ch * 0.49),
                  lineHeight: 1.05,
                  color: hi && top ? PAPER : INK,
                }}
              >
                {c}
              </div>
            )}
            {empty || ch < 150 ? null : (
              <div style={row({ alignItems: 'center', gap: 10 })}>
                <Chip el={el} size={22} />
                <div
                  style={{
                    display: 'flex',
                    fontFamily: FONT.sans,
                    fontWeight: 600,
                    fontSize: 30,
                    color: hi && top ? PAPER : INK_2,
                  }}
                >
                  {ELEMENT_LABEL[el]}
                </div>
              </div>
            )}
          </div>
        )
        return (
          <div
            key={i}
            style={col({
              flex: 1,
              border: `${hi ? 5 : 3}px ${empty ? 'dashed' : 'solid'} ${p.t.ink}`,
              background: empty ? 'transparent' : PAPER_SHADE,
            })}
          >
            <div
              style={row({
                justifyContent: 'center',
                paddingTop: 12,
                paddingBottom: 10,
                borderBottom: `2px ${empty ? 'dashed' : 'solid'} ${p.t.ink}`,
              })}
            >
              <Caps color={empty ? p.t.ink : INK} size={24} spacing={3.5}>
                {pl.label}
              </Caps>
            </div>
            {cell(pl.stem, pl.stemEl, true)}
            {cell(pl.branch, pl.branchEl, false)}
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- carousel slides

export type SlideFigure =
  | { kind: 'chart'; highlight?: number; caption?: string }
  | { kind: 'daymaster' }
  | { kind: 'counts'; counts: Partial<Record<Element, number>>; note?: string }
  /** the post's own drawing (what the route uses: the copy is about the draft, not the example chart) */
  | { kind: 'art'; art: ArtKey }

/**
 * Slide copy mapping: cover heading (<= 60) / body (<= 180); detail heading (<= 70) / body (<= 180).
 * The CTA slide's words are code's (the route picks them per category), never the model's. `tone` is the
 * carousel's paper (one tone for every slide); `foot` the detail slides' folio label.
 */
export type SlideSpec =
  | {
      k: 'cover'
      i: number
      n: number
      eyebrow: string
      headline: string
      body?: string
      art?: ArtKey | 'pillars'
      tone?: Tone
    }
  | {
      k: 'detail'
      i: number
      n: number
      section: string
      headline: string
      body: string
      figure: SlideFigure
      tone?: Tone
      foot?: string
    }
  | {
      k: 'cta'
      i: number
      n: number
      headline: string
      body?: string
      cta: string
      art?: ArtKey
      tone?: Tone
    }

const SLIDE_HEAD = steps(TYPE.slideHead, 56, 4) // 84 … 56
const SLIDE_HEAD_BOX = 220 // 2 lines at 84, 3 lines from 71 down
const SLIDE_BODY_BOX = 260 // 5 lines at 38
const CTA_W = 860
/** minimum figure room on a detail slide */
const FIG_MIN: Record<SlideFigure['kind'], number> = {
  chart: 300,
  daymaster: 300,
  counts: 290,
  art: 260,
}

export function planSlide(spec: SlideSpec): Plan {
  if (spec.k === 'cover') return planFeed(coverSpec(spec))
  if (spec.k === 'cta') {
    const h = headFit(spec.headline, CTA_W, PAGE_HEAD, HEAD_BOX)
    const b = spec.body ? bodyFit(spec.body, 820, BODY_38, BODY_BOX) : null
    const c = lineFit(spec.cta, 'serifItalic', 820, [58, 52, 46])
    const textH =
      56 +
      blockH(h, HEAD_LH) +
      (b ? 24 + blockH(b, BODY_LH) : 0) +
      40 +
      Math.ceil(c.size * 1.25) +
      18
    // the "?" chart (or the post's drawing) shrinks before the text does
    const chartRoom = INNER_H - FOOT_H - textH - 30
    if (spec.art) {
      const artH = Math.min(spec.art.kind === 'tarot' ? 460 : 420, chartRoom)
      return done(0, { h, b, c }, artH < 220 ? [`art ${artH} < 220`] : [], { artH })
    }
    const cellH = Math.min(150, Math.floor((chartRoom - 58) / 2))
    return done(0, { h, b, c }, cellH < 90 ? [`chart cell ${cellH} < 90`] : [], { cellH })
  }
  const s = spec
  const sec = mastFit({ left: s.section, right: `${s.i} / ${s.n}` }, CONTENT_W)
  const h = headFit(s.headline, CONTENT_W, SLIDE_HEAD, SLIDE_HEAD_BOX)
  const b = bodyFit(s.body, CONTENT_W, BODY_38, SLIDE_BODY_BOX)
  const capH = s.figure.kind === 'chart' && s.figure.caption ? 16 + 40 : 0
  const fig = INNER_H - MAST_H - 52 - blockH(h, HEAD_LH) - 24 - blockH(b, BODY_LH) - 30 - FOOT_H
  const cap =
    s.figure.kind === 'chart'
      ? fitCaption(s.figure.caption)
      : s.figure.kind === 'counts'
        ? fitNote(s.figure.note)
        : null
  return done(
    0,
    { sec, h, b, cap },
    fig - capH < FIG_MIN[s.figure.kind] ? [`figure ${fig - capH} < ${FIG_MIN[s.figure.kind]}`] : [],
    { fig: fig - capH }
  )
}
const coverSpec = (spec: Extract<SlideSpec, { k: 'cover' }>): FeedSpec => ({
  layout: 'cover',
  eyebrow: spec.eyebrow,
  headline: spec.headline,
  body: spec.body,
  art: spec.art ?? 'pillars',
  arrow: true,
  tone: spec.tone,
})
const fitCaption = (c?: string) => (c ? lineFit(c, 'serifItalic', CONTENT_W, [32, 30, 28]) : null)
const fitNote = (c?: string) =>
  c
    ? fit(c, {
        font: 'serifItalic',
        maxW: CONTENT_W,
        maxLines: 2,
        sizes: [44, 40, 36],
        mode: 'balance',
      })
    : null

export function Slide({ spec, plan }: { spec: SlideSpec; plan?: Plan }) {
  const t = theme(spec.tone)
  const folio = `${spec.i} / ${spec.n}`
  const p = plan ?? planSlide(spec)
  if (spec.k === 'cover') {
    // no pager, no "swipe", no URL on the cover: just the small arrow (and the top-right stays clear for IG's icon)
    return <FeedPost spec={coverSpec(spec)} plan={p} />
  }
  const F = p.fits
  if (spec.k === 'cta') {
    return (
      <Page t={t} w={FEED.width} h={FEED.height} pad={FP} grainSeed={11}>
        <div style={col({ flexGrow: 1, alignItems: 'center', justifyContent: 'center' })}>
          {spec.art ? (
            <ArtFigure art={spec.art} t={t} h={Math.max(160, p.n.artH ?? 0)} />
          ) : (
            <PillarChart t={t} only={-1} cellH={p.n.cellH} />
          )}
          <div style={{ display: 'flex', height: 56 }} />
          <Lines f={F.h} color={t.ink} lh={HEAD_LH} align="center" />
          {F.b ? <div style={{ display: 'flex', height: 24 }} /> : null}
          {F.b ? <Lines f={F.b} color={t.ink2} lh={BODY_LH} align="center" /> : null}
          <div style={col({ alignItems: 'center', marginTop: 40, gap: 14 })}>
            <Lines f={F.c} color={t.ink} lh={1.25} align="center" />
            <div
              style={{
                display: 'flex',
                width: Math.min(560, Math.max(360, Math.round(F.c.width))),
                height: 4,
                // seal red vanishes on the fire plate (#9f3721); plates take the page ink instead
                background: t.paper === 'field' ? t.ink : SEAL,
              }}
            />
          </div>
        </div>
        <Footer t={t} folio={folio} />
      </Page>
    )
  }
  return (
    <Page t={t} w={FEED.width} h={FEED.height} pad={FP} grainSeed={7 + spec.i}>
      <Masthead left={spec.section} right={folio} t={t} />
      <div style={col({ flexGrow: 1, paddingTop: 52 })}>
        <Lines f={F.h} color={t.ink} lh={HEAD_LH} />
        <div style={{ display: 'flex', height: 24 }} />
        <Lines f={F.b} color={t.ink2} lh={BODY_LH} />
        <div style={col({ flexGrow: 1, justifyContent: 'center', paddingBottom: 30 })}>
          <Figure f={spec.figure} t={t} room={p.n.fig} cap={F.cap ?? null} />
        </div>
      </div>
      <Footer t={t} folio={spec.foot} />
    </Page>
  )
}

/** Figures scale to the room the text leaves (`room` px tall). */
function Figure({ f, t, room, cap }: { f: SlideFigure; t: Theme; room: number; cap: Fit | null }) {
  if (f.kind === 'art') {
    const h = Math.max(200, Math.min(f.art.kind === 'tarot' ? 520 : 460, room))
    return (
      <div style={row({ justifyContent: 'center' })}>
        <ArtFigure art={f.art} t={t} h={h} />
      </div>
    )
  }
  if (f.kind === 'chart') {
    const cellH = Math.max(110, Math.min(236, Math.floor((room - 58) / 2)))
    return (
      <div style={col({ gap: 16 })}>
        <PillarChart highlight={f.highlight} t={t} cellH={cellH} />
        {cap ? <Lines f={cap} color={t.ink3} lh={1.2} /> : null}
      </div>
    )
  }
  if (f.kind === 'counts') {
    const noteH = cap ? blockH(cap, 1.15) + 44 : 0
    const size = Math.max(84, Math.min(150, room - 110 - noteH))
    return (
      <div style={col({ gap: 44, alignItems: 'center' })}>
        <ElementRow t={t} counts={f.counts} size={size} />
        {cap ? <Lines f={cap} color={t.ink2} lh={1.15} align="center" /> : null}
      </div>
    )
  }
  const k = Math.max(0.62, Math.min(1, room / 400))
  return (
    <div style={row({ alignItems: 'center', gap: Math.round(56 * k), justifyContent: 'center' })}>
      <Seal chars="庚" size={Math.round(300 * k)} rotate={-2} />
      <div style={col({ gap: Math.round(16 * k) })}>
        <img
          src={svgUri(elementSvg('metal', { ink: t.ink, paper: t.bg }, 180))}
          width={Math.round(180 * k)}
          height={Math.round(180 * k)}
        />
        <Caps color={t.ink3} size={26}>
          Day Master
        </Caps>
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.serif,
            fontWeight: 500,
            fontSize: Math.round(72 * k),
            color: t.ink,
            lineHeight: 1,
          }}
        >
          Yang Metal
        </div>
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.serif,
            fontStyle: 'italic',
            fontWeight: 500,
            fontSize: Math.round(40 * Math.max(k, 0.8)),
            color: t.ink2,
            lineHeight: 1.1,
          }}
        >
          steady, exacting, fair
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- stories (1080x1920)

export interface StorySpec {
  tone?: Tone
  masthead: { left: string; right?: string }
  art?: ArtKey
  /** a finished feed image (data URI) shown as a "new post" card */
  post?: { src: string; w: number; h: number }
  seal?: string
  center?: { big: string; small: string } // text inside a ring
  kicker: string
  headline: string
  body?: string
  lists?: Array<{ label: string; items: string[] }>
  cta: string
}

const STORY_W = SIZE.story.width - SAFE.story.x * 2 // 888
const STORY_HEAD = steps(TYPE.storyHead, 68, 4) // 108 … 68
const STORY_HEAD_BOX = 300 // 2 lines at 108, 3 lines from 98 down
const STORY_BODY_BOX = 260 // 4 lines at 40, 5 lines from 38 down
const STORY_AVAIL = SIZE.story.height - SAFE.story.top - SAFE.story.bottom - MAST_H - 44 - 60 // 1148
const LIST_ITEM = [44, 40, 36]

// The 60-day ring's centre label ("Day 48" over "OF 60"). The ring (art/ring.ts, a 600 drawing) puts its
// dots on radius 250 and today's marker is r 19 + a 3 stroke, so everything inside radius 228 is clear;
// the label keeps a 14-unit margin inside that. Sized once for the widest "Day N" of the cycle so every
// morning story sets the same size, and never wider than the clear disc at the label box's top edge
// (a two-digit day at 22% of the art covered today's marker at 3 or 9 o'clock).
const RING_CLEAR = (250 - 19 - 3 - 14) / 600
const RING_BIG_LH = 0.9
const RING_BIG_TRACK = -2
const RING_DAYS = Array.from({ length: 60 }, (_, k) => `Day ${k + 1}`)
const ringSmallSize = (artH: number) => Math.max(26, Math.round(artH * 0.055))
const ringBigW = (label: string, size: number) => measure(label, 'serif500', size, RING_BIG_TRACK)
export function ringLabelSize(artH: number, label: string): number {
  const r = artH * RING_CLEAR
  const smallH = ringSmallSize(artH) * 1.1
  for (let size = Math.round(artH * 0.22); size > 24; size -= 2) {
    const w = Math.max(ringBigW(label, size), ...RING_DAYS.map((d) => ringBigW(d, size)))
    const halfH = (size * RING_BIG_LH + smallH) / 2
    if ((w / 2) ** 2 + halfH ** 2 <= r * r) return size
  }
  return 24
}

export function planStory(spec: StorySpec): Plan {
  const mast = mastFit(spec.masthead, STORY_W)
  const k = kickFit(spec.kicker, STORY_W, steps(54, 38, 4))
  const h = headFit(spec.headline, STORY_W, STORY_HEAD, STORY_HEAD_BOX)
  const b = spec.body ? bodyFit(spec.body, 840, [40, 38, 36, 34], STORY_BODY_BOX) : null
  const lists = spec.lists?.slice(0, 2) ?? []
  const listW = (STORY_W - 40) / 2
  const items: Record<string, Fit> = {}
  lists.forEach((l, i) =>
    l.items
      .slice(0, 4)
      .forEach((it, j) => (items[`li${i}_${j}`] = lineFit(it, 'serif500', listW, LIST_ITEM)))
  )
  const itemSize = Math.min(...Object.values(items).map((f) => f.size), LIST_ITEM[0])
  const listsH = lists.length
    ? 24 +
      46 +
      Math.max(...lists.map((l) => Math.min(4, l.items.length))) * Math.ceil(itemSize * 1.15 + 10) +
      10
    : 0
  const c = lineFit(spec.cta, 'serifItalic', STORY_W - 230, [38, 34, 30])
  const textH =
    blockH(k, KICK_LH) + 18 + blockH(h, HEAD_LH) + (b ? 18 + blockH(b, BODY_LH) : 0) + listsH
  const artMin = spec.art || spec.post ? 340 : 0
  const artH = Math.min(760, STORY_AVAIL - textH - 90)
  return done(0, { mast, k, h, b, c, ...items }, artH < artMin ? [`art ${artH} < ${artMin}`] : [], {
    artH,
    itemSize,
  })
}

export function Story({ spec, plan }: { spec: StorySpec; plan?: Plan }) {
  const t = theme(spec.tone)
  const S = SAFE.story
  const p = plan ?? planStory(spec)
  const F = p.fits
  const artH = Math.max(200, p.n.artH)
  const centered = spec.art?.kind === 'tarot' || !!spec.post
  return (
    <Page
      t={t}
      w={SIZE.story.width}
      h={SIZE.story.height}
      pad={{ x: S.x, top: S.top, bottom: S.bottom }}
      grainSeed={spec.tone === 'night' ? 17 : 5}
    >
      <Masthead left={spec.masthead.left} right={spec.masthead.right} t={t} />
      <div
        style={row({
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        })}
      >
        {spec.post ? (
          <div style={{ display: 'flex', position: 'relative', transform: 'rotate(-2deg)' }}>
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                left: 16,
                top: 16,
                width: Math.round(artH * 0.8),
                height: artH,
                background: t.ink,
                opacity: 0.85,
              }}
            />
            <img
              src={spec.post.src}
              width={Math.round(artH * 0.8)}
              height={artH}
              style={{ border: `3px solid ${t.ink}` }}
            />
          </div>
        ) : spec.art && spec.center ? (
          <div style={{ display: 'flex', position: 'relative', width: artH, height: artH }}>
            <img src={svgUri(artSrc(spec.art, t))} width={artH} height={artH} />
            <div
              style={col({
                position: 'absolute',
                left: 0,
                top: 0,
                width: artH,
                height: artH,
                alignItems: 'center',
                justifyContent: 'center',
              })}
            >
              <div
                style={{
                  display: 'flex',
                  fontFamily: FONT.serif,
                  fontWeight: 500,
                  fontSize: ringLabelSize(artH, spec.center.big),
                  lineHeight: RING_BIG_LH,
                  color: t.ink,
                  letterSpacing: RING_BIG_TRACK,
                }}
              >
                {drawable(spec.center.big, 'serif500')}
              </div>
              <Caps color={t.ink2} size={ringSmallSize(artH)} spacing={5}>
                {spec.center.small}
              </Caps>
            </div>
          </div>
        ) : spec.art ? (
          <ArtFigure art={spec.art} t={t} h={artH} tilt={-4} />
        ) : null}
        {spec.seal ? (
          <div style={{ display: 'flex', position: 'absolute', right: 0, bottom: 20 }}>
            <Seal chars={spec.seal} size={136} />
          </div>
        ) : null}
      </div>
      <div style={col({ alignItems: centered ? 'center' : 'flex-start' })}>
        <Lines f={F.k} color={t.kicker} lh={KICK_LH} align={centered ? 'center' : 'left'} />
        <div style={{ display: 'flex', height: 18 }} />
        <Lines f={F.h} color={t.ink} lh={HEAD_LH} align={centered ? 'center' : 'left'} />
        {F.b ? <div style={{ display: 'flex', height: 18 }} /> : null}
        {F.b ? (
          <Lines f={F.b} color={t.ink2} lh={BODY_LH} align={centered ? 'center' : 'left'} />
        ) : null}
        {spec.lists ? (
          <div style={row({ gap: 40, marginTop: 24, width: '100%' })}>
            {spec.lists.slice(0, 2).map((l, i) => (
              <div
                key={i}
                style={col({ flex: 1, gap: 10, borderTop: `3px solid ${t.ink}`, paddingTop: 16 })}
              >
                <Caps color={t.ink3} size={26}>
                  {l.label}
                </Caps>
                {l.items.slice(0, 4).map((it, j) => (
                  <div
                    key={j}
                    style={{
                      display: 'flex',
                      fontFamily: FONT.serif,
                      fontWeight: 500,
                      fontSize: p.n.itemSize,
                      color: t.ink,
                      lineHeight: 1.15,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {drawable(F[`li${i}_${j}`]?.text ?? it, 'serif500')}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div style={col({ width: '100%', marginTop: 44 })}>
        <div style={{ display: 'flex', height: 1.5, background: t.ink }} />
        <div style={row({ justifyContent: 'space-between', alignItems: 'center', paddingTop: 18 })}>
          <div
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontWeight: 500,
              fontSize: 38,
              color: t.ink,
            }}
          >
            DestinyPal
          </div>
          <Lines f={F.c} color={t.ink} lh={1.2} />
        </div>
      </div>
    </Page>
  )
}

// ---------------------------------------------------------------- reels (1080x1920 PNG): cover + kinetic beats

export interface ReelCoverSpec {
  tone?: Tone
  eyebrow: string
  headline: string
  art: ArtKey
  note: string
}

const REEL_W = SIZE.story.width - SAFE.reel.x * 2 // 888
const REEL_INNER = SIZE.story.height - SAFE.reel.top - SAFE.reel.bottom // 1290
const REEL_HEAD = steps(132, 80, 4)
const REEL_HEAD_BOX = 420 // 3 lines at 132, 4 lines from 104 down

export function planReel(spec: ReelCoverSpec): Plan {
  const e = lineFit(spec.eyebrow, 'sans600', REEL_W, [30, 28, 26], 4.5 / 30, true)
  const h = headFit(spec.headline, REEL_W, REEL_HEAD, REEL_HEAD_BOX, 1.0, 5)
  const note = lineFit(spec.note, 'serifItalic', REEL_W - 230, [38, 34, 30])
  const artH = Math.min(
    620,
    REEL_INNER - (Math.ceil(e.size * 1.1) + 18 + 4 + 40) - blockH(h, 1.0) - 80 - 30
  )
  return done(0, { e, h, note }, artH < 360 ? [`art ${artH} < 360`] : [], { artH })
}

/**
 * Reel cover (sent as cover_url). Everything sits inside y 300-1590: the grid shows y 240-1680 as a 3:4
 * tile and the Reels UI covers the top ~250 / bottom ~320 / right ~120. Top-right stays empty (IG icon).
 */
export function ReelCover({ spec, plan }: { spec: ReelCoverSpec; plan?: Plan }) {
  const t = theme(spec.tone)
  const R = SAFE.reel
  const p = plan ?? planReel(spec)
  const F = p.fits
  const artH = Math.max(240, p.n.artH)
  return (
    <Page t={t} w={1080} h={1920} pad={{ x: R.x, top: R.top, bottom: R.bottom }} grainSeed={23}>
      <Caps color={t.ink2} size={F.e.size} spacing={F.e.tracking}>
        {F.e.text}
      </Caps>
      <div style={{ display: 'flex', height: 18 }} />
      <div style={{ display: 'flex', height: 4, background: t.ink, width: 240 }} />
      <div style={{ display: 'flex', height: 40 }} />
      <Lines f={F.h} color={t.ink} lh={1.0} />
      <div style={row({ flexGrow: 1, alignItems: 'center', justifyContent: 'center' })}>
        <ArtFigure art={spec.art} t={t} h={artH} tilt={-3} />
      </div>
      <div
        style={row({ justifyContent: 'space-between', alignItems: 'center', paddingBottom: 20 })}
      >
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.serif,
            fontWeight: 500,
            fontSize: 40,
            color: t.ink,
          }}
        >
          DestinyPal
        </div>
        <Lines f={F.note} color={t.ink2} lh={1.2} />
      </div>
    </Page>
  )
}

export interface BeatSpec {
  tone?: Tone
  label: string
  text: string
  mark: Element
  i: number
  /** frames in the reel; 0 = unknown (no folio drawn) */
  n: number
}

const BEAT_W = SIZE.story.width - SAFE.reel.x - SAFE.reel.right // 834
const BEAT_HEAD = steps(140, 84, 4)
const BEAT_BOX = 572 // 4 lines at 140

export function planBeat(spec: BeatSpec): Plan {
  const l = lineFit(spec.label, 'sans600', BEAT_W, [28, 26, 24], 4.5 / 28, true)
  const h = headFit(spec.text, BEAT_W, BEAT_HEAD, BEAT_BOX, 1.02, 5)
  const used = Math.ceil(l.size * 1.1) + 230 + 40 + blockH(h, 1.02) + 70
  return done(0, { l, h }, used > REEL_INNER ? [`text ${used} > ${REEL_INNER}`] : [], {})
}

/** One kinetic reel frame: one sentence, big, centred inside x 96-930 / y 300-1590. */
export function Beat({ spec, plan }: { spec: BeatSpec; plan?: Plan }) {
  const t = theme(spec.tone)
  const R = SAFE.reel
  const p = plan ?? planBeat(spec)
  const F = p.fits
  return (
    <Page
      t={t}
      w={1080}
      h={1920}
      pad={{ x: R.x, top: R.top, bottom: R.bottom }}
      grainSeed={30 + spec.i}
    >
      <Caps color={t.ink2} size={F.l.size} spacing={F.l.tracking}>
        {F.l.text}
      </Caps>
      <div style={col({ flexGrow: 1, justifyContent: 'center', paddingRight: R.right - R.x })}>
        <img
          src={svgUri(elementSvg(spec.mark, { ink: t.ink, paper: t.bg }, 230, t.deep ?? undefined))}
          width={230}
          height={230}
        />
        <div style={{ display: 'flex', height: 40 }} />
        <Lines f={F.h} color={t.ink} lh={1.02} />
      </div>
      {/* the folio stays left of the Reels button column (x > 930), like the text above */}
      <div
        style={row({
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: 20,
          paddingRight: R.right - R.x,
        })}
      >
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.serif,
            fontWeight: 500,
            fontSize: 38,
            color: t.ink,
          }}
        >
          DestinyPal
        </div>
        <div
          style={{
            display: 'flex',
            fontFamily: FONT.sans,
            fontWeight: 400,
            fontSize: 28,
            color: t.ink2,
          }}
        >
          {spec.n >= spec.i && spec.i > 0 ? `${spec.i} / ${spec.n}` : ''}
        </div>
      </div>
    </Page>
  )
}
