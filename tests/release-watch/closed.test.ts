// @vitest-environment node
//
// Which releases a machine may take back: the last 39 ones replayed, and every kind of database step.
import { describe, expect, it } from 'vitest'
import { readNeverAlone } from '../../scripts/lane/check.mjs'
import { addsOnly, collect, neverBack, whyNotBack } from '../../scripts/release-watch/closed.mjs'
import { mayGoBack } from '../../scripts/release-watch/decide.mjs'
import history from './fixtures/releases.json'
import { sha, world } from './world'

type Jobs = Record<string, { add: string[]; drop: string[]; other: boolean }>

/** The timetable of each version, built up again from its changes. */
const settings = (() => {
  const out: Record<string, string> = {}
  let jobs: string[] = []
  for (const [name, step] of Object.entries(history.jobs as Jobs)) {
    jobs = [...jobs.filter((job) => !step.drop.includes(job)), ...step.add]
    const crons = jobs.map((job) => {
      const [path, ...schedule] = job.split(' ')
      return { path, schedule: schedule.join(' ') }
    })
    out[name] = JSON.stringify({ crons, rest: step.other })
  }
  return out
})()

/** Answers the two questions closed.mjs asks git, from the written-down release. */
const gitOf =
  (release: { files: string[]; before: string; after: string }) =>
  (...args: string[]) => {
    if (args[0] === 'diff')
      return release.files.flatMap((line) => line.split(/ (.*)/s).slice(0, 2)).join('\0')
    const [version, file] = args[1].split(/:(.*)/s)
    if (file === 'vercel.json') return settings[version === 'old' ? release.before : release.after]
    return (history.sql as Record<string, string>)[file]
  }

describe('the last 39 releases', () => {
  it.each(history.releases)('$release: may go back alone = $may', (release) => {
    expect(whyNotBack(gitOf(release), 'old', 'new').length === 0).toBe(release.may)
  })
  it('nine of them may, among them the one of 1 January', () => {
    expect(history.releases).toHaveLength(39)
    const may = history.releases.filter((one) => one.may).map((one) => one.release)
    expect(may).toHaveLength(9)
    expect(may).toContain('8878984d9')
  })
})

describe('the two lists', () => {
  // As everybody who asks "never alone?" reads it: both lists together.
  const both: RegExp[] = readNeverAlone()
  const neverAlone = (file: string) => both.some((place) => place.test(file))
  it('no line twice', () => {
    expect(new Set(both.map((one) => one.source)).size).toBe(both.length)
  })
  it.each([
    'src/lib/credits/creditService.ts',
    'src/lib/payments/reconcile.ts',
    'src/app/api/webhook/stripe/route.ts',
    'src/app/api/checkout/route.ts',
    'src/app/(legal)/terms/page.tsx',
    'src/app/policy/privacy/page.tsx',
    'src/lib/consent/store.ts',
    'src/components/consent/ConsentCard.tsx',
    'src/lib/safety/check.ts',
    'src/lib/saju/saju.ts',
    'src/lib/auth/authOptions.ts',
    'src/lib/Credits/other.ts',
  ])('%s is in both', (file) => {
    expect(neverBack(file)).toBe(true)
    expect(neverAlone(file)).toBe(true)
  })
  it.each([
    '.github/workflows/after-release.yml',
    '.claude/settings.json',
    'CLAUDE.md',
    'package.json',
    'src/proxy.ts',
    'src/app/api/tarot/route.ts',
    'src/lib/prompts/x.ts',
    'src/lib/sales/plan.ts',
    'src/lib/social/x.ts',
    'src/app/admin/page.tsx',
    'scripts/lane/check.mjs',
    'prisma/schema.prisma',
  ])('%s never goes live without a person', (file) => expect(neverAlone(file)).toBe(true))
  it.each(['src/components/tarot/Card.tsx', 'src/components/calendar/Month.module.css'])(
    '%s is in none',
    (file) => {
      expect(neverBack(file)).toBe(false)
      expect(neverAlone(file)).toBe(false)
    }
  )
})

