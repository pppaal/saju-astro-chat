// Strict parsers for the ink card route's query params (src/app/api/social/card/route.tsx).
//
// Every parser is a whitelist: anything it does not recognise returns null and the route falls back to
// a default. Nothing here reads the clock, the network or the filesystem, so the same URL always renders
// the same image.
//
//   d     design            legacy | ink (SOCIAL_CARD_DESIGN=legacy forces legacy for every URL)
//   a     art key           animal:<animal>:<el> | el:<el> | tarot:<0-77>[r] | moon | solstice |
//                           planet:<planet>[:<el>] | ring:<0-59> | pillars
//   tone  paper             day | night | wood | fire | earth | water | metal (metal = day: Metal's colour
//                           is white, i.e. the cream paper itself; the palette has no grey plate)
//   p     pillar block      two characters: a stem then a branch, e.g. 甲子
//   days  week strip        seven <Wd><date><stem><branch> items joined by ',' (Mon21己巳,Tue22庚午,…)
//   dl    date label        short Latin text for the masthead / note, e.g. "Wed · Dec 16"
//   l     feed layout       almanac (default) | cover | week
//   li    story lists       up to two "<label>:<item>|<item>…" groups joined by ';'
import type { ArtKey, PillarInfo, Tone, WeekDay } from './layouts'
import { ANIMALS, type Animal } from './art/zodiac'
import type { Planet } from './art/sky'
import { TAROT_SUIT_ELEMENT, parseTarotKey, tarotInfo } from './art/tarot'
import { fontSafe } from './fit'
import type { Element } from './tokens'

export type CardDesign = 'legacy' | 'ink'

/**
 * Zodiac subject names carry a second animal ("Ox rising · Tiger caution (Wood day)"). Image text keeps the
 * one the post is about: two animals side by side read as a pairing (owner rule: one animal per image).
 */
export function oneAnimalTitle(t: string, category: string): string {
  return category === 'zodiac' ? t.replace(/\s*·\s*[A-Za-z]+ caution\b/i, '').trim() : t
}

/**
 * Which design renders a request. SOCIAL_CARD_DESIGN=legacy is the kill switch: it wins over any `d`
 * param, so URLs already stored in drafts (and fetched later by Instagram) roll back too. Otherwise the
 * default is ink and `d=legacy` asks for the old card on one URL (admin comparison).
 */
export function cardDesign(param: string | null, env: string | undefined): CardDesign {
  const e = (env ?? '').trim().toLowerCase()
  if (e === 'legacy' || e === 'off' || e === 'false' || e === '0') return 'legacy'
  return (param ?? '').trim().toLowerCase() === 'legacy' ? 'legacy' : 'ink'
}

export const ELEMENTS: readonly Element[] = ['wood', 'fire', 'earth', 'metal', 'water']
const PLANETS: readonly Planet[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn']
export const TONES: readonly Tone[] = ['day', 'night', 'wood', 'fire', 'earth', 'water']

const isElement = (s: string): s is Element => (ELEMENTS as readonly string[]).includes(s)
const isAnimal = (s: string): s is Animal => (ANIMALS as readonly string[]).includes(s)
const isPlanet = (s: string): s is Planet => (PLANETS as readonly string[]).includes(s)

const ART_MAX = 32

/** `a` -> art key, or null for anything outside the grammar (never throws). */
export function parseArtKey(raw: string | null | undefined): ArtKey | 'pillars' | null {
  const s = (raw ?? '').trim()
  if (!s || s.length > ART_MAX || !/^[a-z0-9:]+$/.test(s)) return null
  if (s === 'moon') return { kind: 'moon' }
  if (s === 'solstice') return { kind: 'solstice' }
  if (s === 'pillars') return 'pillars'
  const parts = s.split(':')
  switch (parts[0]) {
    case 'animal':
      return parts.length === 3 && isAnimal(parts[1]) && isElement(parts[2])
        ? { kind: 'animal', animal: parts[1], element: parts[2] }
        : null
    case 'el':
      return parts.length === 2 && isElement(parts[1])
        ? { kind: 'element', element: parts[1] }
        : null
    case 'tarot': {
      const t = parseTarotKey(s)
      return t ? { kind: 'tarot', id: t.id, reversed: t.reversed } : null
    }
    case 'planet':
      if (parts.length === 2 && isPlanet(parts[1])) return { kind: 'planet', planet: parts[1] }
      if (parts.length === 3 && isPlanet(parts[1]) && isElement(parts[2])) {
        return { kind: 'planet', planet: parts[1], element: parts[2] }
      }
      return null
    case 'ring': {
      if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[1])) return null
      const n = Number(parts[1])
      return n < 60 ? { kind: 'ring', today: n } : null
    }
    default:
      return null
  }
}

