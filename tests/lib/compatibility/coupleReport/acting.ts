/**
 * Who does it first and who hangs back, read from the finished English sentences alone: every
 * sentence is laid over the table rows that show such a scene. So this knows nothing about how a
 * report is put together, and can say when two of its parts disagree.
 */
import { DECIDES, MOVES_FIRST } from '@/lib/compatibility/coupleReport/text/decides'
import type { Row } from '@/lib/compatibility/coupleReport/text/fill'
import { GIVE_BY_DAY, GIVE_BY_DAY_BESIDE } from '@/lib/compatibility/coupleReport/text/giveDays'
import {
  GIVE_BY_LACK,
  GIVE_BY_MEETING,
  GIVE_HELPER,
  GIVE_HELPFUL,
  GIVE_SEAT,
} from '@/lib/compatibility/coupleReport/text/gives'
import { START, START_BESIDE } from '@/lib/compatibility/coupleReport/text/habits'
import { leadRowsOf } from '@/lib/compatibility/coupleReport/text/lead'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { bodyOf } from './texts'

/**
 * What a scene is about. "deciding": who picks. "beside": who is out the door first, written to stand
 * next to any row about who picks. "helping": one gets going what the other one put off.
 */
type About = 'deciding' | 'beside' | 'helping'

/** A table row, and which of its holes is the one who acts or the one who waits. */
interface Shows {
  acts?: string
  waits?: string
  /** Both act or both wait. */
  even?: true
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
    if (!['A', 'onlyA', 'B', 'both'].includes(mover)) return []
    const shows: Shows = mover === 'both' ? { even: true } : { acts: mover === 'B' ? 'B' : 'A' }
    return rowsOf(rows).map((row) => sceneOf('deciding', row, shows))
  }),
  ...(Object.keys(START) as (keyof typeof START)[]).flatMap((kind) => [
    ...START[kind].map((row) => sceneOf('deciding', row, START_SHOWS[kind])),
    sceneOf('beside', START_BESIDE[kind], START_SHOWS[kind]),
  ]),
  ...[
    ...Object.values(GIVE_BY_MEETING).flat(),
    ...Object.values(GIVE_BY_LACK).flat(),
    ...GIVE_HELPER,
    ...GIVE_SEAT,
    ...GIVE_HELPFUL,
  ].flatMap(({ acts, ...rows }) =>
    acts ? rowsOf(rows).map((row) => sceneOf('helping', row, { acts })) : []
  ),
  // The days with a second scene are the ones whose first scene shows the giver going ahead.
  ...Object.keys(GIVE_BY_DAY_BESIDE).map((day) =>
    sceneOf('helping', GIVE_BY_DAY[day][1], { acts: 'A' })
  ),
  ...leadRowsOf('Sun-Mars.same').lines.map((row) => sceneOf('helping', row, { acts: 'B' })),
]

export interface Shown extends Shows {
  about: About
  text: string
}

/** What the report shows, one entry for each scene in which somebody is ahead or behind. */
export function whoActs(report: CoupleReport): Shown[] {
  return bodyOf(report).flatMap(({ text }) =>
    SCENES.flatMap(({ about, sentence, holes, acts, waits, even }) => {
      const names = sentence.exec(text.en)
      if (!names) return []
      const nameIn = (hole?: string) =>
        hole && holes.includes(hole) ? names[holes.indexOf(hole) + 1] : undefined
      return [{ about, text: text.en, acts: nameIn(acts), waits: nameIn(waits), even }]
    })
  )
}

/** "Alma has already left" and, two lines later, "Alma waits": one of them would be wrong. */
const disagree = (one: Shown, other: Shown) =>
  Boolean(
    (one.acts && other.acts && one.acts !== other.acts) ||
    (one.acts && (one.acts === other.waits || other.even)) ||
    (other.acts && (other.acts === one.waits || one.even))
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
