// What the site's AI costs, kept over a restart of the server: one sum and one count per AI, for the
// day and for the month, in Korean time like the owner's other numbers. src/lib/llm/claude.ts writes it
// next to its counter 'claude.cost.usd_micro', so every AI that goes through that file is in here.
import { after } from 'next/server'
import { kstDayKey, DAY_MS } from '@/lib/admin/businessDay'
import { cacheIncrBy, cacheMGetNumbersStrict } from '@/lib/cache/redis-cache'
import { soon } from '@/lib/sales/soon'

export type CostTeam = 'customers' | 'head' | 'posts' | 'assistant' | 'other'

/** Which part of the site an AI works for. A new AI needs a line here (a test looks for it). */
export const TEAM_OF_LABEL = {
  'counselor.realtime': 'customers',
  'compatibility-counselor': 'customers',
  'tarot-table': 'customers',
  'tarot-stream': 'customers',
  'tarot-table-followup': 'customers',
  'tarot-followup': 'customers',
  'tarot-daily': 'customers',
  'year.report': 'customers',
  'year.report.retry': 'customers',
  'year.ai': 'customers',
  'year.ai.again': 'customers',
  'sales-plan': 'head',
  'social-draft': 'posts',
  'social-judge': 'posts',
  'social-safety': 'posts',
  'social-safety-edit': 'posts',
  'social-safety-visual': 'posts',
  'social-reply': 'posts',
  'social-learn': 'posts',
  'social-visual': 'posts',
  'social-toon-write': 'posts',
  'social-toon-read': 'posts',
  'social-toon-look': 'posts',
  'social-agent': 'assistant',
  'social-agent-comments': 'assistant',
  'social-agent-outreach': 'assistant',
  other: 'other',
} as const satisfies Record<string, CostTeam>

export type CostLabel = keyof typeof TEAM_OF_LABEL

export interface Cost {
  /** Millionths of a dollar. */
  usdMicro: number
  calls: number
}
export type CostPerLabel = Record<CostLabel, Cost>

const LABELS = Object.keys(TEAM_OF_LABEL) as CostLabel[]
const KEEP_SECONDS = 400 * 24 * 60 * 60
const WRITE_MS = 2_000
const READ_MS = 3_000

/** An answer that had to be continued is called again as `<label>:cont1`. Unknown names stay visible as 'other'. */
export function costLabelOf(label: string): CostLabel {
  const name = label.replace(/:cont\d+$/, '')
  return Object.hasOwn(TEAM_OF_LABEL, name) ? (name as CostLabel) : 'other'
}

const costKey = (label: CostLabel, span: string) => `ai:cost:${label}:${span}`
const callsKey = (label: CostLabel, span: string) => `ai:calls:${label}:${span}`

/**
 * Books a cost without anybody waiting for it: the customer's answer is neither later nor different when
 * the store hangs or fails. after() only keeps the server awake for it. It gets a promise that has
 * already started, so a route that goes on writing after its reader left books that answer as well.
 * A stream that is stopped or breaks off midway never gets here: claude.ts only books what ended.
 */
export function bookCost(label: string, usdMicro: number): void {
  const noted = noteCost(label, usdMicro)
  try {
    after(noted)
  } catch {
    // Outside a request (scripts, tests) after() throws. The note is already on its way.
  }
}

/** Never throws and never takes longer than two seconds. */
export async function noteCost(
  label: string,
  usdMicro: number,
  now: Date = new Date()
): Promise<void> {
  if (!Number.isFinite(usdMicro) || usdMicro < 0) return
  const name = costLabelOf(label)
  const day = kstDayKey(now)
  // A number that equals what was just added is new. Only then it needs a lifetime.
  const add = async (key: string, by: number) => {
    if ((await cacheIncrBy(key, by, 0)) === by) await cacheIncrBy(key, 0, KEEP_SECONDS)
  }
  const write = async () => {
    await Promise.all(
      [day, day.slice(0, 7)].flatMap((span) => [
        add(costKey(name, span), Math.round(usdMicro)),
        add(callsKey(name, span), 1),
      ])
    )
  }
  await soon(write(), WRITE_MS)
}

/** The Korean days from..to (both included): whole months by their own counter, the rest day by day. */
function spansOf(from: Date, to: Date): string[] {
  const last = kstDayKey(to)
  const spans: string[] = []
  let at = new Date(`${kstDayKey(from)}T00:00:00+09:00`)
  while (kstDayKey(at) <= last) {
    const day = kstDayKey(at)
    const month = day.slice(0, 7)
    const [y, m] = month.split('-').map(Number)
    const lastOfMonth = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
    const whole = day.endsWith('-01') && lastOfMonth <= last
    spans.push(whole ? month : day)
    at = new Date(new Date(`${whole ? lastOfMonth : day}T00:00:00+09:00`).getTime() + DAY_MS)
  }
  return spans
}

/** 'unread': the store did not answer. Nothing is known then, which is not the same as nothing spent. */
export async function readCost(from: Date, to: Date): Promise<CostPerLabel | 'unread'> {
  const spans = spansOf(from, to)
  const keys = LABELS.flatMap((label) =>
    spans.flatMap((span) => [costKey(label, span), callsKey(label, span)])
  )
  const numbers = await soon(cacheMGetNumbersStrict(keys), READ_MS)
  if (!numbers) return 'unread'
  const width = spans.length * 2
  return Object.fromEntries(
    LABELS.map((label, i) => {
      const own = numbers.slice(i * width, (i + 1) * width)
      const sum = (half: 0 | 1) => own.reduce((all, n, j) => (j % 2 === half ? all + n : all), 0)
      return [label, { usdMicro: sum(0), calls: sum(1) }]
    })
  ) as CostPerLabel
}
