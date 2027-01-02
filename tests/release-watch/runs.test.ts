// @vitest-environment node
//
// Whole runs: the real workflow file and the real scripts, started one after the other like GitHub would,
// in a made-up world with a clock that jumps. What counts at the end: which version visitors see, which
// mark each release has, what the owner read, and that the log holds nothing but fixed words.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { WORDS } from '../../scripts/release-watch/words.mjs'
import { runWorkflow } from './actions'
import { REASON, newState } from './fake.mjs'
import type { Release } from './world'

const root = mkdtempSync(path.join(tmpdir(), 'runs-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const KEY = 'the-key-nobody-may-print'
const PASS = 'the-pass-nobody-may-print'
const T = (time: string) => Date.parse(`2027-01-01T${time}Z`)
const MIN = 60_000
let count = 0

type Plan = Omit<Release, 'commit'> & { write?: Record<string, string> }

/** A real little repository with one commit per release, and the made-up world around it. */
function make(plans: Plan[], more: Record<string, unknown> = {}) {
  count += 1
  const cwd = path.join(root, `near-${count}`)
  const far = path.join(root, `far-${count}`)
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-C',
        cwd,
        '-c',
        'user.name=a',
        '-c',
        'user.email=a@b.c',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim()
  execFileSync('git', ['init', '--quiet', '--bare', far])
  execFileSync('git', ['init', '--quiet', cwd])
  git('remote', 'add', 'origin', far)
  let commit = ''
  const line = plans.map(({ write, ...plan }, n) => {
    if (plan.rebuild) return { ...plan, commit }
    const files = write ?? { 'src/components/a.ts': `version ${n}` }
    for (const [file, text] of Object.entries({
      ...(n ? {} : { 'vercel.json': '{}' }),
      ...files,
    })) {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true })
      writeFileSync(path.join(cwd, file), text)
    }
    git('add', '-A')
    git('commit', '--quiet', '-m', `release ${n}`)
    commit = git('rev-parse', 'HEAD')
    return { files: Object.keys(files), ...plan, commit }
  })
  git('push', '--quiet', 'origin', 'HEAD:refs/heads/main')
  git('fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main')
  const file = path.join(root, `world-${count}.json`)
  const state = newState({
    now: T('10:00:43'),
    wall: true,
    line,
    marks: { [line[0].commit]: [{ word: 'healthy', at: T('08:00:00') - 48 * 60 * MIN }] },
    passes: { [PASS]: { scope: 'automation-bypass', note: 'release-watch' } },
    ...more,
  })
  writeFileSync(file, JSON.stringify(state))
  const world = () => JSON.parse(readFileSync(file, 'utf8'))
  const logs: string[] = []
  return {
    line,
    git,
    world,
    logs,
    mark: (n: number) => world().marks[line[n].commit]?.[0]?.word ?? null,
    change: (work: (state: any) => void) => {
      const state = world()
      work(state)
      writeFileSync(file, JSON.stringify(state))
    },
    /** The text of one file on main as it is now, or null. */
    onMain: (name: string) => {
      const head = git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]
      git('fetch', '--quiet', 'origin')
      return git('ls-tree', '--name-only', head, name) ? git('show', `${head}:${name}`) : null
    },
    /** Requests that change something at the host. */
    changes: () =>
      world().asked.filter((one: any) => one.host === 'api.vercel.com' && one.method !== 'GET')
        .length,
    told: () =>
      Object.values(world().comments)
        .flat()
        .map((text: any) => text.split('\n')[0]),
    run: (n: number, how: Partial<Parameters<typeof runWorkflow>[1]> = {}) => {
      const done = runWorkflow(
        { file },
        {
          event: { name: 'push', sha: line[n]?.commit },
          guard: 'on',
          key: KEY,
          cwd,
          ...how,
        }
      )
      logs.push(done.log)
      // This holds for every run of every test here.
      for (const text of done.log.split('\n').filter(Boolean)) {
        const word = /^release-watch: ([a-z-]+)$/.exec(text)?.[1]
        expect(WORDS.has(word ?? ''), text).toBe(true)
      }
      for (const secret of [KEY, PASS, REASON, 'the-github-token', 'vercel.app']) {
        expect(done.log).not.toContain(secret)
      }
      return done
    },
  }
}
const day = (...plans: Plan[]) => [{ ready: 0, seen: true } as Plan, ...plans]
const held = { holds: true }