/** Art key -> its `a` string (the inverse of parseArtKey). */
export function artKeyString(a: ArtKey | 'pillars'): string {
  if (a === 'pillars') return 'pillars'
  switch (a.kind) {
    case 'animal':
      return `animal:${a.animal}:${a.element}`
    case 'element':
      return `el:${a.element}`
    case 'tarot':
      return `tarot:${a.id}${a.reversed ? 'r' : ''}`
    case 'planet':
      return a.element ? `planet:${a.planet}:${a.element}` : `planet:${a.planet}`
    case 'ring':
      return `ring:${a.today}`
    case 'moon':
    case 'solstice':
      return a.kind
  }
}

/** The element an art key stands for (second-ink colour, beat mark, coloured field). */
export function artElement(a: ArtKey): Element {
  switch (a.kind) {
    case 'animal':
    case 'element':
      return a.element
    case 'planet':
      return a.element ?? 'earth'
    case 'tarot': {
      const suit = tarotInfo(a.id).suit
      return suit ? TAROT_SUIT_ELEMENT[suit] : 'water'
    }
    case 'moon':
      return 'water'
    case 'solstice':
      return 'earth'
    case 'ring':
      return 'wood'
  }
}

/** `tone` -> page tone. 'metal' renders on cream (see header). null for anything else. */
export function parseTone(raw: string | null | undefined): Tone | null {
  const s = (raw ?? '').trim().toLowerCase()
  if (s === 'metal') return 'day'
  return (TONES as readonly string[]).includes(s) ? (s as Tone) : null
}

/** The paper an art key prints on when nothing else decides: night for the sky and the cards. */
export function defaultTone(a: ArtKey | 'pillars'): Tone {
  if (a === 'pillars') return 'day'
  return a.kind === 'tarot' || a.kind === 'moon' || a.kind === 'planet' || a.kind === 'solstice'
    ? 'night'
    : 'day'
}

