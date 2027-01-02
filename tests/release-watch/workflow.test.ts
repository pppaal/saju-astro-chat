// @vitest-environment node
//
// The workflow file itself: every expression is understood, every word a job waits for is really handed
// over, and the key and the write rights are only where they belong.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { FILE, ROOT, condition, evaluate, readWorkflow } from './actions'

const text = readFileSync(FILE, 'utf8')
const flow = readWorkflow()
const jobs = Object.entries(flow.jobs)
const scriptOf = (run: string) => run.split(/\s+/)[1]
/** Every expression in the file, wherever it stands. */
const expressions = [
  ...[...text.matchAll(/\$\{\{([^]*?)\}\}/g)].map((match) => match[1]),
  ...jobs.flatMap(([, job]) => [job.if, ...job.steps.map((step) => step.if)]).filter(Boolean),
].map((one) => condition(one as string))
const functions = { always: () => true, cancelled: () => false }

describe('the file', () => {
  it('starts on main and by hand, and never for anybody else', () => {
    expect(flow.on.push).toEqual({ branches: ['main'] })
    expect(Object.keys(flow.on).sort()).toEqual(['push', 'workflow_dispatch'])
  })
  it('one release at a time, in order, and none is thrown away', () => {
    expect(flow.concurrency).toEqual({
      group: 'release-watch',
      'cancel-in-progress': false,
      queue: 'max',
    })
  })
  it('every expression is understood', () => {
    expect(expressions.length).toBeGreaterThan(60)
    for (const one of expressions) expect(() => evaluate(one, {}, functions)).not.toThrow()
  })
  it.each(jobs)('%s: everything it waits for exists and is handed over', (_name, job) => {
    const needs = [job.needs ?? []].flat()
    for (const [, name, output] of JSON.stringify(job).matchAll(
      /needs\.([\w-]+)\.outputs\.([\w-]+)/g
    )) {
      expect(needs).toContain(name)
      expect(Object.keys(flow.jobs[name].outputs ?? {})).toContain(output)
    }
    const ids = job.steps.map((step) => step.id).filter(Boolean)
    for (const [, id] of JSON.stringify(job).matchAll(/steps\.([\w-]+)\.outputs/g)) {
      expect(ids).toContain(id)
    }
    expect(job['timeout-minutes']).toBeGreaterThan(0)
  })
  it('every script is there, and no step puts text from outside into a shell line', () => {
    for (const [, job] of jobs) {
      for (const step of job.steps) {
        if (!step.run) continue
        expect(step.run).not.toContain('${{')
        expect(step.run.trim()).toMatch(/^node scripts\/release-watch\/[\w-]+\.mjs( [\w-]+)?$/)
        expect(existsSync(path.join(ROOT, scriptOf(step.run)))).toBe(true)
      }
    }
  })
  it('installs nothing and uses only the two known actions, like the other workflows', () => {
    const used = jobs.flatMap(([, job]) => job.steps.map((step) => step.uses).filter(Boolean))
    expect([...new Set(used)].sort()).toEqual(['actions/checkout@v4', 'actions/setup-node@v4'])
    expect(text).not.toMatch(/npm|npx|yarn|pnpm|playwright/)
  })
})

describe('the walk on a pull request', () => {
  const { steps } = readWorkflow(path.join(ROOT, '.github/workflows/e2e-browser.yml')).jobs.test
  const at = steps.findIndex((step) => step.run?.includes('release-watch'))

  it('looks at the finished build, once, and can stop the pull request', () => {
    expect(steps[at].run).toBe('node scripts/release-watch/look.mjs pages http://localhost:3000')
    expect(steps[at].if).toBe("matrix.browser == 'chromium'")
    expect(JSON.stringify(steps[at])).not.toMatch(/continue-on-error|secrets|token/i)
    const before = steps.slice(0, at).map((step) => step.run ?? '')
    expect(before).toContain('npm run build')
    expect(before).toContain('npm run test:e2e:wait')
  })
})

