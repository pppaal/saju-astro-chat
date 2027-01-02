// @vitest-environment node
//
// The workflow of the lane: who can start it, what every room may do, and that nothing a pull request can
// write ever reaches a shell line.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { condition, evaluate, readWorkflow, ROOT } from '../release-watch/actions'

const FILE = path.join(ROOT, '.github/workflows/lane.yml')
const text = readFileSync(FILE, 'utf8')
const flow = readWorkflow(FILE)
const jobs = Object.entries(flow.jobs)
const source = (name: string) => readFileSync(path.join(ROOT, 'scripts/lane', name), 'utf8')

const MAIN = 'refs/heads/main'
const afterChecks = (more: object = {}) => ({
  event: 'pull_request',
  head_sha: 'a'.repeat(40),
  head_branch: 'claude/repair-next-button',
  head_repository: { full_name: 'us/site' },
  ...more,
})

/** Which jobs GitHub would start, given the words the earlier ones handed over. */
function started({
  lane,
  event = 'workflow_run',
  ref = MAIN,
  run = afterChecks(),
  judge = 'yes',
  prove = 'yes',
  cancelled = false,
}: {
  lane?: string
  event?: string
  ref?: string
  run?: object
  judge?: string
  prove?: string
  cancelled?: boolean
}) {
  const github = { ref, event_name: event, repository: 'us/site', event: { workflow_run: run } }
  const needs: Record<string, { outputs: object }> = {}
  const words: Record<string, string> = { judge, prove }
  const went: string[] = []
  for (const [name, job] of jobs) {
    const before = [job.needs ?? []].flat()
    const rule = condition(job.if!)
    const fine = rule.includes('cancelled()') || before.every((one) => went.includes(one))
    const context = { github, inputs: { pull: '7' }, vars: { LANE: lane }, needs }
    if (fine && evaluate(rule, context, { cancelled: () => cancelled })) {
      went.push(name)
      needs[name] = { outputs: { word: words[name] ?? '' } }
    }
  }
  return went
}

describe('who can start the lane', () => {
  it('starts after the checks of a pull request or by hand, never with the rights of its author', () => {
    expect(Object.keys(flow.on).sort()).toEqual(['workflow_dispatch', 'workflow_run'])
    expect(flow.on.workflow_run).toEqual({ workflows: ['PR Checks'], types: ['completed'] })
    expect(readWorkflow(path.join(ROOT, '.github/workflows/pr-checks.yml'))).toHaveProperty(
      'name',
      'PR Checks'
    )
  })

  it.each([undefined, '', 'off', 'yes', 'true', '1'])('LANE %s: nothing starts', (lane) => {
    expect(started({ lane })).toEqual([])
    expect(started({ lane, event: 'workflow_dispatch', run: undefined })).toEqual([])
  })

  it('dry never reaches the job that can release, on never the other one', () => {
    expect(started({ lane: 'dry' })).toEqual(['judge', 'prove', 'would-release'])
    expect(started({ lane: 'on' })).toEqual(['judge', 'prove', 'release'])
  })

  it('by hand the same way', () => {
    expect(started({ lane: 'on', event: 'workflow_dispatch', run: undefined })).toEqual([
      'judge',
      'prove',
      'release',
    ])
  })

  it.each([
    ['a push', afterChecks({ event: 'push' })],
    ['a copy of the repository', afterChecks({ head_repository: { full_name: 'else/site' } })],
    ['another branch', afterChecks({ head_branch: 'claude/new-page' })],
    ['nothing', {}],
  ])('the checks of %s start nothing', (_name, run) => {
    expect(started({ lane: 'on', run })).toEqual([])
  })

  it('another branch than main starts nothing', () => {
    expect(started({ lane: 'on', event: 'workflow_dispatch', ref: 'refs/heads/else' })).toEqual([])
  })

  it('only a clear yes opens the next room', () => {
    for (const judge of ['not-small', 'checks-red', 'unreadable', '', 'again', 'no-pull'])
      expect(started({ lane: 'dry', judge })).toEqual(['judge'])
    expect(started({ lane: 'on', judge: 'again' })).toEqual(['judge', 'again'])
    for (const prove of ['not-proven', 'unreadable', ''])
      expect(started({ lane: 'on', prove })).toEqual(['judge', 'prove'])
    expect(started({ lane: 'on', judge: 'old-state' })).toEqual(['judge', 'release'])
    expect(started({ lane: 'on', cancelled: true })).toEqual(['judge', 'prove'])
  })
})

