// Compares versions of the counselor (COUNSELOR_VARIANT) on made-up situations. See README.md in this folder.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { COUNSELOR_VARIANTS } from '../../src/lib/config/counselorVariant'
import { resolveLlmPolicy } from '../../src/lib/config/llm-policy'
import { worstUsdOf } from './api'
import { joinChoices, makePairs, readingPage, type Choice, type Key, type Talk } from './blind'
import { refusePaid, versionEnv, type EvalJob, type TurnRecord } from './job'
import { planCalls, sumUsd, worstPlanUsd, type Guess } from './plan'
import { blocks, numbers, readingResult } from './report'
import { birthLine, readScenarios } from './scenarios'
import type { ApiBody } from './tokens'

const root = path.resolve(__dirname, '../..')
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    scenarios: { type: 'string' },
    out: { type: 'string' },
    versions: { type: 'string', default: 'a,a-plus,e1' },
    only: { type: 'string' },
    paid: { type: 'boolean', default: false },
    'max-usd': { type: 'string' },
    compare: { type: 'string', default: 'a:a-plus,a:e1,a-plus:e1' },
    seed: { type: 'string', default: 'one' },
    choices: { type: 'string' },
  },
})

class Refused extends Error {}
const need = (name: 'scenarios' | 'out' | 'choices') => {
  const value = values[name]
  if (!value) throw new Refused(`--${name} is missing`)
  return path.resolve(value)
}
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const readJson = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T
const versions = values.versions.split(',').map((v) => v.trim())

/** Answer length and thinking are guesses until real answers exist: see "expected" and "long" in README.md. */
const EXPECTED: Guess = { outputTokens: 5_500, earlierAnswerTokens: 3_000, secondsPerCall: 100 }
const LONG: Guess = { ...EXPECTED, outputTokens: 8_000 }

/** Answers of two states of the code never land in one folder. */
function sameCode(folder: string): { dirty: boolean } {
  const state = {
    commit: git('rev-parse', 'HEAD'),
    dirty: !!git('status', '--porcelain', '--', 'src', 'scripts/counselor-eval'),
  }
  const file = path.join(folder, 'run.json')
  if (existsSync(file)) {
    const old = readJson<typeof state>(file)
    if (old.commit !== state.commit || old.dirty || state.dirty)
      throw new Refused(`${folder} holds a run of other code; name a new --out folder`)
  } else {
    mkdirSync(folder, { recursive: true })
    writeFileSync(file, JSON.stringify(state))
  }
  return state
}

/** One fresh process per version. */
function runVersion(job: EvalJob): void {
  const done = spawnSync(
    path.join(root, 'node_modules/.bin/vitest'),
    ['run', '--config', 'scripts/counselor-eval/vitest.config.mts'],
    { cwd: root, env: versionEnv(job, process.env) as NodeJS.ProcessEnv, stdio: 'inherit' }
  )
  if (done.status !== 0)
    throw new Refused(
      `${job.version} stopped, the reason is above; ${job.paid ? 'the same command goes on from here' : 'mend it and start with a new --out folder'}`
    )
}

const recordsOf = (folder: string): Record<string, TurnRecord[]> =>
  Object.fromEntries(
    versions
      .filter((v) => existsSync(path.join(folder, v)))
      .map((v) => [
        v,
        readdirSync(path.join(folder, v))
          .filter((f) => /\.t\d+\.json$/.test(f))
          .map((f) => readJson<TurnRecord>(path.join(folder, v, f))),
      ])
  )

