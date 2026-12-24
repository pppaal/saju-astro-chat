/**
 * Who does it first and who hangs back, read from the finished English sentences alone: every
 * sentence is laid over the table rows that show such a scene. So this knows nothing about how a
 * report is put together, and can say when two of its parts disagree.
 */
import { ARGUE_SCENES } from '@/lib/compatibility/coupleReport/text/argue'
import {
  EASY_BY_DAYS,
  EASY_SCENES,
  WORK_BY_START,
} from '@/lib/compatibility/coupleReport/text/easy'
import { DECIDES, LOOKS_OUT, MOVES_FIRST } from '@/lib/compatibility/coupleReport/text/decides'
import type { Row } from '@/lib/compatibility/coupleReport/text/fill'
import { START, START_BESIDE } from '@/lib/compatibility/coupleReport/text/habits'
import { HURT } from '@/lib/compatibility/coupleReport/text/hurt'
import { leadRowsOf } from '@/lib/compatibility/coupleReport/text/lead'
import { GETS, KEEPS } from '@/lib/compatibility/coupleReport/text/pull'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { bodyOf, type ReportText } from './texts'

/**
 * What a scene is about. "deciding": who picks. "beside": who is out the door first, written to stand
 * next to any row about who picks. "helping": one gets going what the other one put off. "arguing":
 * what sets one of them off. "hurting": how somebody is when it hurts. "short": what is easy and what
 * takes work. "liking": what somebody likes.
 */
type About = 'deciding' | 'beside' | 'helping' | 'arguing' | 'hurting' | 'short' | 'liking'

/** A table row, and which of its holes is the one who acts or the one who waits. */
interface Shows {
  acts?: string
  waits?: string
  /** Both act or both wait. */
  even?: true
  /** Asks what the other one wants, or sees it. */
  asks?: string[]
  /** Doesn't ask, or doesn't see it. */
  careless?: string
  /** Wants to be asked. */
  hopes?: string
  /** Likes it when nobody asks. */
  quiet?: string
  /** Nobody has to say it, or somebody has to guess. */
  unsaid?: 'understood' | 'guessing'
}
interface Scene extends Shows {
  about: About
  sentence: RegExp
  holes: string[]
}

function sceneOf(about: About, [en]: Row, shows: Shows): Scene {
  const holes: string[] = []
  const pattern = en
    .replace(/[.*+?^$()[\]\\]/g, '\\$&')
    .replace(/\{(\w+)(?:\|[^}]*)?\}/g, (_, hole: string) => {
      holes.push(hole)
      return '(.+?)'
    })
  return { about, sentence: new RegExp(`^${pattern}$`, 'i'), holes, ...shows }
}
const rowsOf = (versions: object): Row[] =>
  Object.values(versions).filter((row): row is Row => Array.isArray(row))

const START_SHOWS: Readonly<Record<keyof typeof START, Shows>> = {
  goBoth: { even: true },
  waitBoth: { even: true },
  goWait: { acts: 'G', waits: 'W' },
  goSometimes: { acts: 'G' },
  waitSometimes: { acts: 'S', waits: 'W' },
}

