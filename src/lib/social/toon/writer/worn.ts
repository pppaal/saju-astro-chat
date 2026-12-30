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
  /** the words that give it away, in a comic */
  re?: RegExp
  /** the same in an idea on the shelf, which says it more loosely */
  idea?: RegExp
  /** what is drawn */
  drawn?: (s: ToonScript) => boolean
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
    re: /\b(?:texts?|texted|texting|emails?|group chat|message[sd]?|typo|typing)\b/i,
    idea: /\b(?:phones?|chat|browser|tabs?|type|typing|dots appear|reply|replies|you write|thumbs-up|photo from|laptop|video call|camera on|call me|seen at|voicemail|online|the cart)\b/i,
    drawn: (s) =>
      panelsOf(s).some((p) => p.scene === 'chat') ||
      props(s).some((x) => x === 'phone' || x === 'laptop' || x === 'essay'),
  },
  {
    name: 'parties and birthdays',
    most: 1,
    re: /\b(?:party|parties|birthdays?)\b/i,
    idea: /\bcake\b/i,
    drawn: (s) => panelsOf(s).some((p) => p.place === 'party') || props(s).includes('cake'),
  },
  {
    name: 'the middle of the night ("2 AM", "3:12 AM")',
    most: 1,
    re: /\b(?:1[0-2]|[1-5])(?::\d\d)? ?am\b|midnight/i,
  },
  {
    name: 'staying home, canceled plans, being tired of people',
    most: 1,
    re: /cancell?ed|stay(?:ing)? (?:home|in)|no plans|leave the house|nap\b/i,
  },
  {
    name: 'exes and "does he miss me"',
    most: 1,
    re: /\b(?:ex|exes|miss(?:es)? me|husband|boyfriend|text(?:ed)? him)\b/i,
    idea: /\bbreak-up\b/i,
  },
  {
    name: 'Mondays',
    most: 1,
    re: /\bmondays?\b/i,
  },
  {
    name: 'time jumps ("40 minutes later")',
    most: 2,
    re: /\blater\b/i,
  },
  {
    name: 'the face "love" (hearts in the eyes)',
    most: 2,
    drawn: (s) => faces(s).includes('love'),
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
  const has = (h: Habit, x: (typeof last)[number]): boolean =>
    h.re?.test(x.words) === true || h.drawn?.(x.script) === true
  return HABITS.filter((h) => last.filter((x) => has(h, x)).length > h.most).map((h) => h.name)
}

/** Does an idea from the shelf ask for one of these habits? Such an idea waits. */
export const wornIn = (idea: string, worn: readonly string[]): boolean =>
  HABITS.some(
    (h) => worn.includes(h.name) && (h.re?.test(idea) === true || h.idea?.test(idea) === true)
  )

/** The first pictures of the last comics ("max:panic"), so that no face is on two covers in a row. */
export const lastCovers = (recent: readonly ToonPost[]): string[] => [
  ...new Set(
    recent
      .slice(0, 2 * LATELY)
      .map((p) => coverKey(p.script))
      .filter((k) => k !== null)
  ),
]