describe('the rights', () => {
  it('nobody has any that are not written at the room itself', () => {
    expect(flow.permissions).toEqual({})
    const rights = Object.fromEntries(jobs.map(([name, job]) => [name, job.permissions]))
    const read = {
      actions: 'read',
      checks: 'read',
      contents: 'read',
      'pull-requests': 'read',
      statuses: 'read',
    }
    expect(rights).toEqual({
      judge: read,
      again: { actions: 'write', contents: 'read' },
      prove: {},
      'would-release': read,
      release: {
        actions: 'write',
        checks: 'read',
        contents: 'write',
        'pull-requests': 'write',
        statuses: 'read',
      },
    })
  })

  it('no secret, no cache, no way to push', () => {
    expect(text).not.toMatch(/secrets|cache|pull_request_target|inherit/)
    for (const [name, job] of jobs)
      for (const step of job.steps)
        if (step.uses?.startsWith('actions/checkout'))
          expect(step.with, name).toEqual({ 'persist-credentials': false })
  })

  it('room 2 gets no key at all, and only there the code of the branch is started', () => {
    expect(JSON.stringify(flow.jobs.prove)).not.toMatch(/token|actions\/checkout/i)
    for (const name of ['judge', 'again', 'would-release', 'release'])
      expect(JSON.stringify(flow.jobs[name]), name).not.toMatch(
        /git (fetch|checkout)|prove\.mjs|walk\.mjs|npm ci(?! --ignore-scripts)|"ref":/
      )
  })
})

describe('what a step is told', () => {
  const steps = jobs.flatMap(([, job]) => job.steps)

  it('no expression inside a shell line', () => {
    for (const { run } of steps) expect(run ?? '').not.toContain('${{')
  })

  it('every program is there', () => {
    const programs = steps.flatMap(({ run }) => /^node (\S+)$/.exec(run?.trim() ?? '')?.[1] ?? [])
    expect(programs).toEqual(
      ['judge', 'again', 'prove', 'merge', 'merge'].map((name) => `scripts/lane/${name}.mjs`)
    )
    for (const program of programs) expect(existsSync(path.join(ROOT, program))).toBe(true)
  })

  it('only numbers and fixed words of ours are handed over', () => {
    const given = steps.flatMap((step) => Object.values(step.env ?? {}))
    const expressions = new Set(given.filter((value) => String(value).includes('${{')))
    expect([...expressions].sort()).toEqual(
      [
        '${{ github.event.workflow_run.head_sha }}',
        '${{ github.token }}',
        '${{ inputs.pull }}',
        '${{ vars.LANE }}',
        ...['base', 'pull', 'runs', 'sha', 'word'].map(
          (one) => `\${{ needs.judge.outputs.${one} }}`
        ),
        ...['kinds', 'pages'].map((one) => `\${{ needs.prove.outputs.${one} }}`),
      ].sort()
    )
  })

  it('title, branch and texts are never printed by a program either', () => {
    for (const name of ['judge', 'again', 'prove', 'merge', 'github', 'rules'])
      for (const [line] of source(`${name}.mjs`).matchAll(/console\.\w+\(.*/g))
        expect(line, name).toMatch(/^console\.log\(`lane: (\$\{safe\}|step .*)`\)/)
  })

  it('everything that is waited for is handed over', () => {
    for (const [, job] of jobs)
      for (const [, name, output] of JSON.stringify(job).matchAll(
        /needs\.([\w-]+)\.outputs\.([\w-]+)/g
      )) {
        expect([job.needs].flat()).toContain(name)
        expect(Object.keys(flow.jobs[name].outputs ?? {})).toContain(output)
      }
  })

  it('a room can wait as long as its program does, and GitHub allows it', () => {
    for (const [name, job] of jobs) expect(job['timeout-minutes'], name).toBeLessThanOrEqual(360)
    expect(flow.jobs.judge['timeout-minutes']).toBeGreaterThan(90)
    expect(flow.jobs.release['timeout-minutes']).toBeGreaterThan(5 * 60)
  })
})
