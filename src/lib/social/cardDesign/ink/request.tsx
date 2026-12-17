// Card route query -> one ink layout (the element, its size and its output format).
//
// Pure apart from logging: no clock, no network, no filesystem. The route wraps the element in
// ImageResponse with inkFonts(); everything a request can carry goes through the whitelists in params.ts
// and every text through fit.ts, so odd input renders (smaller, shorter or without the odd characters)
// instead of crashing or making @vercel/og fetch a fallback font.
//
// Copy mapping (the same for every variant): h = the draft hook -> headline; t = the subject name
// ("Wood-Rat day (甲子)", "The Star (upright)") -> kicker / eyebrow; b = optional body. Slides keep their
// legacy meaning (t = slide heading, b = slide body) and beats theirs (t = the beat sentence).
//
// When the fitter says the copy cannot fit (plan.over), the card falls back step by step to a shorter field
// (kicker -> the category label, body dropped, headline -> the shorter title, then a word-boundary cut) and
// logs the step. A post never ships clipped text.
import type { ReactElement } from 'react'
import { logger } from '@/lib/logger'
import { oneAnimalTexts } from '@/lib/social/publicTextRules'
import { SOCIAL_CATEGORIES, type SocialCategory } from '@/lib/social/types'
import { SIZE, type Element } from './tokens'
import {
  Beat,
  FeedPost,
  ReelCover,
  Slide,
  Story,
  planBeat,
  planFeed,
  planReel,
  planSlide,
  planStory,
  sealChars,
  theme,
  type ArtKey,
  type BeatSpec,
  type FeedSpec,
  type Plan,
  type ReelCoverSpec,
  type SlideSpec,
  type StorySpec,
  type Tone,
} from './layouts'
import {
  BRANCH_TABLE,
  STEM_TABLE,
  artElement,
  defaultTone,
  oneAnimalTitle,
  parseArtKey,
  parseDateLabel,
  parseDays,
  parseFeedLayout,
  parseLists,
  parsePillar,
  parseTone,
} from './params'
import { tarotInfo } from './art/tarot'

export type InkVariant = 'feed' | 'slide' | 'story' | 'cover' | 'beat'

export interface InkCard {
  variant: InkVariant
  element: ReactElement
  width: number
  height: number
  format: 'jpeg' | 'png'
  /** the page colour (JPEG flatten background) */
  background: string
  plan: Plan
  /** '' = the copy fitted as sent; otherwise the fallback steps that made it fit */
  fallback: string
}

/** Words on the image per category (EN only: the ink fonts carry no Hangul; KO requests stay legacy). */
export const INK_LABEL: Record<SocialCategory, { mast: string; folio: string; eyebrow: string }> = {
  saju: { mast: 'The Daily Almanac', folio: 'Saju', eyebrow: 'Saju, in plain English' },
  calendar: { mast: 'The Daily Almanac', folio: 'Calendar', eyebrow: 'The Saju calendar' },
  zodiac: { mast: 'The twelve animals', folio: 'Korean zodiac', eyebrow: 'The Korean zodiac' },
  tarot: { mast: 'Card of the day', folio: 'Tarot', eyebrow: 'Tarot' },
  astrology: { mast: 'Sign spotlight', folio: 'Astrology', eyebrow: 'Astrology' },
  compatibility: { mast: 'Compatibility', folio: 'Compatibility', eyebrow: 'Saju compatibility' },
}

const MAX_SLIDES = 10

function category(raw: string | null): SocialCategory {
  return (SOCIAL_CATEGORIES as readonly string[]).includes(raw ?? '')
    ? (raw as SocialCategory)
    : 'saju'
}

