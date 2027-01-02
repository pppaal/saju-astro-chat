// @vitest-environment node
//
// The rooms of the lane that talk to GitHub, against a GitHub in a box: who may come in, which hour,
// which mark, which counter, and that the release takes exactly the judged commit or nothing.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { again } from '../../scripts/lane/again.mjs'
import { doorIsOpen, github } from '../../scripts/lane/github.mjs'
import { judge, modeOf } from '../../scripts/lane/judge.mjs'
import { release } from '../../scripts/lane/merge.mjs'
import {
  commitWords,
  countersSay,
  DAY,
  HOUR,
  isOpenHour,
  KINDS,
  markOf,
  MINUTE,
  PAGES,
  readKinds,
  readLaneCommit,
  readPages,
  repairWords,
  say,
  untilOpenHour,
} from '../../scripts/lane/rules.mjs'
import { FakeGithub, neverAlone } from './fakeGithub'
import { CARD, LOOK, MAIN, swap } from './repository'
import type { Files } from './repository'

const REPAIR = swap(LOOK, 'padding: 8px', 'padding: 12px')
const SINCE = '2027-01-02'
const HOME = 0
const CALENDAR = 1

function room(start = '2027-01-05T06:10:00Z', files: Files = MAIN) {
  const box = new FakeGithub(start, files)
  const clock = () => box.now
  const wait = async (ms: number) => void (box.now += ms)
  const hub = github({ repo: 'owner/site', token: 'x', fetch: box.fetch as typeof fetch, wait })
  const door = vi.fn(async (_pages: string[]) => true)
  return {
    box,
    hub,
    door,
    judge: (who: { sha?: string; number?: number }) =>
      judge({ hub, neverAlone, since: SINCE, clock, wait, sha: who.sha, number: who.number }),
    release: (pull: { number: number; sha: string; base?: string }, over = {}) =>
      release({
        dry: false,
        since: SINCE,
        clock,
        wait,
        base: box.main,
        pages: [CALENDAR],
        kinds: ['cut'],
        ...pull,
        ...over,
        hub,
        door,
      } as never),
  }
}

describe('room 1: who comes in', () => {
  it('our own small repair with green checks', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    expect(await judge({ sha: pull.sha })).toEqual({
      word: 'yes',
      number: pull.number,
      sha: pull.sha,
      base: box.main,
    })
    expect(await judge({ number: pull.number })).toMatchObject({ word: 'yes' })
    expect(box.changes).toEqual([])
  })

  const OTHER = { id: 8, login: 'stranger', type: 'User' }
  const bad: [string, Record<string, unknown>][] = [
    ['a stranger', { user: OTHER }],
    ['a program', { user: { id: 7, login: 'dependabot[bot]', type: 'Bot' } }],
    ['dependabot', { user: { id: 49699333, type: 'Bot' }, ref: 'dependabot/npm/next-17' }],
    ['a draft', { draft: true }],
    ['a closed one', { state: 'closed' }],
    ['a question to the owner', { ref: 'claude/ask-20270105-place' }],
    ['another branch', { ref: 'claude/repairs' }],
    ['a branch name with more in it', { ref: 'claude/repair-x$(id)' }],
    ['another target', { base: { ref: 'develop', repo: { id: 99, owner: { id: 7 } } } }],
  ]
  it.each(bad)('not %s', async (_, over) => {
    const { box, judge } = room()
    const pull = box.open(REPAIR, over)
    expect((await judge({ number: pull.number })).word).toBe('not-ours')
  })

  it('not a fork with the same branch name', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    const inside = box.pulls.get(pull.number)!
    inside.head = { ...inside.head, repo: { id: 100, fork: true } } as never
    expect((await judge({ sha: pull.sha })).word).toBe('not-ours')
  })

  it('not an address that is not the head of one open pull request', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    expect((await judge({ sha: box.main })).word).toBe('no-pull')
    box.pulls.get(pull.number)!.head.sha = box.main
    expect((await judge({ sha: pull.sha })).word).toBe('no-pull')
    await expect(judge({ number: 4711 })).rejects.toThrow()
  })

  it('not a branch that is behind main', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    box.push((files) => void (files['docs/x.md'] = 'x\n'))
    expect((await judge({ sha: pull.sha })).word).toBe('not-newest')
  })

  it('not a change the rules refuse', async () => {
    const { box, judge } = room()
    const pull = box.open(swap('src/lib/credits/price.ts', '1', '0'))
    expect((await judge({ sha: pull.sha })).word).toBe('not-small')
  })

  it.each(['held', 'went-back', 'nonsense'])('nothing after a version marked %s', async (mark) => {
    const { box, judge, release } = room()
    box.mark(
      box.push((files) => void (files[CARD] += '\n')),
      mark
    )
    const pull = box.open(REPAIR)
    const first = await judge({ sha: pull.sha })
    // A mark nobody knows counts as none: room 3 waits for a real one and then says no.
    if (mark !== 'nonsense') expect(first.word).toBe('not-healthy')
    else expect((await release(pull)).word).toBe('not-healthy')
    expect(box.released).toEqual([])
  })
})