function run(): void {
  const scenarios = need('scenarios')
  const out = need('out')
  const bad = versions.find((v) => !(COUNSELOR_VARIANTS as readonly string[]).includes(v))
  if (bad) throw new Refused(`there is no version ${bad}`)
  const talks = readScenarios(scenarios, values.only)
  const free = path.join(out, 'free')
  const { dirty } = sameCode(free)
  const maxUsd = Number(values['max-usd'])
  const allowPaid = (expectedUsd: number, reserveUsd: number) => {
    const plan = { maxUsd, expectedUsd, reserveUsd, dirty }
    const why = values.paid && refusePaid(plan, process.env)
    if (why) throw new Refused(why)
  }
  allowPaid(0, 0)
  for (const version of versions) runVersion({ version, scenarios, only: values.only, out: free })

  const bodies = (v: string) =>
    talks.flatMap((s) =>
      s.turns
        .map((t) => path.join(free, v, `${s.id}.t${t.n}.request.json`))
        .filter((f) => existsSync(f))
        .map((f) => readJson<ApiBody>(f))
    )
  const all = Object.fromEntries(versions.map((v) => [v, bodies(v)]))
  const more = resolveLlmPolicy('counselor.realtime').maxContinuations
  const cost = versions.map((v) => ({
    version: v,
    calls: all[v].length,
    expected: sumUsd(planCalls(all[v], EXPECTED)),
    long: sumUsd(planCalls(all[v], LONG)),
    worst: worstPlanUsd(all[v], more),
  }))
  const expectedUsd = cost.reduce((sum, c) => sum + c.expected, 0)
  const records = recordsOf(free)
  const costs = cost.map(
    (c) =>
      `- ${c.version}: ${c.calls} calls, expected $${c.expected.toFixed(2)}, long answers $${c.long.toFixed(2)}, worst $${c.worst.toFixed(2)}`
  )
  const text = `${numbers(records)}\n\n${costs.join('\n')}`
  const file = path.join(out, 'free.md')
  writeFileSync(file, `${text}\n\n${blocks(records)}\n`)
  console.log(`\n${text}\n\nWith the size of every block: ${file}\n`)
  if (!values.paid) return

  allowPaid(expectedUsd, Math.max(...Object.values(all).flat().map(worstUsdOf)))
  const paid = path.join(out, 'paid')
  sameCode(paid)
  const book = path.join(paid, 'book.jsonl')
  for (const version of versions)
    runVersion({ version, scenarios, only: values.only, out: paid, paid: { maxUsd, book } })
  const result = numbers(recordsOf(paid))
  writeFileSync(path.join(out, 'paid.md'), `${result}\n`)
  console.log(`\n${result}\n`)
}

function pairs(): void {
  const out = need('out')
  const answers = path.join(out, existsSync(path.join(out, 'paid')) ? 'paid' : 'free')
  const talks = readScenarios(need('scenarios'), values.only)
  const told = Object.fromEntries(
    versions.map((v) => [
      v,
      talks.flatMap((s): Talk[] => {
        const file = (n: number) => path.join(answers, v, `${s.id}.t${n}.answer.txt`)
        if (!s.turns.every((t) => existsSync(file(t.n)))) return []
        return [
          {
            id: s.id,
            who: birthLine(s),
            turns: s.turns.map((t) => ({
              say: t.say,
              answer: readFileSync(file(t.n), 'utf8').split('||FOLLOWUP||')[0].trim(),
            })),
          },
        ]
      }),
    ])
  )
  const compare = values.compare.split(',').map((c) => c.split(':') as [string, string])
  const made = makePairs(told, compare, values.seed)
  if (!made.pairs.length) throw new Refused('no talk is answered by both versions')
  mkdirSync(path.join(out, 'reading'), { recursive: true })
  writeFileSync(path.join(out, 'reading', 'page.html'), readingPage(made.pairs, values.seed))
  writeFileSync(path.join(out, 'key.json'), JSON.stringify(made.key, null, 1))
  console.log(
    `${made.pairs.length} pairs: ${path.join(out, 'reading', 'page.html')}\nGive the reader only the folder "reading". The key stays here: ${path.join(out, 'key.json')}`
  )
}

function join(): void {
  const out = need('out')
  const result = joinChoices(
    readJson<Key[]>(path.join(out, 'key.json')),
    readJson<Choice[]>(need('choices'))
  )
  const paid = path.join(out, 'paid')
  const text = [readingResult(result), ...(existsSync(paid) ? [numbers(recordsOf(paid))] : [])]
  writeFileSync(path.join(out, 'reading.md'), `${text.join('\n\n')}\n`)
  console.log(text.join('\n\n'))
}

const commands: Record<string, () => void> = { run, pairs, join }
try {
  const command = commands[positionals[0]]
  if (!command) throw new Refused('say run, pairs or join (see scripts/counselor-eval/README.md)')
  command()
} catch (err) {
  if (!(err instanceof Refused)) throw err
  console.error(`Not done: ${err.message}`)
  process.exitCode = 1
}