describe('only looking (no switch, no key)', () => {
  const look = { guard: undefined, key: undefined }

  it('two releases four minutes apart, as on 1 January: each gets its own mark', () => {
    // 10:04 and 10:08. The second one arrives while the first one is looked at.
    const made = make(day({ ready: T('10:04:05') }, { ready: T('10:08:25') }))
    const first = made.run(1, look)
    expect(first.results).toMatchObject({ arrive: 'success', own: 'skipped', switch: 'skipped' })
    expect([made.mark(1), made.mark(2)]).toEqual(['healthy', null])
    made.run(2, look)
    expect([made.mark(1), made.mark(2)]).toEqual(['healthy', 'healthy'])
    expect(made.told()).toEqual([])
    expect(made.changes()).toBe(0)
  })
  it('the first one dead, the second one the repair: nobody takes the blame of the other', () => {
    const made = make(day({ ready: T('10:04:05'), dead: {} }, { ready: T('10:08:25') }))
    const first = made.run(1, look)
    expect(first.red).toBe(true)
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가 안 되는데/)])
    made.run(2, look)
    expect([made.mark(1), made.mark(2)]).toEqual([null, 'healthy'])
    expect(made.told()).toHaveLength(1)
  })
  it('the second one is live before the first one was looked at: the first one gets no good mark', () => {
    const made = make(day({ ready: T('10:04:05') }, { ready: T('10:04:06') }))
    made.run(1, look)
    expect(made.mark(1)).toBe('not-checked')
    made.run(2, look)
    expect([made.mark(1), made.mark(2)]).toEqual(['not-checked', 'healthy'])
    expect(made.told()).toEqual([])
  })
  it('guard for half an hour: could not look, one sentence by day, never a healthy mark', () => {
    const made = make(day({ ready: T('10:04:05'), hidden: true }))
    const end = made.run(1, look)
    expect(end.red).toBe(false)
    expect(made.mark(1)).toBe('not-checked')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 이번 새 버전은/)])
  })
  it('did not arrive: one sentence; with a database step and a dead site it rings', () => {
    const quiet = make(day({ ready: null }))
    expect(quiet.run(1, look).results.live).toBe('skipped')
    expect(quiet.told()).toEqual([expect.stringMatching(/^@the-owner 이번 새 버전은/)])
    const loud = make(
      [
        { ready: 0, dead: {} },
        { ready: null, files: ['prisma/migrations/1_x/migration.sql'] },
      ].map((one) => ({ ...one, seen: one.ready === 0 }))
    )
    expect(loud.run(1, look).red).toBe(true)
    expect(loud.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가/)])
  })
  it('came to main without a pull request: red, and the release is looked at all the same', () => {
    const made = make(day({ ready: T('10:04:05'), pull: null }))
    const end = made.run(1, look)
    expect(end.log).toContain('other-door')
    expect(end.results.end).toBe('failure')
    expect(made.mark(1)).toBe('healthy')
  })
})

describe('dry', () => {
  it('says what it would do and changes nothing', () => {
    const good = make(day({ ready: T('10:04:05') }))
    expect(good.run(1, { guard: 'dry' }).outputs.switch.word).toBe('would-promote')
    expect(good.mark(1)).toBe('healthy')
    const bad = make(day({ ready: T('10:04:05'), dead: {} }))
    const end = bad.run(1, { guard: 'dry' })
    expect(end.outputs.switch.word).toBe('would-hold')
    expect(end.outputs.back.word).toBe('would-go-back')
    expect(end.outputs['old-state'].word).toBe('would-put-old-state-back')
    expect(bad.changes() + good.changes()).toBe(0)
    expect(bad.world()).toMatchObject({ live: 1, dispatched: [] })
  })
  it('without the key: one quiet word, and the look goes on', () => {
    for (const guard of ['dry', 'on']) {
      const made = make(day({ ready: T('10:04:05') }))
      const end = made.run(1, { guard, key: undefined })
      expect(end.red).toBe(false)
      expect([end.outputs.own.word, end.outputs.switch.word]).toEqual(['no-key', 'no-key'])
      expect(made.mark(1)).toBe('healthy')
      expect(made.changes()).toBe(0)
    }
  })
})