describe('room 1: the checks of exactly this commit', () => {
  it('waits for them, one and a half hours at most', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR, { checks: '' })
    const start = box.now
    box.before.push(() => {
      if (box.now - start > 40 * MINUTE && !box.runs.length) box.check(pull.sha, 'success')
    })
    expect((await judge({ sha: pull.sha })).word).toBe('yes')
    expect(box.now - start).toBeLessThan(45 * MINUTE)

    const late = room()
    const other = late.box.open(REPAIR, { checks: '' })
    late.box.check(other.sha, 'success', ['pr-checks.yml', 'ci.yml', 'security.yml'])
    expect((await late.judge({ sha: other.sha })).word).toBe('checks-late')
  })

  it('asks for one more run of a check that failed once, and never for a third', async () => {
    const { box, hub, judge } = room()
    const pull = box.open(REPAIR)
    const run = box.runOf(pull.sha, 'ci.yml')
    Object.assign(run, { conclusion: 'failure' })
    const verdict = await judge({ sha: pull.sha })
    expect(verdict).toMatchObject({ word: 'again', runs: [run.id] })
    expect(await again({ hub, number: pull.number, runs: verdict.runs! })).toBe('again')
    expect(box.changes).toEqual([
      { method: 'POST', path: `/actions/runs/${run.id}/rerun-failed-jobs`, body: null },
      {
        method: 'POST',
        path: '/actions/workflows/lane.yml/dispatches',
        body: { ref: 'main', inputs: { pull: String(pull.number) } },
      },
    ])
    Object.assign(run, { run_attempt: 2 })
    expect((await judge({ sha: pull.sha })).word).toBe('checks-red')
    expect(await again({ hub, number: pull.number, runs: [run.id as number] })).toBe('checks-red')
    expect(box.changes).toHaveLength(2)
  })

  const red: [string, (box: FakeGithub, sha: string) => void][] = [
    ['cancelled', (box, sha) => void (box.runOf(sha, 'ci.yml').conclusion = 'cancelled')],
    ['skipped', (box, sha) => void (box.runOf(sha, 'security.yml').conclusion = 'skipped')],
    ['timed out', (box, sha) => void (box.runOf(sha, 'e2e-browser.yml').conclusion = 'timed_out')],
    [
      'green with a red job in it',
      (box, sha) =>
        void (box.jobs.get(box.runOf(sha, 'ci.yml').id as number)![1].conclusion = 'failure'),
    ],
    [
      'green with a job that was left out',
      (box, sha) =>
        void (box.jobs.get(box.runOf(sha, 'ci.yml').id as number)![1].conclusion = 'skipped'),
    ],
    [
      'green without any job',
      (box, sha) => void box.jobs.set(box.runOf(sha, 'ci.yml').id as number, []),
    ],
    [
      'accessibility, when it ran',
      (box, sha) => box.check(sha, 'cancelled', ['accessibility.yml']),
    ],
    ['a newer run that was stopped', (box, sha) => box.check(sha, 'cancelled', ['ci.yml'])],
  ]
  it.each(red)('no: %s', async (_, edit) => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    edit(box, pull.sha)
    expect((await judge({ sha: pull.sha })).word).toBe('checks-red')
  })

  it('a green run of another start, another file or another commit does not count', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR, { checks: '' })
    box.check(box.main, 'success')
    box.check(pull.sha, 'success', [
      'pr-checks.yml',
      'ci.yml',
      'security.yml',
      'my-e2e-browser.yml',
    ])
    box.check(pull.sha, 'success', ['e2e-browser.yml'])
    box.runs.at(-1)!.event = 'workflow_dispatch'
    expect((await judge({ sha: pull.sha })).word).toBe('checks-late')
  })
})

