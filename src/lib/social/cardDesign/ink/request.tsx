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
//
// The last step before the renderer (inkCardFromQuery): every text the finished card will draw is read from
// its element tree and checked with the copy pipeline's rules (drawnCopy.ts). Any hit and the card is built
// again with the title in place of the hook, then with the category labels only — the drawn text, not the
// sent text, is what must pass, whatever happened to it on the way (clean-up, cuts, fonts, fallbacks).
import type { ReactElement } from 'react'
import { logger } from '@/lib/logger'
import { drawnLine } from '@/lib/social/drawnText'
import { oneAnimalTexts } from '@/lib/social/publicTextRules'
import { SOCIAL_CATEGORIES, type SocialCategory } from '@/lib/social/types'
import { SIZE, type Element } from './tokens'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { drawnCopy, unsafeDrawnCopy } from './drawnCopy'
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
  /** which copy the card draws: 'sent', or the safe fallback the drawn-copy check chose */
  copy: InkCopy
}

/**
 * Which copy a card draws: as sent; the title in place of the hook (no body, no lists — on a slide or a
 * beat, whose t is the copy itself, the category label); or the category labels only (no request text).
 */
export type InkCopy = 'sent' | 'title' | 'label'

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

/**
 * One line of request text as the card draws it (drawnText.drawnLine — the safety checks read the same drawn
 * form, so a text the check passed cannot turn into another sentence on the image): emoji, invisible marks
 * and #tags out (a lone tag inside a sentence keeps its word; a zero-width space becomes a space), control
 * characters out, a leading dash or bullet out (a minus sign before a digit stays), whitespace folded,
 * capped (the fitter decides the rest).
 */
