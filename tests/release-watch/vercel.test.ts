// @vitest-environment node
//
// The made-up host gives every answer the real one can give, and none at all. Each ends in one fixed word,
// a change is never asked for twice, and a job that was killed in the middle finds its own work done.
import { describe, expect, it } from 'vitest'
import { practise, setUp } from '../../scripts/release-watch/setup.mjs'
import {
  NOTE,
  answerWord,
  goBack,
  hostFromEnv,
  switchTo,
} from '../../scripts/release-watch/vercel.mjs'
import { WORDS } from '../../scripts/release-watch/words.mjs'
import { clock, host, sha, world } from './world'

const [A, B, C] = ['a', 'b', 'c'].map(sha)
const line = [A, B, C].map((commit) => ({ commit, ready: 0 }))
const PROMOTE = (n: number) => `/v10/projects/prj_1/promote/dpl_${n}`
const ROLLBACK = (n: number) => `/v1/projects/prj_1/rollback/dpl_${n}`

/** A is live, B is the new version. */
const start = (more: Partial<Parameters<typeof host>[0]> = {}) => {
  const time = clock()
  return {
    ...host({ commits: [A, B, C], live: 0, ...more }, { sleep: time.sleep }),
    made: world(line, { now: time.now }),
  }
}
const WORD_OF: [number, string][] = [
  [400, 'bad-request'],
  [401, 'key-refused'],
  [402, 'plan-refused'],
  [403, 'not-allowed'],
  [404, 'not-found'],
  [409, 'busy'],
  [410, 'gone'],
  [422, 'not-possible'],
  [429, 'too-many'],
  [500, 'host-down'],
  [503, 'host-down'],
  [0, 'no-answer'],
]

it('every number has a fixed word', () => {
  for (let status = 0; status < 600; status += 1) expect(WORDS.has(answerWord(status))).toBe(true)
  for (const [status, word] of WORD_OF) expect(answerWord(status)).toBe(word)
  for (const status of [200, 201, 202]) expect(answerWord(status)).toBe('accepted')
})

describe('a version goes live', () => {
  const go = (world_: ReturnType<typeof start>, own = 'healthy', more = {}) =>
    switchTo({ host: world_.host, gh: world_.made.gh, commit: B, own, ...more })

  it.each([200, 201, 202])('%i: live, asked once', async (status) => {
    const made = start({ promote: [status] })
    expect(await go(made)).toEqual({ word: 'promoted', live: A })
    expect(made.changes()).toEqual([PROMOTE(1)])
  })
  it.each(WORD_OF)('%i: "%s", nothing changed, never asked again', async (status, word) => {
    const made = start({ promote: [status] })
    expect((await go(made)).word).toBe(word)
    expect(made.changes()).toEqual([PROMOTE(1)])
    expect(made.state.live).toBe(0)
  })
  it.each([0, 429, 500])(
    '%i, but the host did it: reads it and never asks again',
    async (status) => {
      const made = start({ promote: [status], works: true })
      expect((await go(made)).word).toBe('promoted')
      expect(made.changes()).toEqual([PROMOTE(1)])
    }
  )
  it('accepted, but it never becomes live: unclear', async () => {
    const made = start({ promote: [202], works: false })
    expect((await go(made)).word).toBe('unclear')
    expect(made.changes()).toEqual([PROMOTE(1)])
  })
  it('killed in the middle: the next run reads what is live and changes nothing', async () => {
    const made = start({ live: 1 })
    expect((await go(made)).word).toBe('already-live')
    expect(made.changes()).toEqual([])
  })
  it.each(WORD_OF.filter(([status]) => status !== 503))(
    'cannot even read what is live (%i): changes nothing',
    async (status, word) => {
      const made = start({ read: status })
      expect((await go(made)).word).toBe(word)
      expect(made.changes()).toEqual([])
    }
  )
  it('dead: held, and it says which version stays', async () => {
    const made = start()
    expect(await go(made, 'dead')).toEqual({ word: 'held', live: A })
    expect(made.changes()).toEqual([])
  })
  it.each(['could-not-look', 'false-alarm', '', 'stopped', 'not-allowed'])(
    'the look said "%s": nothing is held for ever',
    async (own) => {
      const made = start()
      expect((await go(made, own)).word).toBe('promoted')
    }
  )
  it('never from a newer version to an older one', async () => {
    const made = start({ live: 2 })
    expect((await go(made)).word).toBe('overtaken')
    expect(made.changes()).toEqual([])
  })
  it('a version that was taken back stays back, except after a healthy second look', async () => {
    const made = start()
    await made.made.gh.setMark(B, 'went-back')
    expect((await go(made)).word).toBe('went-back-before')
    expect(made.changes()).toEqual([])
    expect((await go(made, 'healthy', { again: true })).word).toBe('promoted')
  })
  it('dry reads, says what it would do, and changes nothing', async () => {
    const waiting = start({ holds: false })
    expect((await go(waiting, 'healthy', { dry: true })).word).toBe('would-promote')
    expect((await go(waiting, 'dead', { dry: true })).word).toBe('would-hold')
    const live = start({ holds: false, live: 1 })
    expect((await go(live, 'healthy', { dry: true })).word).toBe('would-promote')
    expect((await go(live, 'dead', { dry: true })).word).toBe('would-hold')
    // Versions wait, and in dry nobody lets them go: this must be seen.
    const stuck = start({ holds: true })
    expect((await go(stuck, 'healthy', { dry: true })).word).toBe('hold-on')
    for (const made of [waiting, live, stuck]) expect(made.changes()).toEqual([])
  })
})

