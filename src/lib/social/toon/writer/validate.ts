// src/lib/social/toon/writer/validate.ts
//
// From the raw answer of the model to a ToonScript, or to a list of reasons why not. Strict about names,
// lengths and counts; harmless slips are repaired (capital letters, blanks, curly quotes, a missing hand for
// a prop). Nothing is guessed: an unknown name or a long line is a reason, not a repair.

import { PERSONAL_PREDICTION_RE } from '../../publicTextRules'
import {
  TOON_ANIMALS,
  TOON_ARMS,
  TOON_FACES,
  TOON_GROUNDS,
  TOON_LIMITS,
  TOON_PLACES,
  TOON_PROPS,
  TOON_TWELVE_KINDS,
  TOON_WHO,
} from '../types'
import type {
  ToonActor,
  ToonAnimal,
  ToonArms,
  ToonCover,
  ToonFace,
  ToonFormat,
  ToonGround,
  ToonLine,
  ToonPanel,
  ToonPick,
  ToonPlace,
  ToonProp,
  ToonScript,
  ToonSeries,
  ToonSplitHalf,
  ToonTwelve,
  ToonVoice,
  ToonWho,
} from '../types'
import { SERIES_CAST, castOf } from './bible'
import { NOT_ON_SOLEMN_DAYS, quietDay } from './brief'
import { FACT_MAX, THREADS_MAX } from './prompt'
import { spokenLines } from './readAloud'
import { textHits, zodiacMistakes } from './textRules'
import { BACKWARDS_PROP, WRITABLE } from './writable'
import { actorsIn, coverKey, faceKey, panelsOf } from './worn'

const L = TOON_LIMITS
const VOICES: readonly ToonVoice[] = ['say', 'shout', 'think', 'whisper']
const LOOKS = ['us', 'left', 'right', 'up', 'down'] as const

/** All words in one panel; the stage cannot place more in readable letters. */
export const PANEL_WORDS_MAX = 24

/** Other words for a name on our lists. */
const ALIASES: Readonly<Record<string, string>> = {
  hanged_man: 'hanged',
  the_hanged_man: 'hanged',
  high_priestess: 'priestess',
  queen_of_swords: 'queen',
  the_queen_of_swords: 'queen',
  neutral: 'calm',
  scared: 'panic',
  surprised: 'shock',
  sad: 'cry',
  crying: 'cry',
  tired: 'sleepy',
  bored: 'deadpan',
  smirk: 'smug',
  smile: 'happy',
  in_love: 'love',
  'dead inside': 'dead_inside',
  arms_crossed: 'crossed',
  pointing: 'point',
  shrugging: 'shrug',
  waving: 'wave',
  coffee: 'mug',
  cup: 'mug',
  lamp: 'lantern',
  clipboard: 'list',
  paper: 'note',
  letter: 'note',
  ticket: 'note',
  sign: 'note',
  keys: 'key',
  birthday_cake: 'cake',
  front_door: 'door',
  sofa: 'couch',
  none: 'plain',
}

class Broken extends Error {}
const fail = (why: string): never => {
  throw new Broken(why)
}

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const record = (v: unknown, what: string): Raw => (isRaw(v) ? v : fail(`missing:${what}`))

/** Straight quotes, single blanks, no emoji, no long dashes. */
export function tidy(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1-$2')
    .replace(/\s*[\u2013\u2014]\s*$/g, '...')
    .replace(/^\s*[\u2013\u2014]\s*/g, '')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, (c) =>
      /[\u00a9\u00ae]/.test(c) ? c : ''
    )
    .replace(/[\s\u00a0\u200b]+/g, ' ')
    .trim()
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== 'string') return fail(`missing:${what}`)
  const t = tidy(v)
  if (t === '') return fail(`empty:${what}`)
  if ([...t].length > max) return fail(`too_long:${what}`)
  return t
}
const optionalText = (v: unknown, max: number, what: string): string | undefined =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
    ? undefined
    : text(v, max, what)