describe('on: a new version waits for the look', () => {
  it('healthy: goes live once, then looked at on the live site', () => {
    const made = make(day({ ready: T('10:04:05') }), held)
    const end = made.run(1)
    expect(end.red).toBe(false)
    expect(made.world().live).toBe(1)
    expect(made.changes()).toBe(1)
    expect(made.mark(1)).toBe('healthy')
    expect(made.told()).toEqual([])
  })
  it('dead: visitors never see it, main gets the old files back, and that is looked at too', () => {
    const made = make(day({ ready: T('10:04:05'), dead: {} }), held)
    const end = made.run(1)
    expect(end.red).toBe(false)
    expect(end.results.live).toBe('skipped')
    expect(made.world().live).toBe(0)
    expect(made.changes()).toBe(0)
    expect(made.mark(1)).toBe('held')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 새 버전이 검사에서 걸려서/)])
    const back = made.git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]
    expect(made.git('rev-parse', `${back}^{tree}`)).toBe(
      made.git('rev-parse', `${made.line[0].commit}^{tree}`)
    )
    expect(made.world().dispatched).toEqual([{ commit: back }])
  })
  it('dead for a moment: looked at again after ten minutes, live, marked as a false alarm', () => {
    const made = make(day({ ready: T('10:04:05'), dead: { until: T('10:10:00') } }), held)
    made.run(1)
    expect(made.world().live).toBe(1)
    expect(made.mark(1)).toBe('false-alarm')
    expect(made.told()).toEqual([])
  })
  it('nobody can look: it goes live after half an hour and says so', () => {
    const made = make(day({ ready: T('10:04:05'), hidden: true }), held)
    made.run(1)
    expect(made.world().live).toBe(1)
    expect(made.mark(1)).toBe('not-checked')
  })
  it('two releases four minutes apart, the first one dead: only the second one goes live', () => {
    const made = make(day({ ready: T('10:04:05'), dead: {} }, { ready: T('10:08:25') }), held)
    const first = made.run(1)
    expect(first.outputs['old-state'].word).toBe('main-moved')
    made.run(2)
    expect([made.mark(1), made.mark(2)]).toEqual(['held', 'healthy'])
    expect(made.world().live).toBe(2)
  })
  it('the look dies: nothing is held for ever', () => {
    const made = make(day({ ready: T('10:04:05') }), held)
    const end = made.run(1, { broken: { own: 'before' } })
    expect(end.results.own).toBe('failure')
    expect(made.world().live).toBe(1)
    expect(made.mark(1)).toBe('healthy')
  })
  it('the switch dies right after the host did it: the look goes on, and a second run changes nothing', () => {
    const made = make(day({ ready: T('10:04:05') }), held)
    made.run(1, { broken: { switch: 'after' } })
    expect(made.mark(1)).toBe('healthy')
    const again = made.run(1)
    expect(again.outputs.switch.word).toBe('already-live')
    expect(made.changes()).toBe(1)
  })
  it('the key is refused: the version waits, the run is red, one sentence', () => {
    const made = make(day({ ready: T('10:04:05') }), { ...held, read: 401 })
    const end = made.run(1)
    expect(end.outputs.switch.word).toBe('key-refused')
    expect(end.red).toBe(true)
    expect(made.world().live).toBe(0)
    expect(made.mark(1)).toBe('not-checked')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 이번 새 버전은/)])
  })
})