const SCENES: Scene[] = [
  ...Object.entries(DECIDES).flatMap(([key, rows]) => {
    const mover = MOVES_FIRST[key]
    const looks = LOOKS_OUT[key]
    const shows: Shows = {
      ...(mover === 'both' && { even: true }),
      ...(['A', 'onlyA', 'B'].includes(mover) && { acts: mover === 'B' ? 'B' : 'A' }),
      ...(looks && { asks: looks === 'both' ? ['A', 'B'] : [looks] }),
    }
    const { so: _reason, ...scenes } = rows
    return Object.keys(shows).length
      ? rowsOf(scenes).map((row) => sceneOf('deciding', row, shows))
      : []
  }),
  ...(Object.keys(START) as (keyof typeof START)[]).flatMap((kind) => [
    ...START[kind].map((row) => sceneOf('deciding', row, START_SHOWS[kind])),
    ...START_BESIDE[kind].map((row) => sceneOf('beside', row, START_SHOWS[kind])),
  ]),
  // It stands inside "It starts when ... .".
  ...Object.values(ARGUE_SCENES).flatMap((scenes) =>
    scenes.flatMap(({ when, ahead, careless }) =>
      ahead || careless
        ? [sceneOf('arguing', when, { acts: ahead, careless, ...(careless && { hopes: 'N' }) })]
        : []
    )
  ),
  ...Object.values(HURT).flatMap(({ even, mixed }) =>
    [...even, ...mixed].flatMap(({ text, careless }) =>
      careless ? [sceneOf('hurting', text, { careless: 'O' })] : []
    )
  ),
  ...[
    ...Object.values(EASY_SCENES).flatMap((byPairing) => Object.values(byPairing)),
    ...Object.values(EASY_BY_DAYS).map(({ scenes }) => scenes),
    WORK_BY_START.oneGoes.scenes,
  ].flatMap((scenes) =>
    scenes.flatMap(({ ahead, looks, careless, hopes, unsaid, any, married }) =>
      [any, ...(married ? [married] : [])].map((row) =>
        sceneOf('short', row, { acts: ahead, asks: looks && [...looks], careless, hopes, unsaid })
      )
    )
  ),
  ...WORK_BY_START.nobodyMoves.scenes.map(({ any }) => sceneOf('deciding', any, { even: true })),
  ...[...WORK_BY_START.bothGo.scenes, ...WORK_BY_START.nobodyAsks.scenes].map(({ any }) =>
    sceneOf('beside', any, { even: true })
  ),
  ...[
    ...Object.values(GETS).flat(),
    ...Object.values(KEEPS).flatMap(({ scenes }) => [...scenes]),
  ].flatMap(({ line, quiet }) => (quiet ? [sceneOf('liking', line, { quiet: 'N' })] : [])),
  ...leadRowsOf('Sun-Mars.same').lines.map((row) => sceneOf('helping', row, { acts: 'B' })),
]

export interface Shown extends Shows {
  about: About
  text: string
}

/**
 * "It starts when ... .": what is inside, without the period. "Where it can hurt" has a scene and then
 * a line about the phone, so there every beginning of the text counts.
 */
function scenesIn({ part, text: { en } }: ReportText): string[] {
  const start = /^It starts when (.+)$/.exec(en)
  if (start) return [start[1].replace(/([^”?])\.$/, '$1')]
  if (part !== 'hurt') return [en]
  const sentences = en.split(/(?<=[.?!]”?) /)
  return sentences.map((_, i) => sentences.slice(0, i + 1).join(' '))
}

/** What the report shows, one entry for each scene in which somebody is ahead or behind. */
export function whoActs(report: CoupleReport): Shown[] {
  const shown = bodyOf(report)
    .flatMap(scenesIn)
    .flatMap((text) =>
      SCENES.flatMap(({ about, sentence, holes, ...shows }) => {
        const { acts, waits, even, asks = [], careless, hopes, quiet, unsaid } = shows
        const names = sentence.exec(text)
        if (!names) return []
        const nameIn = (hole?: string) =>
          hole && holes.includes(hole) ? names[holes.indexOf(hole) + 1].toLowerCase() : undefined
        const both = asks.length === 2 ? report.people.map(({ label }) => label.en) : []
        const asking = [...asks.map(nameIn), ...both.map((name) => name.toLowerCase())]
        return [
          {
            about,
            text,
            acts: nameIn(acts),
            waits: nameIn(waits),
            even,
            asks: asking.filter((name) => name !== undefined),
            careless: nameIn(careless),
            hopes: nameIn(hopes),
            quiet: nameIn(quiet),
            unsaid,
          },
        ]
      })
    )
  return shown
}

/** "Alma has already left" and, two lines later, "Alma waits": one of them would be wrong. */
const disagree = (one: Shown, other: Shown) =>
  Boolean(
    (one.acts && other.acts && one.acts !== other.acts) ||
    (one.acts && (one.acts === other.waits || other.even)) ||
    (other.acts && (other.acts === one.waits || one.even)) ||
    (one.careless && other.asks?.includes(one.careless)) ||
    (other.careless && one.asks?.includes(other.careless)) ||
    (one.hopes && one.hopes === other.quiet) ||
    (other.hopes && other.hopes === one.quiet) ||
    (one.unsaid && other.unsaid && one.unsaid !== other.unsaid)
  )

export function disagreements(report: CoupleReport): string[] {
  const shown = whoActs(report)
  return shown.flatMap((one, i) =>
    shown.slice(i + 1).flatMap((other) => {
      const both = [one.about, other.about]
      if (both.includes('deciding') && both.includes('beside')) return []
      return disagree(one, other) ? [`${one.text} / ${other.text}`] : []
    })
  )
}