describe('the key and the rights', () => {
  it('the key is in one step at a time, only in jobs of its place, and never beside a browser', () => {
    for (const [name, job] of jobs) {
      const withKey = job.steps.filter((step) => JSON.stringify(step).includes('secrets.'))
      expect(Boolean(job.environment), name).toBe(withKey.length > 0)
      for (const step of withKey) {
        expect(['scripts/release-watch/vercel.mjs', 'scripts/release-watch/setup.mjs']).toContain(
          scriptOf(step.run!)
        )
      }
      expect(JSON.stringify({ ...job, steps: [] })).not.toContain('secrets.')
    }
    expect([...new Set(text.match(/secrets\.\w+/g))]).toEqual(['secrets.VERCEL_ROLLBACK_KEY'])
  })
  it('only reading, except for the few jobs that write something', () => {
    expect(Object.values(flow.permissions).every((right) => right === 'read')).toBe(true)
    const writes = jobs
      .map(([name, job]) => [
        name,
        Object.entries(job.permissions ?? {})
          .filter(([, right]) => right === 'write')
          .map(([what]) => what)
          .sort(),
      ])
      .filter(([, what]) => what.length > 0)
    expect(writes).toEqual([
      ['back', ['statuses']],
      ['back-again', ['statuses']],
      ['old-state', ['actions', 'contents']],
      ['end', ['pull-requests', 'statuses']],
    ])
    expect(flow.jobs['old-state'].environment).toBeUndefined()
  })
  it('a job that moves the live site or main does nothing on the answers of an earlier attempt', () => {
    const asks = jobs
      .filter(([, job]) => job.if?.includes('needs.arrive.outputs.attempt == github.run_attempt'))
      .map(([name]) => name)
    expect(asks).toEqual(['older', 'back', 'forward', 'back-again', 'old-state'])
    expect(flow.jobs.arrive.outputs?.attempt).toBe('${{ github.run_attempt }}')
  })
  it('the switch is read once, and every other job gets that answer', () => {
    const reads = jobs.filter(([, job]) => JSON.stringify(job).includes('vars.'))
    expect(reads.map(([name]) => name)).toEqual(['setup', 'arrive'])
    expect(JSON.stringify(flow.env)).not.toContain('vars.')
    for (const [name, job] of jobs) {
      const asks = job.steps.some((step) =>
        /(vercel|old-state)\.mjs|look\.mjs own/.test(step.run ?? '')
      )
      const given = job.env?.RELEASE_GUARD
      expect(given, name).toBe(
        asks
          ? '${{ needs.arrive.outputs.mode }}'
          : reads.some(([one]) => one === name)
            ? given
            : undefined
      )
    }
  })
  it('only the job that pushes keeps the way to push', () => {
    for (const [name, job] of jobs) {
      const checkout = job.steps.find((step) => step.uses?.startsWith('actions/checkout'))
      expect(checkout?.with?.['persist-credentials'] === false, name).toBe(name !== 'old-state')
    }
  })
  it('the set-up run starts only by hand and only with its own word', () => {
    const rule = condition(flow.jobs.setup.if!)
    const ask = (event_name: string, task?: string) =>
      evaluate(rule, { github: { event_name }, inputs: { task } }, functions)
    expect(ask('push')).toBe(false)
    expect(ask('workflow_dispatch')).toBe(false)
    expect(ask('workflow_dispatch', 'look')).toBe(false)
    expect(ask('workflow_dispatch', 'setup-on')).toBe(true)
  })
})

describe('the code', () => {
  const folder = path.join(ROOT, 'scripts/release-watch')
  const files = readdirSync(folder).filter((file) => file.endsWith('.mjs'))
  const code = (file: string) => readFileSync(path.join(folder, file), 'utf8')

  it('uses no package', () => {
    for (const file of files) {
      for (const [, from] of code(file).matchAll(/from '([^']+)'/g)) {
        expect(from).toMatch(/^(node:|\.\/[\w-]+\.mjs$)/)
      }
    }
  })
  it('prints in two places only: one fixed word, and the page list of a build on this machine', () => {
    const prints = files.flatMap((file) =>
      [
        ...code(file).matchAll(
          /console\.|process\.(stdout|stderr)|::(debug|notice|warning|error)/g
        ),
      ].map(() => file)
    )
    expect(prints).toEqual(['look.mjs', 'words.mjs'])
  })
  it('the key is read in one file', () => {
    const reads = files.filter((file) => code(file).includes('env.VERCEL_ROLLBACK_KEY'))
    expect(reads).toEqual(['vercel.mjs'])
  })
})
