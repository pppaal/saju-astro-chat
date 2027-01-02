// src/lib/social/toon/writer/index.ts
//
// The head writer. For one day and one series: facts and ideas from the shelf, several scripts from the
// model, hard checks in code, a bored test reader who may say "none of them", one second try, then either
// one finished post or nothing. An empty slot is better than a weak comic.
//
// Money: only through callSocialClaudeJson (reservation, ledger, caps, modes).

import { logger } from '@/lib/logger'
import type { PostGoal } from '@/lib/sales/types'
import { holidayNameEn } from '../../holidays'
import { callSocialClaudeJson } from '../../llm'
import { getSocialBudget } from '../../spend'
import type { ToonFormat, ToonScript, ToonSeries } from '../types'
import { SHOWN_AGAIN_DAYS, addDays, toonBrief, toonFormatOf } from './brief'
import {
  ALT_MAX,
  OWN_PAGES,
  altTextOf,
  captionFrame,
  factOf,
  igCaptionOf,
  oursOf,
  toonTags,
} from './captions'
import {
  TOON_JUDGE_SYSTEM,
  parseToonReading,
  seenOrder,
  toonJudgePrompt,
  totalOf,
  winnerOf,
} from './judge'
import type { ToonReading, ToonVerdict } from './judge'
import { FACT_MAX, SCRIPTS_PER_CALL, THREADS_MAX, toonSystemPrompt, toonUserPrompt } from './prompt'
import { spokenLines } from './readAloud'
import { repeatProblems, sameAs } from './repeats'
import { dayMistakes, textHits, zodiacMistakes } from './textRules'
import { parseCandidate, scriptProblems, scriptsIn } from './validate'
import type { ToonCandidate } from './validate'

export { toonBrief, toonFormatOf } from './brief'
export { TOON_BAR } from './judge'

export interface ToonPost {
  script: ToonScript
  igCaption: string
  threadsText: string
  tags: string[]
  altText: string
}

/* ---------------------------------------------------------------- checks */

/** Problems of the two texts under the picture. */
function captionProblems(fact: string, threads: string, onHoliday = false): string[] {
  const out = new Set<string>()
  if ([...fact].length > FACT_MAX) out.add('too_long:fact')
  if ([...threads].length > THREADS_MAX) out.add('too_long:threads')
  if (!fact.trim()) out.add('empty:fact')
  if (!threads.trim()) out.add('empty:threads')
  for (const t of [fact, threads]) {
    for (const h of [...textHits(t, { house: true, onHoliday }), ...zodiacMistakes(t)])
      out.add(`caption_${h}`)
  }
  return [...out]
}

/** Every hard check of a finished post that needs neither the day nor the earlier posts. Empty = fine. */
export function toonProblems(post: ToonPost): string[] {
  const out = new Set(scriptProblems(post.script))
  const fact = factOf(post.igCaption)
  for (const p of captionProblems(fact, post.threadsText)) out.add(p)
  const addresses = oursOf(post.igCaption).match(/\b[a-z0-9-]+\.com[^\s]*/gi) ?? []
  if (addresses.some((a) => !OWN_PAGES.includes(a))) out.add('foreign_address')
  if (post.tags.length < 3 || post.tags.length > 5) out.add('tags')
  if (post.tags.some((t) => !/^[a-z0-9]{3,30}$/.test(t))) out.add('tags')
  if (!post.altText.trim() || [...post.altText].length > ALT_MAX) out.add('alt_text')
  return [...out]
}

/** Problems that need the day: dates, the Moon, Mercury, solemn days. */
function dayProblems(c: ToonCandidate, date: string): string[] {
  const { series } = c.script
  const drawn = [c.script.hook, ...spokenLines(c.script)]
  const holiday = [date, addDays(date, SHOWN_AGAIN_DAYS)].some((d) => holidayNameEn(d) !== null)
  return [
    ...new Set([
      ...scriptProblems(c.script, { date }),
      ...captionProblems(c.fact, c.threads, holiday),
      ...drawn.flatMap((t) => dayMistakes(t, date, series)),
      ...[c.fact, c.threads].flatMap((t) => dayMistakes(t, date, series, { ours: true })),
    ]),
  ]
}

function finish(c: ToonCandidate, date: string, goal: PostGoal | undefined): ToonPost {
  return {
    script: c.script,
    igCaption: igCaptionOf(c.fact, date, c.script.series, goal),
    threadsText: c.threads,
    tags: toonTags(c.script, date),
    altText: altTextOf(c.script),
  }
}

/* ----------------------------------------------------------------- write */