// Emoji, the invisible pieces an emoji leaves behind (ZWJ, variation selectors, keycap, skin tones, tag
// characters), flag letters, and stray #tags: the ink fonts draw none of them, and a hook that carried them
// printed double spaces and indented lines (the same clean-up as the short-video kit's beats). A tag needs
// a letter, so "#1" stays. Every other invisible format character (soft hyphen, bidi marks, zero-width
// space: Unicode Cf) goes too: a soft hyphen printed as a visible "and-" mid-line.
const EMOJI_RE = /\p{Extended_Pictographic}/gu
const EMOJI_LEFTOVER_RE = /[\u20e3\ufe0e\ufe0f\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]|\p{Cf}/gu
const TAG = '#[\\p{L}\\p{N}_]*\\p{L}[\\p{L}\\p{N}_]*'
// a run of two or more tags, or a tag that ends its sentence, is a tag block: out
const TAG_RUN_RE = new RegExp(`(^|\\s)${TAG}(?:\\s+${TAG})+(?=\\s|$)`, 'gu')
const TAG_END_RE = new RegExp(`(^|\\s)${TAG}(?=\\s*(?:[.!?,;:)]|$))`, 'gu')
// a lone tag inside a sentence is a word ("today: #saju says rest" -> "saju says rest"): keep the word
const TAG_WORD_RE = /(^|\s)#(?=[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*\s+\p{Ll})/gu
const TAG_RE = new RegExp(`(^|\\s)${TAG}`, 'gu')
// a dash or bullet that opens the copy reads as a stray list mark; a hyphen or en dash right before a digit
// is a minus sign and stays ("-5° outside")
const LEAD_MARK_RE = /^(?:(?:[—•·*>]|[–-](?!\d))+\s*)+/
// a zero-width space separates two words: it becomes a space, not nothing ("Rest\u200btoday" -> "Rest today")
const ZWSP_RE = /\u200b/g

/**
 * One line of request text: emoji, invisible marks and #tags out (a lone tag inside a sentence keeps its
 * word; a zero-width space becomes a space), control characters out, a leading dash or bullet out (a minus
 * sign before a digit stays), whitespace folded, capped (the fitter decides the rest).
 */