describe('going back', () => {
  const go = (made: ReturnType<typeof start>, more = {}) =>
    goBack({ host: made.host, gh: made.made.gh, commit: B, older: A, ...more })
  const live = (more = {}) => start({ live: 1, ...more })

  it('the older version is live again and the mark is there', async () => {
    const made = live({ promote: [201] })
    expect(await go(made)).toBe('went-back')
    expect(made.changes()).toEqual([PROMOTE(0)])
    expect(made.state.live).toBe(0)
    expect(made.made.marks(B)).toEqual(['went-back'])
  })
  it.each([400, 402, 403, 404, 410, 422])(
    'a clear no (%i): one request of the second kind',
    async (status) => {
      const made = live({ promote: [status], rollback: [201] })
      expect(await go(made)).toBe('went-back')
      expect(made.changes()).toEqual([PROMOTE(0), ROLLBACK(0)])
    }
  )
  it.each(WORD_OF)('both refused (%i): "%s", no third request, no mark', async (status, word) => {
    const made = live({ promote: [422], rollback: [status] })
    expect(await go(made)).toBe(word)
    expect(made.changes()).toEqual([PROMOTE(0), ROLLBACK(0)])
    expect(made.made.marks(B)).toEqual([])
  })
  it.each([0, 409, 429, 500])(
    'an unclear answer (%i) is never followed by a second request',
    async (status) => {
      const nothing = live({ promote: [status] })
      expect(await go(nothing)).toBe(answerWord(status))
      expect(nothing.changes()).toEqual([PROMOTE(0)])
      const done = live({ promote: [status], works: true })
      expect(await go(done)).toBe('went-back')
      expect(done.changes()).toEqual([PROMOTE(0)])
      expect(done.made.marks(B)).toEqual(['went-back'])
    }
  )
  it('the key is refused: no second try with the same key', async () => {
    const made = live({ promote: [401] })
    expect(await go(made)).toBe('key-refused')
    expect(made.changes()).toEqual([PROMOTE(0)])
  })
  it('killed in the middle: the next run finds it done and only writes the mark', async () => {
    const made = start({ live: 0 })
    expect(await go(made)).toBe('went-back')
    expect(made.changes()).toEqual([])
    expect(made.made.marks(B)).toEqual(['went-back'])
  })
  it('somebody else changed the live version: hands off', async () => {
    const made = start({ live: 2 })
    expect(await go(made)).toBe('overtaken')
    expect(made.changes()).toEqual([])
  })
  it('dry changes nothing and writes nothing', async () => {
    const made = live()
    expect(await go(made, { dry: true })).toBe('would-go-back')
    expect(made.changes()).toEqual([])
    expect(made.made.marks(B)).toEqual([])
  })
})