export interface WriteToonInput {
  date: string
  series: ToonSeries
  recent: ToonPost[]
  /** no model call runs after this moment (epoch ms) */
  deadlineMs: number
  /** the page all posts point to on this day; left out = every series to its own page */
  goal?: PostGoal
  /** 'look' when the comic is written a second time because the look at its pictures refused it */
  bookAs?: 'look'
}

export interface WriteToonOptions {
  /** more hard checks on a script, for example the layout check of the stage: a script that does not fit is never read */
  extraProblems?: (script: ToonScript) => readonly string[]
  /** pause before the second and third call, so that they find the instruction in the cache */
  staggerMs?: number
  /** told at the end what the try cost, also when nothing came out of it */
  onCost?: (usd: number) => void
}

export type ToonNothing =
  | 'off' // switched off or no money left
  | 'no_time'
  | 'no_answer' // the model gave nothing usable
  | 'refused' // every script broke a hard rule
  | 'not_read' // nobody could read the scripts: unread text is never shown
  | 'not_funny' // read, and below the bar

export interface ToonWriteReport {
  post: ToonPost | null
  why?: ToonNothing
  format: ToonFormat
  rounds: number
  /** scripts that came back, scripts that passed the hard checks */
  written: number
  valid: number
  /** how often each hard rule refused a script */
  refused: Record<string, number>
  /** scores of the winner, or of the best one when nothing was good enough */
  best?: ToonVerdict
  usd: number
}

/** Time for the test reader, kept free while the scripts are written. */
const READ_MS = 45_000
/** Less than this is not enough for writing. */
const WRITE_MIN_MS = 30_000
/** A second try needs this much. */
const SECOND_TRY_MS = 130_000
const STAGGER_MS = 8_000

const CALLS: Record<ToonFormat, number> = { strip: 3, spot: 3, twelve: 2, pick: 2 }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** The kind of the second try: the special kinds become a strip, a strip a single picture and back. */
export const secondFormat = (first: ToonFormat): ToonFormat =>
  first === 'strip' ? 'spot' : 'strip'

interface Round {
  good: ToonCandidate[]
  written: number
  refused: string[]
  usd: number
  /** true when a call came back at all */
  answered: boolean
}

async function writeRound(
  input: WriteToonInput,
  opts: WriteToonOptions,
  round: { format: ToonFormat; round: number; calls: number; notes: string[]; untilMs: number }
): Promise<Round> {
  const { date, series, recent } = input
  const out: Round = { good: [], written: 0, refused: [], usd: 0, answered: false }
  const system = toonSystemPrompt()
  const answers = await Promise.all(
    Array.from({ length: round.calls }, async (_, call) => {
      // the first call of the first series writes the cache, everybody else reads it
      if (round.round === 0 && (call > 0 || series !== 'tarot')) {
        await sleep(opts.staggerMs ?? STAGGER_MS)
      }
      return callSocialClaudeJson(
        {
          kind: 'draft',
          label: 'social-toon-write',
          systemPrompt: system,
          userPrompt: toonUserPrompt({
            date,
            series,
            format: round.format,
            recent,
            call,
            round: round.round,
            notes: round.notes,
            goal: input.goal,
          }),
          deadlineMs: round.untilMs,
          ...(input.bookAs ? { bookAs: input.bookAs } : {}),
        },
        scriptsIn
      )
    })
  )
  for (const a of answers) {
    out.usd += a.usd
    if (!a.ok) continue
    out.answered = true
    for (const raw of a.data.slice(0, SCRIPTS_PER_CALL + 1)) {
      out.written++
      const parsed = parseCandidate(raw, series, round.format, { date })
      const problems = parsed.ok
        ? [
            ...dayProblems(parsed.candidate, date),
            ...repeatProblems(parsed.candidate, recent),
            ...(opts.extraProblems?.(parsed.candidate.script) ?? []),
          ]
        : parsed.problems
      if (!parsed.ok || problems.length > 0) {
        out.refused.push(...new Set(problems))
        continue
      }
      // two calls may have had the same idea
      if (out.good.some((g) => sameAs(g, parsed.candidate).length > 0)) out.refused.push('twin')
      else out.good.push(parsed.candidate)
    }
  }
  return out
}