// Stems and branches (fixed tables; tests/lib/social/cardDesign/inkParams.test.ts checks them against
// the saju engine's STEMS / BRANCHES so they cannot drift).
export const STEM_TABLE: ReadonlyArray<{ ch: string; el: Element; yang: boolean }> = [
  { ch: '甲', el: 'wood', yang: true },
  { ch: '乙', el: 'wood', yang: false },
  { ch: '丙', el: 'fire', yang: true },
  { ch: '丁', el: 'fire', yang: false },
  { ch: '戊', el: 'earth', yang: true },
  { ch: '己', el: 'earth', yang: false },
  { ch: '庚', el: 'metal', yang: true },
  { ch: '辛', el: 'metal', yang: false },
  { ch: '壬', el: 'water', yang: true },
  { ch: '癸', el: 'water', yang: false },
]
export const BRANCH_TABLE: ReadonlyArray<{ ch: string; el: Element; animal: Animal }> = [
  { ch: '子', el: 'water', animal: 'rat' },
  { ch: '丑', el: 'earth', animal: 'ox' },
  { ch: '寅', el: 'wood', animal: 'tiger' },
  { ch: '卯', el: 'wood', animal: 'rabbit' },
  { ch: '辰', el: 'earth', animal: 'dragon' },
  { ch: '巳', el: 'fire', animal: 'snake' },
  { ch: '午', el: 'fire', animal: 'horse' },
  { ch: '未', el: 'earth', animal: 'goat' },
  { ch: '申', el: 'metal', animal: 'monkey' },
  { ch: '酉', el: 'metal', animal: 'rooster' },
  { ch: '戌', el: 'earth', animal: 'dog' },
  { ch: '亥', el: 'water', animal: 'pig' },
]

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** `p` (stem + branch, e.g. 甲子) -> the almanac pillar block. null unless exactly a valid pair. */
export function parsePillar(raw: string | null | undefined): PillarInfo | null {
  const chars = Array.from((raw ?? '').trim())
  if (chars.length !== 2) return null
  const stem = STEM_TABLE.find((s) => s.ch === chars[0])
  const branch = BRANCH_TABLE.find((b) => b.ch === chars[1])
  if (!stem || !branch) return null
  return {
    stem: stem.ch,
    stemEl: stem.el,
    stemLabel: `${stem.yang ? 'Yang' : 'Yin'} ${cap(stem.el)}`,
    branch: branch.ch,
    branchEl: branch.el,
    branchLabel: `${cap(branch.animal)} · ${cap(branch.el)}`,
  }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const DAYS_MAX = 7 * 12

/** `days` -> exactly seven week-strip columns, or null (the route then drops the week layout). */
export function parseDays(raw: string | null | undefined): WeekDay[] | null {
  const s = (raw ?? '').trim()
  if (!s || s.length > DAYS_MAX) return null
  const items = s.split(',')
  if (items.length !== 7) return null
  const out: WeekDay[] = []
  for (const item of items) {
    const chars = Array.from(item)
    const wd = chars.slice(0, 3).join('')
    const rest = chars.slice(3)
    if (!(WEEKDAYS as readonly string[]).includes(wd) || rest.length < 3 || rest.length > 4)
      return null
    const date = rest.slice(0, rest.length - 2).join('')
    if (!/^\d{1,2}$/.test(date) || Number(date) < 1 || Number(date) > 31) return null
    const stem = STEM_TABLE.find((x) => x.ch === rest[rest.length - 2])
    const branch = BRANCH_TABLE.find((x) => x.ch === rest[rest.length - 1])
    if (!stem || !branch) return null
    out.push({
      wd,
      date: String(Number(date)),
      stem: stem.ch,
      stemEl: stem.el,
      branch: branch.ch,
      branchEl: branch.el,
    })
  }
  return out
}

/** Week strip -> its `days` param. */
export function daysParam(
  days: ReadonlyArray<Pick<WeekDay, 'wd' | 'date' | 'stem' | 'branch'>>
): string {
  return days.map((d) => `${d.wd}${d.date}${d.stem}${d.branch}`).join(',')
}

/** `dl`: a short Latin date label ("Wed · Dec 16"). null for anything else. */
export function parseDateLabel(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim().replace(/\s+/g, ' ')
  return s.length > 0 && s.length <= 28 && /^[A-Za-z0-9 ·,.\-–]+$/.test(s) ? s : null
}

export type FeedLayout = 'almanac' | 'cover' | 'week'

export function parseFeedLayout(raw: string | null | undefined): FeedLayout {
  const s = (raw ?? '').trim().toLowerCase()
  return s === 'cover' || s === 'week' ? s : 'almanac'
}

const LIST_ITEM_MAX = 24
const LIST_LABEL_MAX = 16

/** `li` -> at most two story lists of at most four short items each. Invalid groups are dropped. */
export function parseLists(
  raw: string | null | undefined
): Array<{ label: string; items: string[] }> {
  const s = (raw ?? '').slice(0, 240)
  const out: Array<{ label: string; items: string[] }> = []
  for (const group of s.split(';')) {
    const at = group.indexOf(':')
    if (at <= 0) continue
    const label = fontSafe(group.slice(0, at), 'sans600')
    const items = group
      .slice(at + 1)
      .split('|')
      .map((x) => fontSafe(x, 'serif500'))
      .filter((x) => x.length > 0 && x.length <= LIST_ITEM_MAX)
      .slice(0, 4)
    if (!label || label.length > LIST_LABEL_MAX || items.length === 0) continue
    out.push({ label, items })
    if (out.length === 2) break
  }
  return out
}
