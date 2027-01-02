// @vitest-environment node
// The head writer with a faked model: good, broken, too long, banned, offensive, repeated, late, no money.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { answer, otherStrip, spot, strip, verdicts } from './fixtures'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

type Kind = 'draft' | 'judge' | 'safety'
interface Call {
  kind: Kind
  systemPrompt: string
  userPrompt: string
  deadlineMs?: number
}
const calls: Call[] = []
/** What the faked model says; null = the call fails. */
let say: (call: Call, n: number) => string | null
let mode: 'full' | 'lean' | 'off'

vi.mock('@/lib/social/llm', () => ({
  callSocialClaudeJson: vi.fn(async (req: Call, parse: (raw: unknown) => unknown) => {
    calls.push(req)
    if (mode === 'lean' && req.kind === 'judge') {
      return { ok: false, reason: 'disabled', usd: 0, mode }
    }
    const text = say(req, calls.length)
    if (text === null) return { ok: false, reason: 'error', usd: 0, mode, detail: 'deadline' }
    let raw: unknown = null
    try {
      raw = JSON.parse(text)
    } catch {
      raw = null
    }
    const data = raw === null ? null : parse(raw)
    return data === null
      ? { ok: false, reason: 'invalid_json', usd: 0.05, mode }
      : { ok: true, data, usd: 0.05, model: 'fake', mode }
  }),
}))
vi.mock('@/lib/social/spend', () => ({ getSocialBudget: vi.fn(async () => ({ mode })) }))

import { toonProblems, writeToonPost, writeToonPostReport } from '@/lib/social/toon/writer'
import type { ToonPost } from '@/lib/social/toon/writer'

/** An animals day with a strip. */
const DATE = '2027-01-05'
const input = (over: Partial<Parameters<typeof writeToonPost>[0]> = {}) => ({
  date: DATE,
  series: 'animals' as const,
  recent: [] as ToonPost[],
  deadlineMs: Date.now() + 600_000,
  ...over,
})
const fast = { staggerMs: 0 }
const comicsIn = (c: Call): number => (c.userPrompt.match(/<comic n=/g) ?? []).length

/** Drafts give `drafts`, the reader likes everything. */
const good =
  (...drafts: unknown[]) =>
  (c: Call): string =>
    c.kind === 'draft' ? answer(...drafts) : JSON.stringify(verdicts(comicsIn(c)))

beforeEach(() => {
  calls.length = 0
  mode = 'full'
  say = good(strip())
})