function name<T extends string>(v: unknown, allowed: readonly T[], what: string): T {
  if (typeof v !== 'string') return fail(`missing:${what}`)
  const key = v
    .trim()
    .toLowerCase()
    .replace(/^the /, '')
    .replace(/[\s-]+/g, '_')
  const hit = allowed.find((a) => a === key || a === ALIASES[key])
  return hit ?? fail(`unknown_${what}:${key.slice(0, 24)}`)
}
const optionalName = <T extends string>(
  v: unknown,
  allowed: readonly T[],
  what: string
): T | undefined => (v === undefined || v === null || v === '' ? undefined : name(v, allowed, what))

function items(v: unknown, min: number, max: number, what: string): unknown[] {
  if (!Array.isArray(v)) return fail(`missing:${what}`)
  if (v.length < min) return fail(`too_few:${what}`)
  if (v.length > max) return fail(`too_many:${what}`)
  return v
}

/** Things that need a certain hand. */
const HAND_FOR: Partial<Record<ToonProp, ToonArms>> = { phone: 'phone', mug: 'drink' }

function actor(v: unknown): ToonActor {
  const r = record(v, 'actor')
  const out: ToonActor = {
    who: name<ToonWho>(r.who, TOON_WHO, 'who'),
    face: name<ToonFace>(r.face, TOON_FACES, 'face'),
  }
  let arms = optionalName<ToonArms>(r.arms, TOON_ARMS, 'arms')
  let prop = optionalName<ToonProp>(r.prop, TOON_PROPS, 'prop')
  const holds = arms === 'hold' || arms === 'phone' || arms === 'drink'
  if (prop && !holds) arms = HAND_FOR[prop] ?? 'hold'
  if (!prop && arms === 'phone') prop = 'phone'
  if (!prop && arms === 'drink') prop = 'mug'
  if (!prop && arms === 'hold') arms = undefined
  if (arms) out.arms = arms
  if (prop) out.prop = prop
  const written = optionalText(r.propText, L.propText, 'prop_text')
  if (written) out.propText = prop && WRITABLE.includes(prop) ? written : fail('words_on_nothing')
  const look = optionalName(r.look, LOOKS, 'look')
  if (look) out.look = look
  return out
}

function lines(v: unknown, max: number, present: readonly ToonWho[]): ToonLine[] {
  return items(v ?? [], 0, max, 'lines').map((x) => {
    const r = record(x, 'line')
    const who = name<ToonWho | 'off' | 'box'>(r.who, [...TOON_WHO, 'off', 'box'], 'who')
    const voice = optionalName<ToonVoice>(r.voice, VOICES, 'voice')
    const out: ToonLine = {
      // somebody who is not in the picture can only be a voice from outside
      who: who === 'off' || who === 'box' || present.includes(who) ? who : 'off',
      text: text(r.text, L.line, 'line'),
    }
    if (voice && voice !== 'say') out.voice = voice
    return out
  })
}

