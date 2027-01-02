// A small GitHub Actions for one workflow file: reads the real file, works out every expression in it, and
// starts the real scripts in the right order. It knows only what after-release.yml uses, and everything it
// does not know is an error, so the file cannot drift away from what is tested here.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'

export type Step = {
  id?: string
  name?: string
  if?: string
  uses?: string
  with?: Record<string, unknown>
  run?: string
  env?: Record<string, string>
}
export type Job = {
  needs?: string | string[]
  if?: string
  'runs-on': string
  'timeout-minutes': number
  environment?: string
  permissions?: Record<string, string>
  outputs?: Record<string, string>
  env?: Record<string, string>
  steps: Step[]
}
export type Workflow = {
  on: Record<string, any>
  concurrency: Record<string, unknown>
  permissions: Record<string, string>
  env: Record<string, string>
  jobs: Record<string, Job>
}

export const ROOT = process.cwd()
export const FILE = path.join(ROOT, '.github/workflows/after-release.yml')
export const readWorkflow = (file = FILE) => load(readFileSync(file, 'utf8')) as Workflow

type Value = string | number | boolean | null | Record<string, unknown>
type Context = Record<string, unknown>

const NAMES = ['github', 'inputs', 'vars', 'secrets', 'needs', 'steps']
const truth = (value: unknown) =>
  !(value === '' || value === null || value === undefined || value === false || value === 0)

/** GitHub compares loosely: nothing equals the empty text, and letters may be large or small. */
function same(a: unknown, b: unknown) {
  const plain = (value: unknown) => value ?? ''
  const [left, right] = [plain(a), plain(b)]
  if (typeof left === 'string' && typeof right === 'string') {
    return left.toLowerCase() === right.toLowerCase()
  }
  return typeof left === typeof right ? left === right : Number(left) === Number(right)
}

/** Works out one expression. Throws on everything it does not understand, also on an unknown name. */
export function evaluate(
  text: string,
  context: Context,
  functions: Record<string, () => boolean> = {}
): Value {
  const signs = text.match(/'(?:[^']|'')*'|&&|\|\||==|!=|[()!,.]|[A-Za-z_][\w-]*|\d+|\S/g) ?? []
  let at = 0
  const take = (sign?: string) => {
    const next = signs[at]
    if (next === undefined || (sign && next !== sign))
      throw new Error(`expected ${sign ?? 'more'} in: ${text}`)
    at += 1
    return next
  }
  const list = (): unknown[] => {
    const all: unknown[] = []
    take('(')
    while (signs[at] !== ')') {
      all.push(or())
      if (signs[at] !== ')') take(',')
    }
    take(')')
    return all
  }
  function one(): unknown {
    const sign = take()
    if (sign === '(') {
      const inside = or()
      take(')')
      return inside
    }
    if (sign === '!') return !truth(one())
    if (sign.startsWith("'")) return sign.slice(1, -1).replaceAll("''", "'")
    if (/^\d+$/.test(sign)) return Number(sign)
    if (sign === 'true' || sign === 'false') return sign === 'true'
    if (!/^[A-Za-z_]/.test(sign)) throw new Error(`what is ${sign} in: ${text}`)
    if (signs[at] === '(') {
      const given = list()
      if (sign === 'startsWith') return String(given[0] ?? '').startsWith(String(given[1]))
      if (functions[sign]) return functions[sign]()
      throw new Error(`unknown function ${sign}`)
    }
    if (!NAMES.includes(sign)) throw new Error(`unknown name ${sign}`)
    let value: unknown = context[sign]
    while (signs[at] === '.') {
      take('.')
      const key = take()
      value = (value as Record<string, unknown> | undefined)?.[key]
    }
    return value
  }
  function equal(): unknown {
    let left = one()
    while (signs[at] === '==' || signs[at] === '!=') {
      const yes = take() === '=='
      left = same(left, one()) === yes
    }
    return left
  }
  function and(): unknown {
    let left = equal()
    while (signs[at] === '&&') {
      take()
      const right = equal()
      left = truth(left) ? right : left
    }
    return left
  }
  function or(): unknown {
    let left = and()
    while (signs[at] === '||') {
      take()
      const right = and()
      left = truth(left) ? left : right
    }
    return left
  }
  const value = or()
  if (at !== signs.length) throw new Error(`something is left over in: ${text}`)
  return (value ?? '') as Value
}

const WHOLE = /^\s*\$\{\{([^]*)\}\}\s*$/
/** A text with expressions in it, as GitHub would hand it over. */
export const fill = (text: unknown, context: Context, functions = {}) =>
  String(text ?? '').replace(/\$\{\{([^]*?)\}\}/g, (_all, inside) =>
    String(evaluate(inside, context, functions))
  )
export const condition = (text: string) => WHOLE.exec(text)?.[1] ?? text

