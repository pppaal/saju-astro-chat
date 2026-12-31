// Situations with made-up people, one JSON file each, from any folder outside the repository. This file reads them and
// says what the visitor's browser would send for each question.
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import path from 'node:path'

export interface Turn {
  n: number
  say: string
  /** An earlier answer given to every version alike. Such a question is not asked. */
  answer?: string
}
/** The questions that are really asked. */
export const askedTurns = (s: { turns: Turn[] }): Turn[] =>
  s.turns.filter((t) => t.answer === undefined)
interface Common {
  id: string
  lang: 'ko' | 'en'
  mode: 'both' | 'saju' | 'astro'
  /** The clock of the server when the first question arrives. */
  now: string
  turns: Turn[]
}
type Person = Record<string, unknown> & { name?: string }
export type Scenario = Common &
  (
    | {
        route: 'destiny'
        person: string
        destinyPersons: Record<string, { desc?: string; body: Person }>
      }
    | {
        route: 'compat'
        pair: [string, string]
        tz?: string
        compatPersons: Record<string, Person>
      }
  )

export interface Said {
  role: 'user' | 'assistant'
  content: string
}

const SOURCES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}

/** All situations of a folder; those with the same instruction stand together, so the kept part is read again. */
export function readScenarios(folder: string, only?: string): Scenario[] {
  const wanted = only ? new RegExp(only) : /./
  const list = readdirSync(folder)
    .filter((f) => f.endsWith('.json'))
    .map((f) => realpathSync(path.join(folder, f)))
    .map((file) => {
      if (/holdout/i.test(file)) throw new Error('the sealed situations stay closed')
      return JSON.parse(readFileSync(file, 'utf8')) as Scenario
    })
    .filter((s) => wanted.test(s.id))
  for (const s of list) {
    const ok =
      /^[\w-]+$/.test(s.id ?? '') &&
      (s.route === 'destiny'
        ? s.destinyPersons?.[s.person]?.body
        : s.compatPersons?.[s.pair?.[1]]) &&
      SOURCES[s.mode] &&
      !Number.isNaN(Date.parse(s.now)) &&
      s.turns?.length &&
      askedTurns(s).length
    if (!ok) throw new Error(`situation ${s.id}: a part is missing`)
  }
  if (!list.length) throw new Error(`no situations in ${folder}`)
  const kind = (s: Scenario) => `${s.route} ${s.mode} ${s.lang}`
  return list.sort((a, b) => kind(a).localeCompare(kind(b)) || a.id.localeCompare(b.id))
}

/** The account name of the visitor: the person, or the first of the two. */
export const visitorName = (s: Scenario): string =>
  String(
    (s.route === 'destiny' ? s.destinyPersons[s.person].body : s.compatPersons[s.pair[0]]).name ??
      ''
  )

/** What the browser sends for question n. The page is the English one, as in production; the question sets the reply language. */
export function visitorRequest(s: Scenario, turn: Turn, before: Said[]) {
  const sources = SOURCES[s.mode]
  const turnId = `${s.id}-${turn.n}`
  const messages: Said[] = [...before, { role: 'user', content: turn.say }]
  return s.route === 'destiny'
    ? {
        path: 'counselor/realtime',
        body: {
          ...s.destinyPersons[s.person].body,
          lang: 'en',
          messages: messages.map((m) => ({ ...m, sources })),
          sources,
          turnId,
        },
      }
    : {
        path: 'compatibility/counselor',
        body: {
          persons: s.pair.map((p) => s.compatPersons[p]),
          person1Saju: null,
          person2Saju: null,
          person1Astro: null,
          person2Astro: null,
          sources,
          lang: 'en',
          userTimezone: s.tz,
          messages,
          useRag: true,
          turnId,
        },
      }
}

/** What a reader needs to cast the charts again: birth data of everybody and the time of the question where the visitor is. */
export function birthLine(s: Scenario): string {
  const people =
    s.route === 'destiny'
      ? [s.destinyPersons[s.person].body]
      : s.pair.map((p) => s.compatPersons[p])
  const zone = String(
    s.route === 'destiny'
      ? (people[0].userTimezone ?? people[0].timezone)
      : (s.tz ?? people[0].timeZone)
  )
  const asked = new Date(s.now).toLocaleString('sv-SE', {
    timeZone: zone,
    dateStyle: 'short',
    timeStyle: 'short',
  })
  const one = (p: Person) =>
    [
      p.name,
      p.birthDate ?? p.date,
      p.birthTimeUnknown || p.timeUnknown ? '시각 모름' : (p.birthTime ?? p.time),
      /^f/i.test(String(p.gender)) ? '여' : '남',
      p.city,
    ].join(' ')
  return `${people.map(one).join(' + ')} · 물은 때 ${asked} (${zone})`
}