function panel(v: unknown): ToonPanel {
  const r = record(v, 'panel')
  const ground = name<ToonGround>(r.ground, TOON_GROUNDS, 'ground')
  const place = optionalName<ToonPlace>(r.place, TOON_PLACES, 'place')
  const base = place ? { ground, place } : { ground }
  const scene = name(
    r.scene,
    ['stage', 'close', 'chat', 'split', 'card', 'title'] as const,
    'scene'
  )
  switch (scene) {
    case 'stage': {
      const actors = items(r.actors, L.stageActors.min, L.stageActors.max, 'actors').map(actor)
      if (new Set(actors.map((a) => a.who)).size !== actors.length) fail('twice_in_one_panel')
      const sfx = optionalText(r.sfx, L.sfx, 'sfx')
      const photo = optionalText(r.photo, L.photo, 'photo')
      return {
        scene,
        ...base,
        actors,
        lines: lines(
          r.lines,
          photo ? 0 : L.panelLines,
          actors.map((a) => a.who)
        ),
        ...(sfx && !photo ? { sfx } : {}),
        ...(photo ? { photo } : {}),
      }
    }
    case 'close': {
      const a = actor(r.actor)
      return { scene, ...base, actor: a, lines: lines(r.lines, L.panelLines, [a.who]) }
    }
    case 'chat':
      return {
        scene,
        ...base,
        title: text(r.title, L.chatTitle, 'chat_title'),
        me: name<ToonWho>(r.me, TOON_WHO, 'who'),
        messages: items(r.messages, L.chatMessages.min, L.chatMessages.max, 'messages').map((x) => {
          const m = record(x, 'message')
          return {
            who: name<ToonWho>(m.who, TOON_WHO, 'who'),
            text: text(m.text, L.chatMessage, 'message'),
          }
        }),
      }
    case 'split': {
      const halves = items(r.halves, 2, 2, 'halves').map((x): ToonSplitHalf => {
        const h = record(x, 'half')
        const line = optionalText(h.line, L.splitLine, 'split_line')
        return {
          label: text(h.label, L.splitLabel, 'split_label'),
          ground: name<ToonGround>(h.ground ?? ground, TOON_GROUNDS, 'ground'),
          actor: actor(h.actor),
          ...(line ? { line } : {}),
        }
      })
      return { scene, ...base, halves: [halves[0], halves[1]] }
    }
    case 'card': {
      const a = r.actor === undefined || r.actor === null ? undefined : actor(r.actor)
      return {
        scene,
        ...base,
        card: cardNumber(r.card),
        ...(r.reversed === true ? { reversed: true } : {}),
        ...(a ? { actor: a } : {}),
        lines: lines(r.lines, L.panelLines, a ? [a.who] : []),
      }
    }
    case 'title': {
      const sub = optionalText(r.sub, L.sub, 'sub')
      const a = r.actor === undefined || r.actor === null ? undefined : actor(r.actor)
      return {
        scene,
        ...base,
        big: text(r.big, L.big, 'big'),
        ...(sub ? { sub } : {}),
        ...(a ? { actor: a } : {}),
      }
    }
  }
}

function cardNumber(v: unknown): number {
  const n = typeof v === 'string' && /^\d{1,2}$/.test(v.trim()) ? Number(v) : v
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 21
    ? n
    : fail('unknown_card')
}

function twelveLines(v: unknown): ToonTwelve['lines'] {
  const r = record(v, 'lines')
  const byName = new Map(Object.entries(r).map(([k, x]) => [k.trim().toLowerCase(), x]))
  const out = {} as ToonTwelve['lines']
  for (const a of TOON_ANIMALS) {
    const x = record(byName.get(a), `lines.${a}`)
    out[a] = {
      text: text(x.text, L.twelveLine, 'twelve_line'),
      face: name<ToonFace>(x.face, TOON_FACES, 'face'),
    }
  }
  if (byName.size > TOON_ANIMALS.length) fail('unknown_who:thirteenth')
  const said = TOON_ANIMALS.map((a) => out[a].text.toLowerCase())
  if (new Set(said).size !== said.length) fail('same_line_twice')
  return out
}

function cover(v: unknown): ToonCover | undefined {
  if (v === undefined || v === null) return undefined
  const r = record(v, 'cover')
  const actors = items(r.actors, 1, 2, 'actors').map(actor)
  if (new Set(actors.map((a) => a.who)).size !== actors.length) fail('twice_in_one_panel')
  return { ground: name<ToonGround>(r.ground, TOON_GROUNDS, 'ground'), actors }
}