describe('the timetable and the database', () => {
  const release =
    (after: string, files: string[] = []) =>
    (...args: string[]) => {
      if (args[0] === 'diff') return files.join('\0')
      return args[1].startsWith('old') ? '{"crons":[{"path":"/a","schedule":"1 1 * * *"}]}' : after
    }
  it.each([
    ['the same', '{"crons":[{"path":"/a","schedule":"1 1 * * *"}]}', true],
    [
      'one more job',
      '{"crons":[{"path":"/a","schedule":"1 1 * * *"},{"path":"/b","schedule":"2 2 * * *"}]}',
      true,
    ],
    ['another time', '{"crons":[{"path":"/a","schedule":"9 1 * * *"}]}', false],
    ['a job less', '{"crons":[]}', false],
    [
      'another setting',
      '{"crons":[{"path":"/a","schedule":"1 1 * * *"}],"regions":["icn1"]}',
      false,
    ],
  ])('%s', (_name, after, may) => {
    expect(whyNotBack(release(after), 'old', 'new').length === 0).toBe(may)
  })
  it.each([
    ['CREATE TABLE "A" ("id" TEXT NOT NULL);', true],
    [
      'ALTER TABLE "A" ADD COLUMN "b" TEXT, ADD COLUMN "c" NUMERIC(10, 2) NOT NULL DEFAULT 0;',
      true,
    ],
    ['CREATE UNIQUE INDEX "x" ON "A"("b");', false],
    ['ALTER TABLE "A" ADD COLUMN "b" TEXT NOT NULL;', false],
    ['ALTER TABLE "A" ADD COLUMN "b" TEXT, DROP COLUMN "c";', false],
    ['ALTER TABLE "A" ALTER COLUMN "b" SET NOT NULL;', false],
    ['-- only a note\nUPDATE "A" SET b = 1;', false],
    ['DROP TABLE "A";', false],
    ['DO $$ BEGIN x; END $$;', false],
  ])('%s', (sql, only) => expect(addsOnly(sql)).toBe(only))
})

describe('the facts for the rules', () => {
  const NOW = Date.parse('2027-01-05T10:00:00Z')
  const [older, held, dead, later] = ['a', 'b', 'c', 'd'].map(sha)
  const make = (marks: [string, string][]) => {
    const line = [older, held, dead, later].map((commit) => ({ commit, ready: NOW - 3_600_000 }))
    const made = world(line, { now: () => NOW })
    return Promise.all(marks.map(([commit, word]) => made.gh.setMark(commit, word))).then(
      () => made
    )
  }
  const git = (...args: string[]) => {
    if (args[0] === 'rev-list') {
      return args.at(-1)!.includes('..') ? `${later}\n` : `${held}\n${older}\n`
    }
    return args[0] === 'diff' ? '' : '{"crons":[]}'
  }
  const ask = async (marks: [string, string][]) => {
    const made = await make(marks)
    const facts = await collect({
      gh: made.gh,
      git,
      commit: dead,
      main: 'main',
      live: 'dead',
      since: NOW - 600_000,
      now: NOW,
    })
    return { facts, word: mayGoBack({ ...facts, olderNow: 'healthy' }) }
  }

  it('goes over a held version to the one visitors really had', async () => {
    const { facts, word } = await ask([
      [older, 'healthy'],
      [held, 'held'],
    ])
    expect(facts).toMatchObject({ older, olderMark: 'healthy', newest: true, closed: [] })
    expect(word).toBe('may-go-back')
  })
  it('the version before was never looked at: a person decides', async () => {
    expect((await ask([[older, 'healthy']])).word).toBe('ring')
    const blind: [string, string][] = [
      [older, 'healthy'],
      [held, 'not-checked'],
    ]
    expect((await ask(blind)).word).toBe('ring')
  })
  it('a later version that was looked at already, or a second time in a day: a person decides', async () => {
    const good: [string, string][] = [
      [older, 'healthy'],
      [held, 'held'],
    ]
    expect((await ask([...good, [later, 'healthy']])).word).toBe('ring')
    expect((await ask([...good, [dead, 'went-back']])).word).toBe('ring')
    // Also when the newest mark says something else by now.
    expect(
      (
        await ask([
          [older, 'went-back'],
          [older, 'false-alarm'],
          [held, 'held'],
        ])
      ).word
    ).toBe('ring')
  })
})