describe('writeToonPost', () => {
  it('gives one complete post for a good answer', async () => {
    const r = await writeToonPostReport(input(), fast)
    expect(r.why).toBeUndefined()
    expect(r).toMatchObject({ format: 'strip', rounds: 1, written: 3, valid: 1 })
    expect(r.refused).toEqual({ twin: 2 })
    const post = r.post!
    expect(toonProblems(post)).toEqual([])
    expect(post.script).toMatchObject({
      series: 'animals',
      format: 'strip',
      hook: 'WHO TOUCHED IT?',
    })
    expect(post.igCaption).toContain('rule 12')
    expect(post.igCaption).toContain('destinypal.com/2027')
    expect(post.threadsText).not.toContain('destinypal')
    expect(post.tags.length).toBeGreaterThanOrEqual(3)
    expect(post.tags.length).toBeLessThanOrEqual(5)
    expect(post.altText).toContain('I was cold.')
    // three writers with the same cached instruction and different starters, then one reader
    expect(calls.map((c) => c.kind)).toEqual(['draft', 'draft', 'draft', 'judge'])
    expect(new Set(calls.slice(0, 3).map((c) => c.systemPrompt)).size).toBe(1)
    expect(new Set(calls.slice(0, 3).map((c) => c.userPrompt)).size).toBe(3)
    expect(r.usd).toBeCloseTo(0.2)
  })

  it('reads every different script and takes the best one', async () => {
    say = (c) => {
      if (c.kind === 'draft') return answer(strip(), otherStrip())
      // the reader finds the comic with the lawnmower funnier, wherever it stands
      const at = c.userPrompt.split('<comic n="2">')[1]?.includes('lawnmower') ? 2 : 1
      const v = verdicts(2, {}, at) as { scores: Array<Record<string, unknown>>; pick: number }
      v.scores[at - 1].funny = 9
      return JSON.stringify(v)
    }
    const r = await writeToonPostReport(input(), fast)
    expect(r.valid).toBe(2)
    expect(r.post!.script.hook).toBe('I SENT IT TO HIM')
    expect(r.best!.funny).toBe(9)
  })

  it('does not tell the reader who wrote a comic or how many calls there were', async () => {
    await writeToonPost(input(), fast)
    const judge = calls.find((c) => c.kind === 'judge')!
    expect(judge.userPrompt).not.toMatch(/draft|candidate|call \d|destinypal/i)
    expect(judge.systemPrompt).toContain('0 if you would send none')
  })

  it('takes the page of the month into the caption, the instruction and the reading', async () => {
    const post = await writeToonPost(input({ goal: 'goal_calendar' }), fast)
    expect(post!.igCaption).toContain('destinypal.com/calendar')
    expect(post!.igCaption).not.toContain('destinypal.com/2027')
    expect(toonProblems(post!)).toEqual([])
    const [ask] = calls.filter((c) => c.kind === 'draft')
    expect(ask.userPrompt).toContain('destinypal.com/calendar')
    expect(ask.userPrompt).toMatch(/Do not repeat these lines/)
    const judge = calls.find((c) => c.kind === 'judge')!
    expect(judge.userPrompt).toContain('their free page /calendar')
    expect(judge.userPrompt).toMatch(/no reason for "wrong"/)
  })

  it('books a second writing after a refused look under its own name', async () => {
    await writeToonPost(input({ bookAs: 'look' }), fast)
    expect(calls.map((c) => (c as unknown as { bookAs?: string }).bookAs)).toEqual(
      calls.map(() => 'look')
    )
    calls.length = 0
    await writeToonPost(input(), fast)
    expect(calls.some((c) => 'bookAs' in c)).toBe(false)
  })

  it('tries once more with another kind when everything is broken, then gives nothing', async () => {
    say = () => 'Sorry, here is a comic: {'
    const r = await writeToonPostReport(input(), fast)
    expect(r).toMatchObject({ post: null, why: 'no_answer', rounds: 2, written: 0, format: 'spot' })
    expect(calls.every((c) => c.kind === 'draft')).toBe(true)
  })

  it.each([
    [
      'too long',
      { hook: 'THIS HOOK IS MUCH TOO LONG FOR ONE PICTURE ON A PHONE' },
      'too_long:hook',
    ],
    ['banned words', { hook: 'THE UNIVERSE KNOWS' }, 'stars_talk'],
    ['a promise', { fact: 'You will find love this week.' }, 'caption_prediction'],
    ['a hashtag in the picture', { hook: 'SO #RELATABLE' }, 'hashtag'],
    ['offensive', { threads: 'he is fat and ugly and that is the whole joke.' }, 'caption_body'],
    ['an address', { threads: 'the rest is on example.com' }, 'caption_address'],
    [
      'an unknown name',
      {
        panels: [
          { scene: 'close', ground: 'red', actor: { who: 'unicorn', face: 'calm' }, lines: [] },
        ],
      },
      'too_few:panels',
    ],
  ])('refuses %s', async (_name, over, code) => {
    say = good(strip(over))
    const r = await writeToonPostReport(input(), fast)
    expect(r.post).toBeNull()
    expect(r.why).toBe('refused')
    expect(Object.keys(r.refused)).toContain(code)
    expect(calls.some((c) => c.kind === 'judge')).toBe(false)
    // the second try hears why, in codes
    expect(calls[calls.length - 1].userPrompt).toContain('our program refused every script')
  })

  it('refuses what was shown lately, and the examples of the instruction', async () => {
    const first = (await writeToonPost(input(), fast))!
    const r = await writeToonPostReport(input({ recent: [first] }), fast)
    expect(r.post).toBeNull()
    expect(Object.keys(r.refused)).toEqual(
      expect.arrayContaining(['same_hook', 'same_title', 'same_last_line', 'same_words'])
    )
    say = good(strip({ hook: 'WE NEED TO TALK' }))
    expect((await writeToonPostReport(input(), fast)).refused).toMatchObject({ same_hook: 3 })
    // and the writer is told before he starts
    expect(calls.some((c) => c.userPrompt.includes('WHO TOUCHED IT? ... I was cold.'))).toBe(true)
  })

  it('starts nothing when it is too late', async () => {
    const r = await writeToonPostReport(input({ deadlineMs: Date.now() + 60_000 }), fast)
    expect(r).toMatchObject({ post: null, why: 'no_time', rounds: 0 })
    expect(calls).toHaveLength(0)
  })

  it('keeps time for the reader and starts no second try that cannot end', async () => {
    say = () => null
    const deadlineMs = Date.now() + 100_000
    const r = await writeToonPostReport(input({ deadlineMs }), fast)
    expect(r).toMatchObject({ post: null, why: 'no_answer', rounds: 1 })
    expect(Math.max(...calls.map((c) => c.deadlineMs!))).toBeLessThanOrEqual(deadlineMs - 40_000)
  })

  it('gives nothing below the bar, after one more try with what the reader said', async () => {
    say = (c) =>
      c.kind === 'draft'
        ? answer(calls.filter((x) => x.kind === 'judge').length === 0 ? strip() : spot())
        : JSON.stringify(verdicts(comicsIn(c), { funny: 5, note: 'I saw the end coming' }, 0))
    const r = await writeToonPostReport(input(), fast)
    expect(r).toMatchObject({ post: null, why: 'not_funny', rounds: 2 })
    expect(r.best!.funny).toBe(5)
    expect(calls.filter((c) => c.kind === 'draft').pop()!.userPrompt).toContain(
      'I saw the end coming'
    )
  })

  it('takes the second try when the first one was weak', async () => {
    let read = 0
    say = (c) => {
      if (c.kind === 'draft') return answer(read === 0 ? strip() : spot())
      read++
      return JSON.stringify(
        verdicts(comicsIn(c), read === 1 ? { funny: 4 } : {}, read === 1 ? 0 : 1)
      )
    }
    const post = await writeToonPost(input(), fast)
    expect(post!.script).toMatchObject({ format: 'spot', hook: 'ONE HOUR EARLY' })
  })

  it('never shows a comic the reader calls wrong, however funny', async () => {
    say = (c) =>
      c.kind === 'draft'
        ? answer(strip())
        : JSON.stringify(verdicts(comicsIn(c), { funny: 10, stop: 10, wrong: 'laughs at a body' }))
    const r = await writeToonPostReport(input(), fast)
    expect(r.post).toBeNull()
    expect(r.why).toBe('not_funny')
  })

  it('never shows a comic nobody has read', async () => {
    say = (c) => (c.kind === 'draft' ? answer(strip()) : 'no idea')
    const r = await writeToonPostReport(input(), fast)
    expect(r).toMatchObject({ post: null, why: 'not_read' })
  })

  it('makes one cheap round when money is short: the short safety reading reads', async () => {
    mode = 'lean'
    const r = await writeToonPostReport(input(), fast)
    expect(r.post).not.toBeNull()
    expect(calls.map((c) => c.kind)).toEqual(['draft', 'judge', 'safety'])
  })

  it('does nothing when the budget is off', async () => {
    mode = 'off'
    expect(await writeToonPostReport(input(), fast)).toMatchObject({ post: null, why: 'off' })
    expect(calls).toHaveLength(0)
  })

  it('lets the stage refuse a script that does not fit', async () => {
    const r = await writeToonPostReport(input(), {
      ...fast,
      extraProblems: (s) => (s.format === 'strip' ? ['bubble_over_face'] : []),
    })
    expect(r.post).toBeNull()
    expect(r.refused.bubble_over_face).toBeGreaterThan(0)
  })
})