function script(r: Raw, series: ToonSeries, format: ToonFormat): ToonScript {
  if (r.format !== undefined && name(r.format, [format], 'format') !== format) fail('wrong_format')
  const base = {
    series,
    title: text(r.title, L.title, 'title'),
    hook: text(r.hook, L.hook, 'hook'),
  }
  switch (format) {
    case 'strip': {
      const front = cover(r.cover)
      return {
        ...base,
        format,
        ...(front ? { cover: front } : {}),
        panels: items(r.panels, L.stripPanels.min, L.stripPanels.max, 'panels').map(panel),
      }
    }
    case 'spot':
      return { ...base, format, panel: panel(r.panel) }
    case 'twelve': {
      const star = optionalName<ToonAnimal>(r.star, TOON_ANIMALS, 'who')
      const said = twelveLines(r.lines)
      const kind = optionalName(r.kind, TOON_TWELVE_KINDS, 'kind')
      const line = star ? optionalText(r.starLine, L.line, 'star_line') : undefined
      const face = star ? optionalName<ToonFace>(r.starFace, TOON_FACES, 'face') : undefined
      return {
        ...base,
        format,
        lines: said,
        ...(kind && kind !== 'say' ? { kind } : {}),
        ...(star ? { star } : {}),
        // the same words once more are no second joke: the stage repeats them by itself
        ...(star && line && line.toLowerCase() !== said[star].text.toLowerCase()
          ? { starLine: line, ...(face ? { starFace: face } : {}) }
          : {}),
      }
    }
    case 'pick': {
      const cards = items(r.cards, 3, 3, 'cards').map((x): ToonPick['cards'][number] => {
        const c = record(x, 'card')
        return {
          card: cardNumber(c.card),
          ...(c.reversed === true ? { reversed: true } : {}),
          answer: text(c.answer, L.pickAnswer, 'answer'),
          actor: actor(c.actor),
        }
      })
      if (new Set(cards.map((c) => c.card)).size !== 3) fail('same_card_twice')
      return { ...base, format, question: text(r.question, L.pickQuestion, 'question'), cards }
    }
  }
}

/** Drawings that would come twice, and pictures with nothing to see. */
function copies(s: ToonScript): string[] {
  if (s.format !== 'strip') return []
  const out: string[] = []
  // a swipe for a clock is a wasted swipe
  if (s.panels.some((p) => p.scene === 'title' && !p.actor)) out.push('picture_without_a_picture')
  if (s.cover && coverKey(s) === faceKey(actorsIn(s.panels[0]))) out.push('cover_shown_twice')
  // one face, alone, twice in one comic: the reader thinks the swipe did not work
  const alone = s.panels
    .filter((p) => !(p.scene === 'stage' && p.photo))
    .map(actorsIn)
    .filter((a) => a.length === 1 && !a[0].prop)
    .map(faceKey)
  if (new Set(alone).size !== alone.length) out.push('same_face_twice')
  return out
}

/** Hearts in the eyes only once: the second pair is only happy. A slip of the pen, not a reason to refuse. */
function fewerHearts(s: ToonScript): ToonScript {
  let hearts = 0
  const calm = <T extends ToonActor>(a: T): T =>
    a.face === 'love' && hearts++ > 0 ? { ...a, face: 'happy' } : a
  const inPanel = (p: ToonPanel): ToonPanel => {
    switch (p.scene) {
      case 'stage':
        return { ...p, actors: p.actors.map(calm) }
      case 'close':
        return { ...p, actor: calm(p.actor) }
      case 'split':
        return {
          ...p,
          halves: [
            { ...p.halves[0], actor: calm(p.halves[0].actor) },
            { ...p.halves[1], actor: calm(p.halves[1].actor) },
          ],
        }
      case 'card':
      case 'title':
        return p.actor ? { ...p, actor: calm(p.actor) } : p
      case 'chat':
        return p
    }
  }
  if (s.format === 'strip') {
    // the story keeps its hearts, the cover gives them up
    const panels = s.panels.map(inPanel)
    return {
      ...s,
      ...(s.cover ? { cover: { ...s.cover, actors: s.cover.actors.map(calm) } } : {}),
      panels,
    }
  }
  return s.format === 'spot' ? { ...s, panel: inPanel(s.panel) } : s
}

const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length
const panelWordCount = (p: ToonPanel): number =>
  wordCount(spokenLines({ format: 'spot', series: 'sky', title: '', hook: '', panel: p }).join(' '))