describe('whatever cannot be read is a no', () => {
  const addresses = [
    '/pulls',
    '/branches/main',
    '/compare/',
    '/git/trees/',
    '/git/blobs/',
    '/statuses',
    '/commits',
    '/actions/runs',
    '/jobs',
  ]
  const answers: [string, () => Response | never][] = [
    ['refused', () => new Response('{}', { status: 403 })],
    ['broken', () => new Response('<html>', { status: 200 })],
    ['empty', () => new Response('', { status: 200 })],
    ['something else', () => Response.json({ message: 'ok' })],
    [
      'no answer',
      () => {
        throw new TypeError('fetch failed')
      },
    ],
  ]
  it.each(
    addresses.flatMap((one) => answers.map(([name, answer]) => [one, name, answer] as const))
  )('%s: %s', async (address, _, answer) => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    box.before.push((call) => (call.path.includes(address) ? answer() : undefined))
    const word = await judge({ sha: pull.sha }).then(
      (verdict) => verdict.word,
      () => 'unreadable'
    )
    expect(['unreadable', 'not-newest', 'no-pull']).toContain(word)
    expect(box.changes).toEqual([])
  })

  it('a list of files that was cut off', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    box.before.push((call) =>
      call.path.startsWith('/git/trees/') ? Response.json({ truncated: true, tree: [] }) : undefined
    )
    await expect(judge({ sha: pull.sha })).rejects.toThrow()
  })

  it('a second look after a short failure is fine', async () => {
    const { box, judge } = room()
    const pull = box.open(REPAIR)
    let left = 2
    box.before.push(() => (left-- > 0 ? new Response('', { status: 502 }) : undefined))
    expect((await judge({ sha: pull.sha })).word).toBe('yes')
  })
})