describe('on: going back', () => {
  const ready = T('10:04:05')
  it('dead on the live site and everywhere: older version, old files, one sentence with the time', () => {
    // Healthy at its own address first, then something goes wrong everywhere.
    const made = make(day({ ready, dead: { only: 'live' } }), held)
    const end = made.run(1)
    // At its own address it looks healthy, so it comes once more. Dead again: back for good.
    expect(end.outputs['live-again'].word).toBe('dead')
    expect(made.world().live).toBe(0)
    expect(made.mark(1)).toBe('went-back')
    expect(made.changes()).toBe(4)
    expect(made.told()).toEqual([
      expect.stringMatching(
        /^@the-owner 새 버전에서 버튼이 안 눌려서 오후 7시 \d+분에 전 버전으로/
      ),
    ])
    expect(made.world().dispatched).toHaveLength(1)
  })
  it('only one bad moment on the live site: the newer version comes again', () => {
    const made = make(day({ ready, dead: { only: 'live', until: T('10:12:00') } }), held)
    const end = made.run(1)
    expect(end.outputs.back.word).toBe('went-back')
    expect(made.world().live).toBe(1)
    expect(made.mark(1)).toBe('false-alarm')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 잘못 본 거였어요/)])
    expect(made.world().dispatched).toEqual([])
  })
  it('a closed place was changed: it changes nothing and rings', () => {
    const made = make(
      day({ ready, dead: { only: 'live' }, write: { 'src/lib/credits/x.ts': 'x' } }),
      held
    )
    const end = made.run(1)
    expect(end.outputs.older.may).toBe('ring')
    expect(end.results.back).toBe('skipped')
    expect(end.red).toBe(true)
    expect(made.world().live).toBe(1)
    expect(made.changes()).toBe(1)
    expect(made.mark(1)).toBeNull()
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가 안 되는데/)])
  })
  it('the older version is dead too: it does not go back to it', () => {
    const made = make(
      [{ ready: 0, seen: true, dead: {} } as Plan, { ready, dead: { only: 'live' } }],
      held
    )
    const end = made.run(1)
    expect(end.outputs.older).toMatchObject({ may: 'may-go-back', word: 'dead' })
    expect(end.outputs.back.word).toBe('ring')
    expect(made.world().live).toBe(1)
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가/)])
  })
  it('the older one cannot be seen and does not help: the newer one comes again, and it rings', () => {
    const made = make(
      [
        { ready: 0, seen: true, hidden: 'own', dead: { only: 'live' } } as Plan,
        { ready, dead: { only: 'live' } },
      ],
      held
    )
    const end = made.run(1)
    expect(end.outputs['live-back'].word).not.toBe('healthy')
    expect(end.outputs.forward.word).toBe('promoted')
    expect(made.world().live).toBe(1)
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가/)])
  })
  it('the plan of the host refuses both ways: it rings, and no third request', () => {
    const made = make(day({ ready, dead: { only: 'live' } }), {
      ...held,
      promote: [201, 402],
      rollback: [402],
    })
    const end = made.run(1)
    expect(end.outputs.back.word).toBe('plan-refused')
    expect(made.changes()).toBe(3)
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가/)])
  })
})