/** Problems of a script in our own form (also used for stored ones, whoever changed them). */
export function scriptProblems(s: ToonScript, opts: { date?: string } = {}): string[] {
  const out = new Set<string>()
  const solemn = opts.date ? quietDay(opts.date) !== null : false
  // the same reader that reads the model reads our own form: names, lengths, counts
  try {
    script(s as unknown as Raw, s.series, s.format)
  } catch (e) {
    out.add(e instanceof Broken ? e.message : 'unreadable')
    return [...out]
  }
  if (s.format === 'twelve' && s.series !== 'animals') out.add('twelve_is_for_animals')
  if (s.format === 'pick' && s.series !== 'tarot') out.add('pick_is_for_tarot')
  const cast = castOf(s)
  if (!cast.some((w) => SERIES_CAST[s.series].includes(w))) out.add('nobody_of_the_series')
  if (solemn && s.format !== 'twelve' && cast.some((w) => NOT_ON_SOLEMN_DAYS.has(w))) {
    out.add('not_on_a_solemn_day')
  }
  const panels = panelsOf(s)
  if (panels.some((p) => panelWordCount(p) > PANEL_WORDS_MAX && p.scene !== 'chat')) {
    out.add('too_many_words')
  }
  for (const p of copies(s)) out.add(p)
  const drawn = [s.hook, ...spokenLines(s)]
  if (s.format !== 'pick' && spokenLines(s).length === 0) out.add('nobody_speaks')
  if (/\.\.\.$|[,;:]$/.test(s.hook)) out.add('hook_unfinished')
  for (const t of [...drawn, s.title]) {
    for (const h of textHits(t, { drawn: true, onHoliday: false })) out.add(h)
    for (const h of zodiacMistakes(t)) out.add(h)
  }
  // the answers speak to the reader directly: they may tease, never foretell
  if (s.format === 'pick' && s.cards.some((c) => PERSONAL_PREDICTION_RE.test(c.answer))) {
    out.add('prediction')
  }
  // a sentence may be spread over two bubbles: read them together once more
  for (const h of textHits(drawn.join(' '), { drawn: true })) {
    if (h.startsWith('unsafe:') || h.startsWith('banned:')) out.add(h)
  }
  return [...out]
}

export interface ToonCandidate {
  script: ToonScript
  fact: string
  threads: string
}

export type ParsedCandidate =
  | { ok: true; candidate: ToonCandidate }
  | { ok: false; problems: string[]; hook?: string }

/** One script of the model's answer. */
export function parseCandidate(
  raw: unknown,
  series: ToonSeries,
  format: ToonFormat,
  opts: { date?: string } = {}
): ParsedCandidate {
  const hook = isRaw(raw) && typeof raw.hook === 'string' ? tidy(raw.hook).slice(0, 60) : undefined
  try {
    const r = record(raw, 'script')
    const read = fewerHearts(script(r, series, format))
    // every new list of twelve opens with all twelve heads; only the writer may set this
    const s: ToonScript = read.format === 'twelve' ? { ...read, allTwelve: true } : read
    const candidate: ToonCandidate = {
      script: s,
      fact: text(r.fact, FACT_MAX, 'fact'),
      threads: text(r.threads, THREADS_MAX, 'threads'),
    }
    const problems = scriptProblems(s, opts)
    const everybody = [
      ...(s.format === 'strip' && s.cover ? s.cover.actors : []),
      ...panelsOf(s).flatMap(actorsIn),
    ]
    if (everybody.some((a) => a.prop === BACKWARDS_PROP)) problems.push('prop_backwards')
    return problems.length > 0 ? { ok: false, problems, hook } : { ok: true, candidate }
  } catch (e) {
    if (e instanceof Broken) return { ok: false, problems: [e.message], hook }
    throw e
  }
}

/** The scripts in an answer: {"scripts":[...]} (or one script alone). null = not our shape at all. */
export function scriptsIn(raw: unknown): unknown[] | null {
  if (!isRaw(raw)) return null
  if (Array.isArray(raw.scripts)) return raw.scripts.slice(0, 4)
  return raw.hook !== undefined ? [raw] : null
}