describe('room 3: the release', () => {
  it('takes exactly the judged commit, in our own words, and starts the look at it', async () => {
    const { box, door, release } = room()
    const pull = box.open(REPAIR)
    const base = box.main
    expect(await release(pull)).toEqual({ word: 'released', commit: box.main })
    expect(door).toHaveBeenLastCalledWith(['/calendar'])
    expect(box.changes).toEqual([
      {
        method: 'PUT',
        path: `/pulls/${pull.number}/merge`,
        body: {
          sha: pull.sha,
          merge_method: 'squash',
          commit_title: `fix(lane): text that was cut off on the calendar (#${pull.number})`,
          commit_message: `Lane-Release: ${pull.sha}\nLane-Page: /calendar`,
        },
      },
      {
        method: 'POST',
        path: '/actions/workflows/after-release.yml/dispatches',
        body: { ref: 'main', inputs: { commit: box.main, repair: '달력:잘린 글' } },
      },
    ])
    expect(box.commits.get(box.main)!.parents).toEqual([base])
  })

  it('hands over every place and every fault in words the look after the release can read', () => {
    for (const page of PAGES.keys())
      for (const kind of Object.keys(KINDS).keys()) {
        const words = repairWords({ pages: [page], kinds: [kind] })
        expect(words).toMatch(/^[\p{L}\p{N} ]{1,20}:[\p{L}\p{N} ]{1,30}$/u)
      }
  })

  it('dry says what it would do and touches nothing', async () => {
    const { box, release } = room()
    expect((await release(box.open(REPAIR), { dry: true })).word).toBe('would-release')
    expect(box.changes).toEqual([])
  })

  it('waits for a good hour', async () => {
    for (const [start, at] of [
      ['2027-01-05T05:20:00Z', '06:00'],
      ['2027-01-05T08:20:00Z', '10:45'],
      ['2027-01-05T10:44:30Z', '10:45'],
    ]) {
      const { box, release } = room(start)
      expect((await release(box.open(REPAIR))).word).toBe('released')
      expect(new Date(box.now).toISOString()).toContain(`T${at}`)
    }
  })

  it('waits for the end of the 24 hours when it comes in a good hour', async () => {
    const { box, release } = room('2027-01-04T07:00:00Z')
    expect((await release(box.open(REPAIR))).word).toBe('released')
    box.mark(box.main, 'healthy')
    const next = (pages: number[]) => release(box.open(swap(LOOK, '420px', '100%')), { pages })
    box.now = Date.parse('2027-01-05T06:00:00Z')
    expect((await next([CALENDAR])).word).toBe('too-often')
    expect((await next([HOME])).word).toBe('released')
    expect(new Date(box.now).toISOString()).toBe('2027-01-05T07:00:00.000Z')

    // 08:21 is outside, so it goes on waiting for the second window.
    box.mark(box.main, 'healthy')
    box.commits.get(box.main)!.at = Date.parse('2027-01-05T08:21:00Z')
    box.now = Date.parse('2027-01-06T06:30:00Z')
    const third = box.open(swap(CARD, 'useState(false)', 'useState(true)'))
    expect((await release(third, { pages: [5] })).word).toBe('released')
    expect(new Date(box.now).toISOString()).toBe('2027-01-06T10:45:00.000Z')
  })

  it('does not wait through half a day', async () => {
    const { box, release } = room('2027-01-05T12:00:00Z')
    expect((await release(box.open(REPAIR))).word).toBe('too-late')
    expect(box.changes).toEqual([])
  })

  it('a closed door is a no, on every page that changes', async () => {
    const { box, door, release } = room()
    door.mockImplementation(async (pages) => !pages.includes('/'))
    expect((await release(box.open(REPAIR), { pages: [CALENDAR, HOME] })).word).toBe('door-closed')
    expect(box.changes).toEqual([])
  })

  it('a push after the judgement does not slip in', async () => {
    const { box, release } = room()
    const pull = box.open(REPAIR)
    const inside = box.pulls.get(pull.number)!
    const old = inside.head.sha
    const evil = box.commit({ ...MAIN, [CARD]: 'x\n' }, [box.main], 'later')
    // Before the last questions …
    inside.head.sha = evil
    expect((await release(pull)).word).toBe('moved')
    expect(box.changes).toEqual([])
    // … and in the moment of the release itself.
    inside.head.sha = old
    box.before.push((call) => {
      if (call.method === 'PUT') inside.head.sha = evil
    })
    expect((await release(pull)).word).toBe('moved')
    expect(box.main).toBe(box.commits.get(old)!.parents[0])
  })

  it('a main that moved on is a no', async () => {
    const { box, release } = room()
    const pull = box.open(REPAIR)
    const base = box.main
    box.mark(
      box.push((files) => void (files['docs/x.md'] = 'x\n')),
      'healthy'
    )
    expect((await release({ ...pull, base })).word).toBe('moved')
    expect(box.changes).toEqual([])
  })

  it('says so when another release came between the last question and the release', async () => {
    const { box, release } = room()
    const pull = box.open(REPAIR)
    box.before.push((call) => {
      if (call.method === 'PUT') box.push((files) => void (files['docs/x.md'] = 'x\n'))
    })
    expect((await release(pull)).word).toBe('mixed')
  })

  it('waits until the newest version has its mark, then asks again', async () => {
    const { box, release } = room()
    const newest = box.push((files) => void (files['docs/x.md'] = 'x\n'))
    const pull = box.open(REPAIR)
    const start = box.now
    box.before.push(() => {
      if (box.now - start >= 20 * MINUTE && !box.statuses.has(newest)) box.mark(newest, 'healthy')
    })
    expect((await release(pull)).word).toBe('released')
    expect(box.now - start).toBe(20 * MINUTE)
  })

  it.each(['held', 'went-back', 'not-checked', 'false-alarm'])(
    'does not follow a version marked %s',
    async (mark) => {
      const { box, release } = room()
      box.mark(
        box.push((files) => void (files['docs/x.md'] = 'x\n')),
        mark
      )
      expect((await release(box.open(REPAIR))).word).toBe('not-healthy')
      expect(box.changes).toEqual([])
    }
  )

  it('a mark written by somebody else is no mark', async () => {
    const { box, release } = room()
    box.mark(
      box.push((files) => void (files['docs/x.md'] = 'x\n')),
      'healthy',
      {
        login: 'stranger',
        type: 'User',
      }
    )
    expect((await release(box.open(REPAIR))).word).toBe('not-healthy')
  })

  it('no answer to the release: looks, and never asks twice', async () => {
    const lost = room()
    const pull = lost.box.open(REPAIR)
    lost.box.lost = (call) => call.method === 'PUT'
    expect((await lost.release(pull)).word).toBe('released')
    expect(lost.box.released).toHaveLength(1)

    const refused = room()
    refused.box.before.push((call) => {
      if (call.method === 'PUT') throw new TypeError('fetch failed')
    })
    expect((await refused.release(refused.box.open(REPAIR))).word).toBe('moved')
  })

  it('a release nobody looks at is said loudly', async () => {
    const { box, release } = room()
    const pull = box.open(REPAIR)
    box.before.push((call) =>
      call.path.endsWith('/dispatches') ? new Response('', { status: 404 }) : undefined
    )
    expect((await release(pull)).word).toBe('unwatched')
  })
})