describe('on: what a busy week brings', () => {
  const ready = T('10:04:05')
  const DAY = 24 * 60 * MIN
  const marked = (made: ReturnType<typeof make>, n: number, word: string) =>
    made.change((state) => {
      state.marks[made.line[n].commit] = [{ word, at: state.now - 5 * DAY }]
    })

  it('live for five days and dead for a moment, looked at by hand: a person decides', () => {
    const made = make(day({ ready: ready - 5 * DAY, seen: true, dead: { only: 'live' } }), {
      ...held,
      live: 1,
    })
    marked(made, 1, 'healthy')
    const end = made.run(1, {
      event: { name: 'workflow_dispatch', sha: made.line[1].commit, inputs: { task: 'look' } },
    })
    expect(end.outputs.older.may).toBe('ring')
    expect(made.changes()).toBe(0)
    expect(made.world().live).toBe(1)
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가/)])
  })

  it.each(['/commits/\\w+/pulls', '/commits$', '/commits/\\w+$', '/compare/'])(
    'GitHub does not answer a side question (%s): the healthy version goes live all the same',
    (at) => {
      const made = make(day({ ready }), {
        ...held,
        faults: [{ at: `^GET /repos/o/r${at}`, status: 502, times: 3 }],
      })
      const end = made.run(1)
      expect(end.outputs.arrive.word).toBe('arrived')
      expect(made.world().live).toBe(1)
      expect(made.mark(1)).toBe('healthy')
      expect(end.log).not.toContain('other-door')
      expect(made.told()).toEqual([])
    }
  )
  it('the first job dies: one sentence, so that nobody waits for a version that waits', () => {
    const made = make(day({ ready }), held)
    const end = made.run(1, { broken: { arrive: 'before' } })
    expect(end.red).toBe(true)
    expect(made.mark(1)).toBe('not-checked')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 이번 새 버전은/)])
  })

  it('the host built the live version again: the new build goes live', () => {
    const made = make(day({ ready: ready - DAY, seen: true }, { ready, rebuild: true }), {
      ...held,
      live: 1,
    })
    marked(made, 1, 'healthy')
    const end = made.run(1)
    expect(end.outputs.switch.word).toBe('promoted')
    expect(made.world().live).toBe(2)
    expect(made.changes()).toBe(1)
    expect(made.mark(1)).toBe('healthy')
  })
  it('and when the new build is dead, it stays away and the version keeps its good mark', () => {
    const made = make(day({ ready: ready - DAY, seen: true }, { ready, rebuild: true, dead: {} }), {
      ...held,
      live: 1,
    })
    marked(made, 1, 'healthy')
    const end = made.run(1)
    expect(end.outputs.switch.word).toBe('held')
    expect(end.outputs['old-state'].word).toBe('same-already')
    expect(made.world().live).toBe(1)
    expect(made.changes()).toBe(0)
    expect(made.mark(1)).toBe('healthy')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner 새 버전이 검사에서 걸려서/)])
  })

  const step = { 'prisma/migrations/1_x/migration.sql': 'ALTER TABLE "A" DROP COLUMN "b";' }
  it('dead and held, but the database changed already: the older version is looked at', () => {
    const well = make(day({ ready, dead: {}, write: step }), held)
    const good = well.run(1)
    expect(good.outputs.live.word).toBe('healthy')
    expect(good.outputs['old-state'].word).toBe('closed-place')
    expect(well.mark(1)).toBe('held')
    expect(well.told()).toEqual([expect.stringMatching(/손님은 전 버전을 잘 쓰고 있어요. 다음/)])
    const broken = make(
      [{ ready: 0, seen: true, dead: { only: 'live' } } as Plan, { ready, dead: {}, write: step }],
      held
    )
    const bad = broken.run(1)
    expect(bad.red).toBe(true)
    expect(broken.changes()).toBe(0)
    expect(broken.mark(1)).toBe('held')
    expect(broken.told()).toEqual([expect.stringMatching(/^@the-owner 지금 사이트가 안 되는데/)])
  })

  it('work that was never built lies below the held version: main keeps it, and the owner hears it', () => {
    const made = make(
      day(
        { ready: null, write: { 'src/lib/a.ts': 'work nobody has seen' } },
        { ready: T('10:08:00'), dead: {} }
      ),
      held
    )
    const end = made.run(2)
    expect(end.outputs['old-state'].word).toBe('closed-place')
    expect(made.onMain('src/lib/a.ts')).toBe('work nobody has seen')
    expect(made.told()).toEqual([expect.stringMatching(/다음 버전을 올리기 전에 클로드에게/)])
  })
  it('a second version on top of an old state that was put back can be put back too', () => {
    const made = make(
      day(
        { ready, dead: {} },
        { ready, robot: true, write: { 'src/components/a.ts': 'version 0' } },
        { ready: T('10:08:00'), dead: {} }
      ),
      held
    )
    made.change((state) => (state.marks[made.line[1].commit] = [{ word: 'held', at: 1 }]))
    expect(made.run(3).outputs['old-state'].word).toBe('old-state-back')
    expect(made.onMain('src/components/a.ts')).toBe('version 0')
  })

  it('going back failed, and two days later somebody presses "Re-run failed jobs": nothing moves', () => {
    const made = make(day({ ready, dead: { only: 'live', until: T('11:00:00') } }), {
      ...held,
      promote: [201, 503],
    })
    const first = made.run(1)
    expect(first.results.back).toBe('failure')
    const asked = made.changes()
    made.change((state) => (state.now += 2 * DAY))
    const second = made.run(1, { again: { run: first, from: 'back' } })
    expect(second.results.back).toBe('skipped')
    expect(made.changes()).toBe(asked)
    expect(made.world().live).toBe(1)
    // "Re-run all jobs" asks everything anew, and that is allowed.
    expect(made.run(1, { again: { run: first, from: 'arrive' } }).red).toBe(false)
    expect(made.mark(1)).toBe('healthy')
  })

  it("yesterday's run of a healthy version started again: its good mark stays", () => {
    const made = make(
      day({ ready: ready - 2 * DAY, seen: true }, { ready: ready - DAY, seen: true }),
      { ...held, live: 2 }
    )
    marked(made, 1, 'healthy')
    made.run(1)
    expect(made.mark(1)).toBe('healthy')
    expect(made.changes()).toBe(0)
  })
  it('going back did not help: the version that is live again is not marked as taken back', () => {
    const made = make(
      [
        { ready: 0, seen: true, hidden: 'own', dead: { only: 'live' } } as Plan,
        { ready, dead: { only: 'live' } },
      ],
      held
    )
    made.run(1)
    expect(made.world().live).toBe(1)
    expect(made.mark(1)).toBe('not-checked')
  })
  it('versions wait, and nobody is there to let them go: red, and the sentence says what to do', () => {
    const made = make(day({ ready }), held)
    const end = made.run(1, { guard: undefined, key: undefined })
    expect(end.red).toBe(true)
    expect(end.outputs.live.word).toBe('waiting')
    expect(made.told()).toEqual([expect.stringMatching(/^@the-owner .*setup-off/)])
  })
  it('somebody stops the run before the switch: nothing moves, and the owner hears it', () => {
    const made = make(day({ ready }), held)
    made.run(1, { cancelAt: 'switch' })
    expect(made.changes()).toBe(0)
    expect(made.mark(1)).toBe('not-checked')
    expect(made.told()).toHaveLength(1)
  })
  it("the lane merged on top of something nobody had looked at: like a stranger's release", () => {
    const lane = { head: { ref: 'claude/repair-x' }, merged_by: { login: 'github-actions[bot]' } }
    const trees = (tree: string) => ({
      pull: { ...lane, head: { ...lane.head, sha: 'e'.repeat(40) } },
      tree: 'what-was-judged',
      heads: { ['e'.repeat(40)]: tree },
    })
    const good = make(day({ ready, ...trees('what-was-judged') }), held)
    expect(good.run(1).log).not.toContain('other-door')
    const mixed = make(day({ ready, ...trees('something-else') }), held)
    expect(mixed.run(1).log).toContain('other-door')
    expect(mixed.told()).toEqual([expect.stringMatching(/^@the-owner 새 버전이 정해진 길/)])
    expect(mixed.mark(1)).toBe('healthy')
  })
})