/** Lets the test reader read. Without money for a real reading the short safety reading does the same job. */
async function readRound(
  input: WriteToonInput,
  candidates: readonly ToonCandidate[],
  seed: string
): Promise<{ reading: ToonReading | null; usd: number }> {
  const order = seenOrder(seed, candidates.length)
  const req = {
    label: 'social-toon-read',
    systemPrompt: TOON_JUDGE_SYSTEM,
    userPrompt: toonJudgePrompt({
      series: input.series,
      brief: toonBrief(input.date, input.series),
      candidates,
      order,
      ours: captionFrame(input.date, input.series, input.goal),
    }),
    deadlineMs: input.deadlineMs,
    ...(input.bookAs ? { bookAs: input.bookAs } : {}),
  }
  const parse = (raw: unknown) => parseToonReading(raw, order)
  const first = await callSocialClaudeJson({ ...req, kind: 'judge' }, parse)
  if (first.ok) return { reading: first.data, usd: first.usd }
  const second = await callSocialClaudeJson({ ...req, kind: 'safety' }, parse)
  return { reading: second.ok ? second.data : null, usd: first.usd + second.usd }
}

/** writeToonPost with everything the log and a test want to know. */
export async function writeToonPostReport(
  input: WriteToonInput,
  opts: WriteToonOptions = {}
): Promise<ToonWriteReport> {
  const { date, series, deadlineMs } = input
  const report: ToonWriteReport = {
    post: null,
    format: toonFormatOf(date, series),
    rounds: 0,
    written: 0,
    valid: 0,
    refused: {},
    usd: 0,
  }
  const done = (why?: ToonNothing): ToonWriteReport => {
    if (why) report.why = why
    // codes, counts and scores only: no text of a comic, no instruction
    logger.info('[social/toon] written', {
      date,
      series,
      format: report.format,
      rounds: report.rounds,
      written: report.written,
      valid: report.valid,
      refused: report.refused,
      usd: Number(report.usd.toFixed(4)),
      ...(report.best
        ? {
            funny: report.best.funny,
            stop: report.best.stop,
            clear: report.best.clear,
            character: report.best.character,
          }
        : {}),
      result: why ?? 'ok',
    })
    return report
  }

  const { mode } = await getSocialBudget()
  if (mode === 'off') return done('off')

  let notes: string[] = []
  let why: ToonNothing = 'no_answer'
  // of two empty rounds the one that came further is reported
  const gave = (w: ToonNothing) => {
    const order: readonly ToonNothing[] = ['no_answer', 'refused', 'not_read', 'not_funny']
    if (order.indexOf(w) > order.indexOf(why)) why = w
  }
  for (let round = 0; round < 2; round++) {
    const left = deadlineMs - Date.now()
    const needed = round === 0 ? READ_MS + WRITE_MIN_MS : SECOND_TRY_MS
    if (left < needed) return done(round === 0 ? 'no_time' : why)
    if (round === 1) report.format = secondFormat(report.format)
    report.rounds++
    const written = await writeRound(input, opts, {
      format: report.format,
      round,
      calls: mode === 'full' ? CALLS[report.format] : 1,
      notes,
      untilMs: deadlineMs - READ_MS,
    })
    report.usd += written.usd
    report.written += written.written
    report.valid += written.good.length
    for (const p of written.refused) report.refused[p] = (report.refused[p] ?? 0) + 1
    if (written.good.length === 0) {
      gave(written.answered ? 'refused' : 'no_answer')
      notes = written.answered
        ? [
            `our program refused every script (${[...new Set(written.refused)].slice(0, 6).join(', ')})`,
          ]
        : []
      continue
    }
    const { reading, usd } = await readRound(input, written.good, `${date}:${series}:${round}`)
    report.usd += usd
    if (!reading) {
      gave('not_read')
      continue
    }
    const winner = winnerOf(reading)
    const best = [...reading.verdicts].sort((a, b) => totalOf(b) - totalOf(a))[0]
    if (winner !== null) {
      const post = finish(written.good[winner], date, input.goal)
      report.best = reading.verdicts[winner]
      if (toonProblems(post).length === 0) {
        report.post = post
        return done()
      }
      gave('refused')
      continue
    }
    if (!report.best || totalOf(best) > totalOf(report.best)) report.best = best
    gave('not_funny')
    notes = [...reading.verdicts]
      .sort((a, b) => totalOf(b) - totalOf(a))
      .slice(0, 3)
      .map((v) => v.wrong || v.note)
      .filter(Boolean)
  }
  return done(why)
}

/** One finished comic for a day and a series, or null. Never throws because of the model. */
export async function writeToonPost(
  input: WriteToonInput,
  opts: WriteToonOptions = {}
): Promise<ToonPost | null> {
  const report = await writeToonPostReport(input, opts)
  opts.onCost?.(report.usd)
  return report.post
}