describe('an exact old state', () => {
  const broken = (files: Files) => void (files[CARD] = '// dead\n')

  it('goes back after a held version, at any hour and whatever its size', async () => {
    const { box, door, judge, release } = room('2027-01-05T20:00:00Z')
    box.mark(box.push(broken), 'held')
    const pull = box.open((files) => void Object.assign(files, MAIN))
    const verdict = await judge({ sha: pull.sha })
    expect(verdict.word).toBe('old-state')
    const answer = await release(pull, { oldState: true, pages: [], kinds: [] })
    expect(answer.word).toBe('released')
    expect(door).toHaveBeenCalledWith(['/'])
    expect(box.released[0].body!.commit_title).toBe(
      `revert(lane): the last healthy version again (#${pull.number})`
    )
  })

  it('is a no when one letter differs, when nothing was held, and behind a closed door', async () => {
    const { box, door, judge, release } = room()
    const held = box.push(broken)
    box.mark(held, 'held')
    const near = box.open((files) => void Object.assign(files, MAIN, { [CARD]: `${MAIN[CARD]}\n` }))
    expect((await judge({ sha: near.sha })).word).toBe('not-healthy')

    const pull = box.open((files) => void Object.assign(files, MAIN))
    door.mockResolvedValue(false)
    const old = { oldState: true, pages: [], kinds: [] }
    expect((await release(pull, old)).word).toBe('door-closed')
    door.mockResolvedValue(true)
    box.mark(held, 'healthy')
    expect((await release(pull, old)).word).toBe('moved')
    expect(box.changes).toEqual([])
  })
})

describe('the counters', () => {
  const now = Date.parse('2027-02-10T07:00:00Z')
  const one = (days: number, over = {}) => ({
    sha: 'a'.repeat(40),
    at: now - days * DAY,
    files: ['src/a.tsx'],
    pages: [5],
    mark: 'healthy',
    lane: true,
    oldState: false,
    ...over,
  })
  const ask = (releases: object[], over = {}) =>
    countersSay({
      now,
      since: SINCE,
      releases: releases as never,
      files: ['src/b.tsx'],
      pages: [CALENDAR],
      ...over,
    })

  it('one release in 24 hours, and says how long is left', () => {
    expect(ask([one(0.5)])).toEqual({ word: 'too-often', wait: 12 * HOUR })
    expect(ask([one(1)])).toEqual({ word: 'yes', wait: 0 })
  })
  it('the same file twice in 14 days at most, by whoever released it', () => {
    const files = ['src/a.tsx']
    expect(ask([one(3), one(6, { lane: false })], { files }).word).toBe('too-often')
    expect(ask([one(3), one(15)], { files }).word).toBe('yes')
  })
  it('one change per page in 28 days; an unreadable page counts for all', () => {
    expect(ask([one(27, { pages: [CALENDAR] })]).word).toBe('too-often')
    expect(ask([one(28, { pages: [CALENDAR] })]).word).toBe('yes')
    expect(ask([one(20, { pages: [] })]).word).toBe('too-often')
    expect(ask([one(20, { pages: [], oldState: true })]).word).toBe('yes')
    expect(ask([one(20, { pages: [], lane: false })]).word).toBe('yes')
  })
  it('two that went wrong within 30 days stop it until the owner says yes again', () => {
    const two = [one(3, { mark: 'held' }), one(30, { mark: 'went-back' })]
    expect(ask(two).word).toBe('owner-first')
    // Also later, when both are long ago …
    expect(
      ask(
        two.map((old) => ({ ...old, at: old.at - 60 * DAY })),
        { since: '2026-10-01' }
      ).word
    ).toBe('owner-first')
    // … and until `since` is raised.
    expect(ask(two, { since: '2027-02-09' }).word).toBe('yes')
    expect(ask([one(3, { mark: 'held' }), one(34, { mark: 'held' })]).word).toBe('yes')
    // A release that never got a mark is not a good one.
    expect(ask([one(3, { mark: null }), one(5, { mark: null })]).word).toBe('owner-first')
    expect(ask([], { since: 'soon' }).word).toBe('owner-first')
  })
})