export function requestText(raw: string | null, max: number): string {
  const s = drawnLine((raw ?? '').slice(0, max * 4))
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

/**
 * The Ipchun countdown story's fixed words (ko/en pair; the card draws en). The day stories share its call
 * to action while the profile link opens our 2027 pages (k=y2027, stories.ts).
 */
export const STORY_COUNTDOWN_MAST = { ko: '입춘 카운트다운', en: 'Ipchun countdown' } as const
export const STORY_COUNTDOWN_CTA = {
  ko: '나의 2027 — 프로필 링크',
  en: 'Your 2027 — link in bio',
} as const
/**
 * The countdown's call to action while the free 2027 preview is closed (YEAR_REPORT_2027 off: /2027 is a
 * 404 and the bio does not point there) — the free reading, like the y2027 posts' own links then
 * (series.y2027PreviewLinkOn, same switch).
 */
export const STORY_COUNTDOWN_CTA_NO_2027 = {
  ko: '무료 운세 — 프로필 링크',
  en: 'Free reading — link in bio',
} as const

/** The countdown CTA for the current /2027 switch. */
export function storyCountdownCta(
  env: Record<string, string | undefined> = process.env
): (typeof STORY_COUNTDOWN_CTA)['en'] | (typeof STORY_COUNTDOWN_CTA_NO_2027)['en'] {
  return isYearReportEnabled(env) ? STORY_COUNTDOWN_CTA.en : STORY_COUNTDOWN_CTA_NO_2027.en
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
    copy: 'sent',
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

/**
 * Card route query -> ink card. Never throws for any query string (the route still guards the render).
 *
 * The choke point: the finished card's drawn texts (drawnCopy — after the clean-up, the one-animal cut,
 * settle()'s cuts and fallbacks, each font's glyph set) must pass the copy rules (bannedHits +
 * copySafetyHits, as one drawn field, holiday rules on). A card that fails is built again with the title in
 * place of the hook, then with the labels only, each checked the same way; the labels-only card is drawn
 * even if it still fails (only fixed words remain), and the log says so.
 */
export function inkCardFromQuery(q: URLSearchParams): InkCard {
  const sent = buildInk(q, 'sent')
  const hits = unsafeDrawnCopy(drawnCopy(sent.element))
  if (hits.length === 0) return sent
  let c = sent
  let still: string[] = hits
  for (const copy of ['title', 'label'] as const) {
    c = { ...buildInk(q, copy), copy }
    still = unsafeDrawnCopy(drawnCopy(c.element))
    if (still.length === 0) break
  }
  // only validated values: rule names (a fixed set), never the request text (the route is public)
  logger.warn('[social/card] ink copy unsafe as drawn — fallback', {
    reason: 'unsafe_drawn',
    variant: c.variant,
    v: category(q.get('v')),
    copy: c.copy,
    hits: hits.slice(0, 4),
    stillUnsafe: still.slice(0, 4),
  })
  return c
}

/** One build of the card at one copy level (inkCardFromQuery picks the level). */
function buildInk(q: URLSearchParams, copy: InkCopy): InkCard {
  const v = category(q.get('v'))
  const label = INK_LABEL[v]
  const s = q.get('s')
  const jpg = q.get('fmt') === 'jpg'
  const g = requestText(q.get('g'), 4)
  const parsed = parseArtKey(q.get('a'))
  const art: ArtKey = parsed && parsed !== 'pillars' ? parsed : artFromGlyph(g, v)
  const tone: Tone = parseTone(q.get('tone')) ?? defaultTone(parsed ?? art)
  const dl = copy === 'label' ? null : parseDateLabel(q.get('dl'))
  // a fallback level drops request text: 'title' keeps only t (the subject name; on a slide or a beat t is
  // the copy itself, so it goes too), 'label' keeps none
  const keep = (key: 't' | 'h' | 'b') =>
    copy === 'sent' || (copy === 'title' && key === 't' && s !== 'slide' && s !== 'beat')
  const text = (key: 't' | 'h' | 'b', max: number) =>
    keep(key) ? requestText(q.get(key), max) : ''
  if (s === 'slide') return slideCard(q, v, art, parsed, tone, jpg, text)
  // 띠운세는 이미지 한 장에 띠 한 마리 — 이미 저장된 URL(예전 후크)도 렌더에서 고친다.
  const [t, h, b] = zodiacImageTexts(
    v,
    art,
    allAnimalsQuery(q),
    oneAnimalTitle(text('t', 90), v),
    text('h', 140),
    text('b', 240)
  )
  const kicker = (copy === 'label' ? null : tarotKicker(art)) ?? t
  // the kicker never repeats the headline (a hook that fell back to the title printed it twice): the label,
  // or no kicker when the headline is the label
  const kickerOver = (headline: string) =>
    kicker && kicker !== headline ? kicker : label.eyebrow !== headline ? label.eyebrow : ''
  // seal: only the bundled hanja (max 2); never on zodiac posts (their glyph is the day's branch) and
  // never on a tarot card (the card face is the whole figure)
  const seal = v === 'zodiac' || art.kind === 'tarot' ? '' : sealChars(g)
  if (s === 'beat') {
    const spec: BeatSpec = {
      tone,
      label: label.eyebrow,
      // no copy (a fallback card): the masthead words, not the label printed above it a second time
      text: t || h || label.mast,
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
      headline: h || t || label.mast,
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
    // the Ipchun countdown (stories.ts countdownFrame): fixed masthead and call to action; its kicker, headline,
    // body and the ET/PT lists come in the request like any story and pass the same drawn-copy check
    const countdown = q.get('k') === 'countdown'
    const lists = copy === 'sent' ? parseLists(q.get('li')) : []
    // a "New on the feed" story's t is its kicker line ("Korean zodiac · New reel"), not a headline: an h
    // the one-animal rule emptied (a URL stored before the rule) falls back to the label, never to that line
    const headline = h || (newpost ? '' : t) || label.eyebrow
    const spec: StorySpec = {
      tone,
      masthead: {
        left: newpost
          ? 'New on the feed'
          : countdown
            ? STORY_COUNTDOWN_MAST.en
            : art.kind === 'tarot'
              ? 'Card of the day'
              : 'Today',
        ...(dl ? { right: dl } : {}),
      },
      art,
      ...(seal ? { seal } : {}),
      ...(art.kind === 'ring' ? { center: { big: `Day ${art.today + 1}`, small: 'of 60' } } : {}),
      kicker: kickerOver(headline),
      headline,
      ...(b ? { body: b } : {}),
      ...(lists.length ? { lists } : {}),
      cta: newpost
        ? 'See it on our profile'
        : countdown || q.get('k') === 'y2027'
          ? storyCountdownCta()
          : 'Your day — link in bio',
    }
    const r = settle(
      spec as unknown as Rec,
      (x) => planStory(x as unknown as StorySpec),
      { head: 'headline', kick: 'kicker', body: 'body', lists: 'lists' },
      // a newpost story's t is its kicker line: the headline's shorter fallback is the label, or the
      // kicker printed twice ("Saju · 5 slides" over "Saju · 5 slides")
      { kick: label.eyebrow, head: newpost ? label.eyebrow : t }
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
      // no copy (a fallback card): the label under the masthead, not the masthead words again
      kicker: kickerOver(h || t || label.eyebrow),
      headline: h || t || label.eyebrow,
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

/**
 * Code-fixed words of the last carousel slide (the model never writes them). They lead to CTA_LINE, so they
 * offer only what every page behind the profile link gives (bioTarget.ts): a reading from a birth date.
 */
const CTA_COPY: Record<'chart' | 'tarot' | 'astrology', { headline: string; body: string }> = {
  chart: {
    headline: 'Your chart has eight characters.',
    body: 'Your birth year gives you two. The month, day and hour give the other six.',
  },
  tarot: {
    headline: 'That card was for everyone.',
    body: 'A reading of your own starts with your birth date.',
  },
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
  jpg: boolean,
  text: (key: 't' | 'b', max: number) => string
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
    text('t', 90),
    text('b', 240)
  )
  let spec: SlideSpec
  let fields: Fields
  if (k === 'cover') {
    spec = {
      k,
      i,
      n,
      eyebrow: label.eyebrow,
      // no copy (a fallback card): the masthead words, not the eyebrow printed a second time
      headline: heading || label.mast,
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
      headline: heading || label.mast,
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