export function requestText(raw: string | null, max: number): string {
  const s = (raw ?? '')
    .slice(0, max * 4)
    .replace(EMOJI_RE, ' ')
    .replace(ZWSP_RE, ' ')
    .replace(EMOJI_LEFTOVER_RE, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(TAG_RUN_RE, '$1')
    .replace(TAG_END_RE, '$1')
    .replace(TAG_WORD_RE, '$1')
    .replace(TAG_RE, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .replace(LEAD_MARK_RE, '')
  const chars = Array.from(s)
  return chars.length > max ? chars.slice(0, max).join('').trim() : s
}

function intParam(raw: string | null, min: number, max: number, fallback: number): number {
  const n = parseInt(raw || '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** Cut at a word boundary to about 3/4 of the length, with an ellipsis (never mid-word when avoidable). */
export function shorten(s: string, min = 14): string {
  const chars = Array.from(s)
  if (chars.length <= min) return s
  const max = Math.max(min, Math.floor(chars.length * 0.75))
  const cut = chars.slice(0, max).join('')
  const at = cut.lastIndexOf(' ')
  const base = at > max * 0.5 ? cut.slice(0, at) : cut
  return `${base.replace(/[\s,;:—–·-]+$/, '')}…`
}

const ELEMENT_HANJA: Record<string, Element> = {
  木: 'wood',
  火: 'fire',
  土: 'earth',
  金: 'metal',
  水: 'water',
}

/**
 * Art for a URL without `a` (drafts stored before the ink design): read the legacy glyph `g`. A stem+branch
 * pair is the day pillar (its animal in the stem's element); an element character is that element. A single
 * branch is NOT drawn as an animal: on zodiac posts it is the day's branch, and the image must never pair
 * the day's animal with the sign the post is about.
 */
export function artFromGlyph(g: string, v: SocialCategory): ArtKey {
  const chars = Array.from(g)
  const stem = STEM_TABLE.find((s) => s.ch === chars[0])
  const branch = BRANCH_TABLE.find((b) => b.ch === chars[1])
  if (stem && branch) return { kind: 'animal', animal: branch.animal, element: stem.el }
  const el = ELEMENT_HANJA[chars[0] ?? '']
  if (el) return { kind: 'element', element: el }
  const lone = BRANCH_TABLE.find((b) => b.ch === chars[0])
  if (lone) return { kind: 'element', element: lone.el }
  if (v === 'tarot') return { kind: 'moon' }
  if (v === 'astrology') return { kind: 'planet', planet: 'sun' }
  return { kind: 'element', element: v === 'compatibility' ? 'water' : 'earth' }
}

/** The tarot card's printed name for the kicker ("The Star", "Three of Cups, reversed"). */
function tarotKicker(a: ArtKey): string | null {
  if (a.kind !== 'tarot') return null
  const name = tarotInfo(a.id).name
  return name ? `${name}${a.reversed ? ', reversed' : ''}` : null
}

type Rec = Record<string, unknown>
interface Fields {
  head: string
  kick?: string
  body?: string
  lists?: string
}

/**
 * Render the first version of the copy that fits: each step fixes what the plan reports (an over-long kicker
 * becomes the category label, an over-long body is dropped, an over-long headline becomes the shorter title
 * and then is cut at a word boundary). Gives up after a few steps and renders the last plan (over = true).
 */
function settle<S extends Rec>(
  first: S,
  planOf: (s: S) => Plan,
  f: Fields,
  alt: { kick?: string; head?: string }
): { spec: S; plan: Plan; steps: string[] } {
  let spec = first
  let plan = planOf(spec)
  const steps: string[] = []
  for (let k = 0; k < 8 && plan.over; k++) {
    const fit = (key?: string) => (key ? plan.fits[keyFit(key)] : undefined)
    const tooTall = plan.overflow.length > 0
    let next: S | null = null
    let step = ''
    if (f.kick && fit(f.kick)?.over && alt.kick && spec[f.kick] !== alt.kick) {
      next = { ...spec, [f.kick]: alt.kick }
      step = 'kicker'
    } else if (f.lists && (tooTall || fit(f.head)?.over) && Array.isArray(spec[f.lists])) {
      next = { ...spec, [f.lists]: undefined }
      step = 'lists'
    } else if (f.body && spec[f.body] && (tooTall || fit(f.body)?.over || fit(f.head)?.over)) {
      next = { ...spec, [f.body]: undefined }
      step = 'body'
    } else if (fit(f.head)?.over || tooTall) {
      const head = String(spec[f.head] ?? '')
      if (alt.head && alt.head !== head && alt.head.length < head.length) {
        next = { ...spec, [f.head]: alt.head }
        step = 'title'
      } else {
        const cut = shorten(head)
        if (cut !== head) {
          next = { ...spec, [f.head]: cut }
          step = 'cut'
        }
      }
    }
    if (!next) break
    spec = next
    plan = planOf(spec)
    steps.push(step)
  }
  return { spec, plan, steps }
}

/** spec field -> the plan's fit key */
function keyFit(field: string): string {
  switch (field) {
    case 'kicker':
      return 'k'
    case 'headline':
      return 'h'
    case 'body':
      return 'b'
    case 'text':
      return 'h'
    default:
      return field
  }
}

function card(
  variant: InkVariant,
  element: ReactElement,
  size: { width: number; height: number },
  format: 'jpeg' | 'png',
  tone: Tone,
  r: { plan: Plan; steps: string[] }
): InkCard {
  return {
    variant,
    element,
    width: size.width,
    height: size.height,
    format,
    background: theme(tone).bg,
    plan: r.plan,
    fallback: r.steps.join('>'),
  }
}

/**
 * An all-animal post (the Monday 12-animal week, Ipchun, Lunar New Year): its slides list three animals each
 * and its hook may name several, so the one-animal rule does not apply. The URL says so with za=all
 * (cardImageUrl.allAnimalsPost); the week strip (days=) only ever belongs to the Monday post, so a card URL
 * saved before za existed still counts.
 */
function allAnimalsQuery(q: URLSearchParams): boolean {
  return q.get('za') === 'all' || parseDays(q.get('days')) !== null
}

/**
 * Zodiac image text names one animal (owner rule: two animals side by side read as a pairing). The regular
 * zodiac hook names the luckiest and the take-care animal; the card keeps the art's animal
 * (publicTextRules.oneAnimalTexts). An emptied headline falls back to the title at the call sites. All-animal
 * posts keep their text.
 */
function zodiacImageTexts(
  v: SocialCategory,
  art: ArtKey,
  allAnimals: boolean,
  ...texts: string[]
): string[] {
  if (v !== 'zodiac' || allAnimals) return texts
  return oneAnimalTexts(texts, art.kind === 'animal' ? art.animal : undefined)
}

/** Card route query -> ink card. Never throws for any query string (the route still guards the render). */
export function inkCardFromQuery(q: URLSearchParams): InkCard {
  const v = category(q.get('v'))
  const label = INK_LABEL[v]
  const s = q.get('s')
  const jpg = q.get('fmt') === 'jpg'
  const g = requestText(q.get('g'), 4)
  const parsed = parseArtKey(q.get('a'))
  const art: ArtKey = parsed && parsed !== 'pillars' ? parsed : artFromGlyph(g, v)
  const tone: Tone = parseTone(q.get('tone')) ?? defaultTone(parsed ?? art)
  const dl = parseDateLabel(q.get('dl'))
  // 띠운세는 이미지 한 장에 띠 한 마리 — 이미 저장된 URL(예전 후크)도 렌더에서 고친다.
  const [t, h, b] = zodiacImageTexts(
    v,
    art,
    allAnimalsQuery(q),
    oneAnimalTitle(requestText(q.get('t'), 90), v),
    requestText(q.get('h'), 140),
    requestText(q.get('b'), 240)
  )
  const kicker = tarotKicker(art) ?? t
  // the kicker never repeats the headline (a hook that fell back to the title printed it twice): the label
  const kickerOver = (headline: string) => (kicker && kicker !== headline ? kicker : label.eyebrow)
  // seal: only the bundled hanja (max 2); never on zodiac posts (their glyph is the day's branch) and
  // never on a tarot card (the card face is the whole figure)
  const seal = v === 'zodiac' || art.kind === 'tarot' ? '' : sealChars(g)

  if (s === 'slide') return slideCard(q, v, art, parsed, tone, jpg)
  if (s === 'beat') {
    const spec: BeatSpec = {
      tone,
      label: label.eyebrow,
      text: t || h || label.eyebrow,
      mark: artElement(art),
      i: intParam(q.get('i'), 1, 99, 1),
      n: intParam(q.get('n'), 0, 99, 0),
    }
    const r = settle(
      spec as unknown as Rec,
      (x) => planBeat(x as unknown as BeatSpec),
      { head: 'text' },
      {}
    )
    const fin = r.spec as unknown as BeatSpec
    return card(
      'beat',
      <Beat spec={fin} plan={r.plan} />,
      SIZE.story,
      jpg ? 'jpeg' : 'png',
      tone,
      r
    )
  }
  if (s === 'cover') {
    const spec: ReelCoverSpec = {
      tone,
      eyebrow: label.eyebrow,
      headline: h || t || label.eyebrow,
      art,
      note: dl ?? label.folio,
    }
    const r = settle(
      spec as unknown as Rec,
      (x) => planReel(x as unknown as ReelCoverSpec),
      { head: 'headline' },
      { head: t }
    )
    const fin = r.spec as unknown as ReelCoverSpec
    return card('cover', <ReelCover spec={fin} plan={r.plan} />, SIZE.story, 'jpeg', tone, r)
  }
  if (s === 'story') {
    const newpost = q.get('k') === 'newpost'
    const lists = parseLists(q.get('li'))
    const spec: StorySpec = {
      tone,
      masthead: {
        left: newpost ? 'New on the feed' : art.kind === 'tarot' ? 'Card of the day' : 'Today',
        ...(dl ? { right: dl } : {}),
      },
      art,
      ...(seal ? { seal } : {}),
      ...(art.kind === 'ring' ? { center: { big: `Day ${art.today + 1}`, small: 'of 60' } } : {}),
      kicker: kickerOver(h || t || label.eyebrow),
      headline: h || t || label.eyebrow,
      ...(b ? { body: b } : {}),
      ...(lists.length ? { lists } : {}),
      cta: newpost
        ? 'See it on our profile'
        : art.kind === 'tarot'
          ? 'Pull a card — link in bio'
          : 'Your day — link in bio',
    }
    const r = settle(
      spec as unknown as Rec,
      (x) => planStory(x as unknown as StorySpec),
      { head: 'headline', kick: 'kicker', body: 'body', lists: 'lists' },
      { kick: label.eyebrow, head: t }
    )
    const fin = r.spec as unknown as StorySpec
    return card('story', <Story spec={fin} plan={r.plan} />, SIZE.story, 'jpeg', tone, r)
  }

  // feed post (no s): almanac page by default, the cover layout or the week strip on request
  const days = parseDays(q.get('days'))
  const want = parseFeedLayout(q.get('l'))
  const layout =
    days && (want === 'week' || !q.get('l')) ? 'week' : want === 'week' ? 'almanac' : want
  const masthead = {
    left: layout === 'week' ? 'The week ahead' : label.mast,
    ...(dl ? { right: dl } : {}),
  }
  const base = { tone, masthead, folio: label.folio }
  let spec: FeedSpec
  let fields: Fields
  if (layout === 'week' && days) {
    spec = {
      ...base,
      layout: 'week',
      headline: h || t || label.mast,
      ...(b ? { body: b } : {}),
      days,
    }
    fields = { head: 'headline', body: 'body' }
  } else if (layout === 'cover') {
    spec = {
      ...base,
      layout: 'cover',
      eyebrow: label.eyebrow,
      headline: h || t || label.eyebrow,
      ...(b ? { body: b } : {}),
      art: parsed === 'pillars' ? 'pillars' : art,
    }
    fields = { head: 'headline', body: 'body' }
  } else {
    const pillar = parsePillar(q.get('p'))
    spec = {
      ...base,
      layout: 'almanac',
      art,
      ...(pillar ? { pillar } : seal ? { seal } : {}),
      kicker: kickerOver(h || t || label.mast),
      headline: h || t || label.mast,
      ...(b ? { body: b } : {}),
    }
    fields = { head: 'headline', kick: 'kicker', body: 'body' }
  }
  const r = settle(spec as unknown as Rec, (x) => planFeed(x as unknown as FeedSpec), fields, {
    kick: label.eyebrow,
    head: t,
  })
  const fin = r.spec as unknown as FeedSpec
  return card(
    'feed',
    <FeedPost spec={fin} plan={r.plan} />,
    SIZE.feed,
    jpg ? 'jpeg' : 'png',
    tone,
    r
  )
}

/** Code-fixed words of the last carousel slide (the model never writes them). */
const CTA_COPY: Record<'chart' | 'tarot' | 'astrology', { headline: string; body: string }> = {
  chart: {
    headline: 'Your chart has eight characters.',
    body: 'Your birth year gives you two. The month, day and hour give the other six.',
  },
  tarot: { headline: 'Draw a card for yourself.', body: 'One card, read in plain English.' },
  astrology: {
    headline: 'You are more than a Sun sign.',
    body: 'Your Moon and rising sign come from your birth time and place.',
  },
}
const CTA_LINE = 'Free reading — link in bio'

function slideCard(
  q: URLSearchParams,
  v: SocialCategory,
  art: ArtKey,
  parsed: ArtKey | 'pillars' | null,
  tone: Tone,
  jpg: boolean
): InkCard {
  const label = INK_LABEL[v]
  const n = intParam(q.get('n'), 1, MAX_SLIDES, 1)
  const i = intParam(q.get('i'), 1, n, 1)
  const kRaw = q.get('k')
  const k: 'cover' | 'detail' | 'cta' = kRaw === 'cover' || kRaw === 'cta' ? kRaw : 'detail'
  const [heading, body] = zodiacImageTexts(
    v,
    art,
    allAnimalsQuery(q),
    requestText(q.get('t'), 90),
    requestText(q.get('b'), 240)
  )
  let spec: SlideSpec
  let fields: Fields
  if (k === 'cover') {
    spec = {
      k,
      i,
      n,
      eyebrow: label.eyebrow,
      headline: heading || label.eyebrow,
      ...(body ? { body } : {}),
      art: parsed === 'pillars' ? 'pillars' : art,
      tone,
    }
    fields = { head: 'headline', body: 'body' }
  } else if (k === 'cta') {
    const copy = CTA_COPY[v === 'tarot' ? 'tarot' : v === 'astrology' ? 'astrology' : 'chart']
    spec = {
      k,
      i,
      n,
      headline: copy.headline,
      body: copy.body,
      cta: CTA_LINE,
      ...(v === 'tarot' || v === 'astrology' ? { art } : {}),
      tone,
    }
    fields = { head: 'headline', body: 'body' }
  } else {
    spec = {
      k,
      i,
      n,
      section: label.eyebrow,
      headline: heading || label.eyebrow,
      body: body || ' ',
      figure: { kind: 'art', art },
      tone,
      foot: label.folio,
    }
    fields = { head: 'headline' }
  }
  const r = settle(spec as unknown as Rec, (x) => planSlide(x as unknown as SlideSpec), fields, {})
  const fin = r.spec as unknown as SlideSpec
  return card('slide', <Slide spec={fin} plan={r.plan} />, SIZE.feed, jpg ? 'jpeg' : 'png', tone, r)
}

/**
 * Log a card that needed a copy fallback (or still does not fit). Only validated values reach the log: the
 * route is public, so a raw query param would let anyone write arbitrary-length text into it.
 */
export function logInkFallback(c: InkCard, q: URLSearchParams): void {
  if (!c.fallback && !c.plan.over) return
  logger.warn('[social/card] ink copy did not fit — fallback', {
    variant: c.variant,
    v: category(q.get('v')),
    steps: c.fallback,
    stillOver: c.plan.over,
    overflow: c.plan.overflow.slice(0, 3),
  })
}