describe('words, hours and numbers', () => {
  it('only fixed words reach the log and the next room', () => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), 'lane-')), 'out')
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    say('yes', { out, extra: { pull: 12, sha: 'ab12', page: '$(id)', 'x y': '1', word: 'no' } })
    say('closed place: src/lib/credits/price.ts', { out })
    expect(log.mock.calls).toEqual([['lane: yes'], ['lane: unreadable']])
    log.mockRestore()
    expect(readFileSync(out, 'utf8')).toBe('word=yes\npull=12\nsha=ab12\nword=unreadable\n')
  })
  it('the switch is off unless it says dry or on', () => {
    for (const value of [undefined, '', 'off', 'ON', 'true', 'dry '])
      expect(modeOf(value)).toBe('off')
    expect([modeOf('dry'), modeOf('on')]).toEqual(['dry', 'on'])
  })
  it('the hours', () => {
    const at = (time: string) => new Date(`2027-01-05T${time}Z`)
    expect(
      [
        '05:59:59',
        '06:00:00',
        '08:19:59',
        '08:20:00',
        '10:44:59',
        '10:45:00',
        '11:59:59',
        '12:00:00',
      ].map((time) => isOpenHour(at(time)))
    ).toEqual([false, true, true, false, false, true, true, false])
    expect(untilOpenHour(at('12:00:00'))).toBe(18 * HOUR)
    expect(untilOpenHour(at('07:00:00'))).toBe(0)
  })
  it('numbers from the proof', () => {
    expect(readPages('0,1')).toEqual([0, 1])
    for (const bad of ['', '1,1', '99', '0;1', '-1', '0,1,', undefined, '16'])
      expect(readPages(bad)).toBe(null)
    expect(readKinds('0,1')).toEqual(['button', 'cut'])
    for (const bad of ['', '9', '0,0', 'cut', undefined]) expect(readKinds(bad)).toBe(null)
  })
  it('reads its own commits back', () => {
    const { title, text } = commitWords({
      number: 5,
      sha: 'a'.repeat(40),
      pages: [0, 1],
      kinds: ['button'],
      oldState: false,
    })
    expect(readLaneCommit(`${title}\n\n${text}`)).toEqual({ pages: [0, 1], oldState: false })
    expect(readLaneCommit('fix: something')).toBe(null)
    expect(readLaneCommit('fix\n\nLane-Release: x\nLane-Page: /gone')).toEqual({
      pages: [],
      oldState: false,
    })
  })
  it('the newest mark counts', () => {
    const mark = (description: string, hour: number) => ({
      context: 'release-watch',
      description,
      creator: { login: 'github-actions[bot]', type: 'Bot' },
      created_at: `2027-01-05T0${hour}:00:00Z`,
    })
    expect(markOf([mark('healthy', 1), mark('held', 2)])).toBe('held')
    expect(markOf([mark('fine', 3), mark('healthy', 2)])).toBe(null)
    expect(markOf({})).toBe(null)
  })
})