describe('the set-up run', () => {
  const PROJECT = '/v9/projects/prj_1'
  const PASS = '/v1/projects/prj_1/protection-bypass'
  const fresh = (more = {}) => start({ holds: false, ...more })

  it('on: the pass and the hold, and a second run changes nothing', async () => {
    const made = fresh()
    expect(await setUp({ host: made.host, task: 'on', guard: 'on' })).toBe('hold-on')
    expect(made.changes()).toEqual([PASS, PROJECT])
    expect(made.state.holds).toBe(true)
    expect(await setUp({ host: made.host, task: 'on', guard: 'on' })).toBe('hold-on')
    expect(made.changes()).toHaveLength(2)
  })
  it('on is refused while the jobs that let versions go are not switched on', async () => {
    for (const guard of ['look', 'dry']) {
      const made = fresh()
      expect(await setUp({ host: made.host, task: 'on', guard })).toBe('would-set-up')
      expect(made.asked).toEqual([])
    }
  })
  it('way-in: only the pass', async () => {
    const made = fresh()
    expect(await setUp({ host: made.host, task: 'way-in', guard: 'dry' })).toBe('hold-off')
    expect(made.changes()).toEqual([PASS])
    expect(made.state.holds).toBe(false)
  })
  it('off: both back, and a pass of somebody else stays', async () => {
    const other = { scope: 'automation-bypass', note: 'not ours' }
    const made = fresh({ passes: { theirs: other } })
    await setUp({ host: made.host, task: 'on', guard: 'on' })
    expect(Object.values(made.state.passes).map((one: any) => one.note)).toEqual(['not ours', NOTE])
    expect(await setUp({ host: made.host, task: 'off', guard: 'look' })).toBe('hold-off')
    expect(made.state).toMatchObject({ holds: false, passes: { theirs: other } })
    // New versions first, the pass second.
    expect(made.changes().slice(-2)).toEqual([PROJECT, PASS])
  })
  it.each([401, 403, 429])('the host says %i: one word, nothing changed', async (status) => {
    for (const task of ['on', 'off', 'way-in']) {
      const made = fresh({ read: status })
      expect(await setUp({ host: made.host, task, guard: 'on' })).toBe(answerWord(status))
      expect(made.changes()).toEqual([])
    }
  })
})

describe('the practice: one version back and forward again', () => {
  // B is live, A is the healthy one before it.
  const go = (made: ReturnType<typeof start>, more = {}) =>
    practise({ host: made.host, gh: made.made.gh, commit: B, older: A, guard: 'dry', ...more })

  it('went back, came forward, and nothing is marked', async () => {
    const made = start({ live: 1 })
    expect(await go(made)).toEqual(['went-back', 'promoted', 'done'])
    expect(made.changes()).toEqual([PROMOTE(0), PROMOTE(1)])
    expect(made.state.live).toBe(1)
    expect(await made.made.gh.mark(B)).toBeNull()
  })
  it('the host refuses the first way: it tries the second, like the real thing', async () => {
    const made = start({ live: 1, promote: [403, 201] })
    expect(await go(made)).toEqual(['went-back', 'promoted', 'done'])
    expect(made.changes()).toEqual([PROMOTE(0), ROLLBACK(0), PROMOTE(1)])
  })
  it.each([401, 402])('the host says %i: its word, and the newer one stays', async (status) => {
    const made = start({ live: 1, promote: [status], rollback: [status] })
    expect(await go(made)).toEqual([answerWord(status)])
    expect(made.state.live).toBe(1)
  })
  it('nobody knows whether it went back: the newer one comes again in any case', async () => {
    const made = start({ live: 1, promote: [503, 201], works: true })
    expect(await go(made)).toEqual(['went-back', 'promoted', 'done'])
    expect(made.state.live).toBe(1)
  })
  it('killed in the middle and started again: only forward', async () => {
    const made = start({ live: 0 })
    expect(await go(made)).toEqual(['promoted', 'done'])
    expect(made.changes()).toEqual([PROMOTE(1)])
  })
  it('forward fails: no "done", so the run is red', async () => {
    const made = start({ live: 1, promote: [201, 403], rollback: [403] })
    expect(await go(made)).toEqual(['went-back', 'not-allowed'])
  })
  it('nothing happens in look, without an older one, or when something else is live', async () => {
    for (const [more, words, live] of [
      [{ guard: 'look' }, ['would-set-up'], 1],
      [{ older: null }, ['closed-place'], 1],
      [{}, ['overtaken'], 2],
    ] as const) {
      const made = start({ live })
      expect(await go(made, more)).toEqual(words)
      expect(made.changes()).toEqual([])
    }
  })
})

it('no key, no host client, and no request', async () => {
  const before = process.env.VERCEL_ROLLBACK_KEY
  delete process.env.VERCEL_ROLLBACK_KEY
  const made = world(line)
  expect(await hostFromEnv(made.gh, A)).toBeNull()
  expect(made.asked).toEqual([])
  if (before) process.env.VERCEL_ROLLBACK_KEY = before
})