type Event = { name: 'push' | 'workflow_dispatch'; sha: string; inputs?: Record<string, string> }
export type Run = {
  /** success, failure or skipped, per job. */
  results: Record<string, string>
  outputs: Record<string, Record<string, string>>
  /** Everything every script printed, also on the second channel. */
  log: string
  red: boolean
}

/** One whole run of the workflow in this made-up world. */
export function runWorkflow(
  world: { file: string },
  {
    event,
    guard,
    key,
    cwd,
    broken = {},
    again,
    cancelAt,
  }: {
    event: Event
    guard?: string
    key?: string
    cwd: string
    /** Jobs that die: before their script runs, or right after it and before their word is out. */
    broken?: Record<string, 'before' | 'after'>
    /** "Re-run failed jobs": the run before, and the first job that is started anew. */
    again?: { run: Run; from: string }
    /** Somebody stops the run when this job is about to start. */
    cancelAt?: string
  }
): Run {
  const workflow = readWorkflow()
  const results: Run['results'] = {}
  const outputs: Run['outputs'] = {}
  let log = ''
  let cancelled = false
  const github = {
    event_name: event.name,
    sha: event.sha,
    run_attempt: again ? '2' : '1',
    token: 'the-github-token',
    repository_owner: 'the-owner',
    event: { repository: { fork: false } },
  }
  const anew = new Set<string>()
  for (const [name, job] of Object.entries(workflow.jobs)) {
    const needs = [job.needs ?? []].flat()
    for (const one of needs) if (!(one in results)) throw new Error(`${name} comes before ${one}`)
    // GitHub starts the failed job and everything behind it again, and keeps the words of the others.
    if (again && name !== again.from && !needs.some((one) => anew.has(one))) {
      results[name] = again.run.results[name]
      outputs[name] = again.run.outputs[name]
      continue
    }
    anew.add(name)
    cancelled ||= name === cancelAt
    const context: Context = {
      github,
      inputs: event.inputs ?? {},
      vars: guard === undefined ? {} : { RELEASE_GUARD: guard },
      // A job sees the key only when it names the place where the key lives.
      secrets: job.environment === 'site-heal' && key ? { VERCEL_ROLLBACK_KEY: key } : {},
      needs: Object.fromEntries(
        needs.map((one) => [one, { result: results[one], outputs: outputs[one] }])
      ),
    }
    const good = needs.every((one) => results[one] === 'success')
    const rule = condition(job.if ?? 'success()')
    const asksItself = /\b(always|cancelled|failure|success)\(/.test(rule)
    const wants = evaluate(rule, context, {
      always: () => true,
      cancelled: () => cancelled,
      success: () => good && !cancelled,
    })
    outputs[name] = {}
    if (!truth(wants) || (!asksItself && !good)) {
      results[name] = 'skipped'
      continue
    }
    const temp = mkdtempSync(path.join(tmpdir(), 'job-'))
    const steps: Record<string, { outputs: Record<string, string> }> = {}
    results[name] = 'success'
    for (const step of job.steps) {
      if (!step.run || results[name] === 'failure') continue
      const inside = { ...context, steps }
      if (step.if && !truth(evaluate(condition(step.if), inside))) continue
      const [program, script, ...rest] = fill(step.run, inside).trim().split(/\s+/)
      if (program !== 'node') throw new Error(`this workflow starts only node, not ${program}`)
      const out = path.join(temp, 'output')
      writeFileSync(out, '')
      const env = Object.fromEntries(
        Object.entries({ ...workflow.env, ...job.env, ...step.env }).map(([one, text]) => [
          one,
          fill(text, inside),
        ])
      )
      if (broken[name] !== 'before') {
        const done = spawnSync(
          process.execPath,
          [
            '--no-warnings',
            '--import',
            pathToFileURL(path.join(ROOT, 'tests/release-watch/preload.mjs')).href,
            path.join(ROOT, script),
            ...rest,
          ],
          {
            cwd,
            encoding: 'utf8',
            env: {
              ...env,
              PATH: process.env.PATH,
              HOME: temp,
              RUNNER_TEMP: temp,
              GITHUB_REPOSITORY: 'o/r',
              GITHUB_OUTPUT: out,
              FAKE_WORLD: world.file,
            } as unknown as NodeJS.ProcessEnv,
          }
        )
        log += done.stdout + done.stderr
        if (done.status !== 0) results[name] = 'failure'
      }
      if (broken[name]) {
        results[name] = 'failure'
        continue
      }
      if (step.id) {
        const lines = readFileSync(out, 'utf8').split('\n').filter(Boolean)
        steps[step.id] = {
          outputs: Object.fromEntries(lines.map((line) => line.split(/=(.*)/s).slice(0, 2))),
        }
      }
    }
    for (const [one, text] of Object.entries(job.outputs ?? {})) {
      outputs[name][one] = fill(text, { ...context, steps })
    }
    rmSync(temp, { recursive: true, force: true })
  }
  return { results, outputs, log, red: Object.values(results).includes('failure') }
}