describe('the door of the site', () => {
  const answer =
    (text: string, status = 200) =>
    async () =>
      new Response(text, { status })
  const wait = async () => undefined
  it.each([
    ['open', answer('open'), true],
    ['closed', answer('closed'), false],
    ['another word', answer('opened'), false],
    ['a page', answer('<html>open</html>'), false],
    ['refused', answer('open', 403), false],
    [
      'no answer',
      async () => {
        throw new TypeError('fetch failed')
      },
      false,
    ],
  ])('%s', async (_, fetch, expected) => {
    expect(await doorIsOpen(['/'], { fetch: fetch as never, wait })).toBe(expected)
  })
  it('asks for every page, and no page is no door', async () => {
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return new Response('open\n')
    }
    expect(await doorIsOpen(['/', '/tarot/daily'], { fetch: fetch as never, wait })).toBe(true)
    expect(asked).toEqual([
      'https://destinypal.com/api/release-door?page=%2F',
      'https://destinypal.com/api/release-door?page=%2Ftarot%2Fdaily',
    ])
    expect(await doorIsOpen([], { wait })).toBe(false)
  })
})

describe('a whole day', () => {
  it('with seven pull requests ends in exactly one release', async () => {
    // Two days ago the lane released something on the calendar.
    const day = room('2027-01-03T06:30:00Z')
    const { box, door } = day
    const first = box.open(swap(CARD, '"/calender/how"', '"/calendar/how"'), { title: 'x' })
    // (Only its place in the history matters here, so it goes straight to room 3.)
    expect((await day.release(first, { kinds: ['link'] })).word).toBe('released')
    box.mark(box.main, 'healthy')

    const words: Record<string, string> = {}
    /** The three rooms one after the other, as the workflow does. */
    const through = async (
      name: string,
      pull: { number: number; sha: string },
      pages: number[]
    ) => {
      const verdict = await day.judge({ sha: pull.sha })
      words[name] = verdict.word
      if (verdict.word === 'yes')
        words[name] = (
          await day.release({ number: pull.number, sha: pull.sha, base: verdict.base }, { pages })
        ).word
    }
    const at = (time: string) => void (box.now = Date.parse(`2027-01-05T${time}:00Z`))

    at('00:40')
    await through('wrong hour', box.open(REPAIR), [HOME])
    at('05:40')
    await through('a stranger', box.open(REPAIR, { user: { id: 8, type: 'User' } }), [HOME])
    await through('credit code', box.open(swap('src/lib/credits/price.ts', '1', '0')), [HOME])
    const stale = box.open(REPAIR)

    // 05:50: the owner releases by hand; it is held at 06:05.
    at('05:50')
    const byHand = box.push((files) => void (files['docs/reference/pages.md'] = 'Two pages.\n'))
    await through('made before that', stale, [HOME])
    at('06:05')
    box.mark(byHand, 'held')
    await through('after a held release', box.open(REPAIR), [HOME])

    // 06:10: the old state is back and healthy.
    at('06:10')
    box.mark(
      box.push(
        (files) => void (files['docs/reference/pages.md'] = MAIN['docs/reference/pages.md'])
      ),
      'healthy'
    )
    await through('same page again', box.open(REPAIR), [CALENDAR])
    door.mockResolvedValueOnce(false)
    await through('closed door', box.open(REPAIR), [HOME])

    at('06:12')
    const good = box.open(REPAIR)
    await through('the good one', good, [HOME])
    box.mark(box.main, 'healthy')

    // A second good one the same day, on another page.
    at('07:30')
    await through('second release', box.open(swap(LOOK, '420px', '100%')), [5])

    expect(words).toEqual({
      'wrong hour': 'too-late',
      'a stranger': 'not-ours',
      'credit code': 'not-small',
      'made before that': 'not-newest',
      'after a held release': 'not-healthy',
      'same page again': 'too-often',
      'closed door': 'door-closed',
      'the good one': 'released',
      'second release': 'too-often',
    })
    const today = box.released.slice(1)
    expect(today).toHaveLength(1)
    expect(today[0].path).toBe(`/pulls/${good.number}/merge`)
    expect(today[0].body!.sha).toBe(good.sha)
  })
})