describe('the set-up run', () => {
  const byHand = (task: string, sha = '') => ({
    event: { name: 'workflow_dispatch' as const, sha, inputs: { task } },
  })
  it('changes the two settings, and the reverse sets both back', () => {
    const made = make(day(), { passes: {} })
    const on = made.run(0, byHand('setup-on'))
    expect(on.results).toMatchObject({ setup: 'success', arrive: 'skipped', end: 'skipped' })
    expect(made.world()).toMatchObject({ holds: true })
    expect(Object.keys(made.world().passes)).toHaveLength(1)
    made.run(0, { ...byHand('setup-off'), guard: undefined })
    expect(made.world()).toMatchObject({ holds: false, passes: {} })
  })
  it('the practice: both ways at the host, no mark, no message, main untouched', () => {
    const made = make(day({ ready: 0, seen: true }), { live: 1, holds: false })
    made.change((world) => {
      world.marks[made.line[1].commit] = [{ word: 'healthy', at: 0 }]
    })
    const head = made.git('ls-remote', 'origin', 'refs/heads/main')
    const practice = () =>
      made.run(1, { ...byHand('setup-practice', made.line[1].commit), guard: 'dry' })
    expect(practice().results).toMatchObject({ setup: 'success', arrive: 'skipped' })
    expect(made.changes()).toBe(2)
    expect(made.world().live).toBe(1)
    expect([made.mark(1), made.told()]).toEqual(['healthy', []])
    expect(made.git('ls-remote', 'origin', 'refs/heads/main')).toBe(head)
  })
  it('the practice waits for two versions that nothing closed lies between', () => {
    const write = { 'src/lib/credits/a.ts': 'x' }
    const made = make(day({ ready: 0, seen: true, write }), { live: 1, holds: false })
    made.change((world) => {
      world.marks[made.line[1].commit] = [{ word: 'healthy', at: 0 }]
    })
    const run = made.run(1, { ...byHand('setup-practice', made.line[1].commit), guard: 'dry' })
    expect(run.results.setup).toBe('failure')
    expect(run.log).toContain('closed-place')
    expect(made.changes()).toBe(0)
  })
})
