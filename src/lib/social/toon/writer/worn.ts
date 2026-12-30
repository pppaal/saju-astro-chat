// src/lib/social/toon/writer/worn.ts
//
// What a reader sees too often long before two comics have the same words: every third one plays on a phone,
// every second one at night, everybody has hearts in the eyes, and the same screaming face is on two covers.
// Counted by code over the last comics of all series; the writer is told what to leave alone.

import type { ToonActor, ToonPanel, ToonScript } from '../types'
import type { ToonPost } from './index'
import { spokenLines } from './readAloud'

/** Everybody who is drawn in a panel. In a chat only small faces are seen. */
export function actorsIn(p: ToonPanel): ToonActor[] {
  switch (p.scene) {
    case 'stage':
      return p.actors
    case 'close':
      return [p.actor]
    case 'split':
      return p.halves.map((h) => h.actor)
    case 'card':
    case 'title':
      return p.actor ? [p.actor] : []
    case 'chat':
      return []
  }
}

export const panelsOf = (s: ToonScript): readonly ToonPanel[] =>
  s.format === 'strip' ? s.panels : s.format === 'spot' ? [s.panel] : []

/** Who is seen with which face, in a fixed order: "death:panic+hermit:panic". */
export const faceKey = (actors: readonly ToonActor[]): string =>
  actors
    .map((a) => `${a.who}:${a.face}`)
    .sort()
    .join('+')

/** The first picture as far as the script tells it; null for grids, cards and chats. */
export function coverKey(s: ToonScript): string | null {
  const actors =
    s.format === 'strip' && s.cover ? s.cover.actors : panelsOf(s).slice(0, 1).flatMap(actorsIn)
  return actors.length > 0 ? faceKey(actors) : null
}

interface Habit {
  /** in the words of the instruction */
  name: string
  /** how many of the last comics may have it before it is worn */
  most: number
  has: (s: ToonScript, words: string) => boolean
}

const props = (s: ToonScript): string[] =>
  panelsOf(s).flatMap((p) => actorsIn(p).flatMap((a) => (a.prop ? [a.prop] : [])))
const faces = (s: ToonScript): string[] =>
  s.format === 'pick'
    ? s.cards.map((c) => c.actor.face)
    : s.format === 'twelve'
      ? Object.values(s.lines).map((l) => l.face)
      : panelsOf(s).flatMap((p) => actorsIn(p).map((a) => a.face))

const HABITS: readonly Habit[] = [
  {
    name: 'phones, texts, emails and chats',
    most: 2,
    has: (s, w) =>
      panelsOf(s).some((p) => p.scene === 'chat') ||
      props(s).some((x) => x === 'phone' || x === 'laptop' || x === 'essay') ||
      /\b(?:texts?|texted|texting|emails?|group chat|message[sd]?|typo|typing)\b/i.test(w),
  },
  {
    name: 'parties and birthdays',
    most: 1,
    has: (s, w) =>
      panelsOf(s).some((p) => p.place === 'party') ||
      props(s).includes('cake') ||
      /\b(?:party|parties|birthday)\b/i.test(w),
  },
  {
    name: 'the middle of the night ("2 AM", "3:12 AM")',
    most: 1,
    has: (_s, w) => /\b(?:1[0-2]|[1-5])(?::\d\d)? ?am\b|midnight/i.test(w),
  },
  {
    name: 'staying home, canceled plans, being tired of people',
    most: 1,
    has: (_s, w) => /cancell?ed|stay(?:ing)? (?:home|in)|no plans|leave the house|nap\b/i.test(w),
  },
  {
    name: 'exes and "does he miss me"',
    most: 1,
    has: (_s, w) => /\b(?:ex|exes|miss(?:es)? me|husband|boyfriend|text(?:ed)? him)\b/i.test(w),
  },
  {
    name: 'Mondays',
    most: 1,
    has: (_s, w) => /\bmondays?\b/i.test(w),
  },
  {
    name: 'time jumps ("40 minutes later")',
    most: 2,
    has: (_s, w) => /\blater\b/i.test(w),
  },
  {
    name: 'the face "love" (hearts in the eyes)',
    most: 2,
    has: (s) => faces(s).includes('love'),
  },
]

/** How many comics count as "lately": three days of three series. */
export const LATELY = 9

/** What the last comics (newest first) had too much of, in words for the writer. */
export function wornOut(recent: readonly ToonPost[]): string[] {
  const last = recent.slice(0, LATELY).map(({ script }) => ({
    script,
    words: [script.hook, ...spokenLines(script)].join(' '),
  }))
  return HABITS.filter((h) => last.filter((x) => h.has(x.script, x.words)).length > h.most).map(
    (h) => h.name
  )
}

/** The first pictures of the last comics ("max:panic"), so that no face is on two covers in a row. */
export const lastCovers = (recent: readonly ToonPost[]): string[] => [
  ...new Set(
    recent
      .slice(0, 2 * LATELY)
      .map((p) => coverKey(p.script))
      .filter((k) => k !== null)
  ),
]
