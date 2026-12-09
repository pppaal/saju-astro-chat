/**
 * Counselor context build timing (lean-plus PLAN section 8).
 *
 * Runs every reference case of tests/fixtures/counselor/cases.json (destiny A, B3, C, D;
 * compat P1, P2) in its own child process, so "cold" includes module load and ephemeris
 * initialisation, at the pinned instant (`now` is injected, the clock is never read), with
 * Redis unset (the cache layer runs on its in-memory fallback).
 *
 *   npx tsx scripts/perf/counselorContextTiming.ts [--case <id>] [--json] [--profile]
 *
 * Per case it reports (milliseconds):
 *   import     module load of the context builders
 *   cold       first build in the process (destiny: ensureCounselorContext miss, stable + daily;
 *              compat: buildCompatCounselorContext)
 *   warm       a second build in the same process for another cache identity
 *   dailyOnly  destiny: next viewer day for the warm identity (stable hit, daily rebuilt);
 *              compat: the build for the next viewer day
 *   hit        destiny: the warm identity again (both blocks from the cache)
 *   sweCold / sweWarm   swe_calc_ut calls during cold / warm (the binding is wrapped)
 *   tokens     ctx-raw/tok.py estimate of the context (ASCII / 3.8 + 1.2 per non-ASCII)
 *
 * Exits 1 when a budget is exceeded: destiny cold ≥ 1500 ms, compat cold ≥ 3000 ms, or
 * more than 8000 swe_calc_ut calls in a destiny cold build (PLAN section 8).
 * `--profile` writes V8 CPU profiles of every child to tmp/perf-profiles/.
 */
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CASES_FILE = path.join(ROOT, 'tests/fixtures/counselor/cases.json')
const BUDGET = { destinyColdMs: 1500, compatColdMs: 3000, destinySweCold: 8000 }

interface Cases {
  pinnedNow: string
  destiny: Record<string, { desc: string; body: Record<string, unknown> }>
  compat: Record<
    string,
    { desc: string; userTimezone: string; persons: Array<Record<string, unknown>> }
  >
}

const cases: Cases = JSON.parse(fs.readFileSync(CASES_FILE, 'utf8'))
const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const opt = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

function estimateTokens(s: string): number {
  let ascii = 0
  let all = 0
  for (const ch of s) {
    all++
    if (ch.charCodeAt(0) < 128) ascii++
  }
  return Math.round(ascii / 3.8 + (all - ascii) * 1.2)
}

// ─── child: one case ───

async function child(id: string) {
  // Count swe_calc_ut on the shared binding before any engine module loads it.
  const req = createRequire(import.meta.url)
  const swe = req('swisseph') as { swe_calc_ut: (...a: unknown[]) => unknown }
  let sweCalls = 0
  const orig = swe.swe_calc_ut
  swe.swe_calc_ut = (...a: unknown[]) => {
    sweCalls++
    return orig(...a)
  }
  const now = new Date(cases.pinnedNow)
  const nextDay = new Date(now.getTime() + 86_400_000)
  const ms = (t: number) => Math.round(performance.now() - t)
  const out: Record<string, unknown> = { id }

  if (id in cases.destiny) {
    const body = cases.destiny[id].body
    let t = performance.now()
    const { ensureCounselorContext } = await import('@/lib/destiny/counselorContextCache')
    out.importMs = ms(t)
    const ensure = ensureCounselorContext as unknown as (
      ...a: unknown[]
    ) => Promise<{ stableContext: string; dailyContext: string }>
    const src = { saju: true, astro: true }
    let s0 = sweCalls
    t = performance.now()
    const cold = await ensure({ ...body }, `perf-cold-${id}`, 'en', src, now)
    out.coldMs = ms(t)
    out.sweCold = sweCalls - s0
    s0 = sweCalls
    t = performance.now()
    const warm = await ensure({ ...body }, `perf-warm-${id}`, 'en', src, now)
    out.warmMs = ms(t)
    out.sweWarm = sweCalls - s0
    out.identical =
      cold.stableContext === warm.stableContext && cold.dailyContext === warm.dailyContext
    t = performance.now()
    await ensure({ ...body }, `perf-warm-${id}`, 'en', src, nextDay)
    out.dailyOnlyMs = ms(t)
    t = performance.now()
    await ensure({ ...body }, `perf-warm-${id}`, 'en', src, now)
    out.hitMs = ms(t)
    out.chars = { stable: cold.stableContext.length, daily: cold.dailyContext.length }
    out.tokens = estimateTokens(cold.stableContext) + estimateTokens(cold.dailyContext)
  } else if (id in cases.compat) {
    const pair = cases.compat[id]
    let t = performance.now()
    const builderPath = path.join(ROOT, 'src/lib/compatibility/compatCounselorContext.ts')
    if (!fs.existsSync(builderPath))
      throw new Error('compat builder missing (compatCounselorContext.ts)')
    const mod = (await import(builderPath)) as {
      buildCompatCounselorContext: (i: unknown) => Promise<{ cachedUserContext: string }>
    }
    const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
    const { resolveViewerTimezone } = await import('@/lib/datetime/resolveTimezone')
    out.importMs = ms(t)
    const persons: Array<Record<string, unknown>> = pair.persons.map((p) => ({ name: '', ...p }))
    const viewerTz = resolveViewerTimezone(
      { viewerTimezone: pair.userTimezone, birth: { timezone: String(persons[0].timeZone) } },
      { context: 'compatibility-counselor' }
    )
    const build = (at: Date) =>
      mod.buildCompatCounselorContext({
        persons,
        seeds: persons.map((p) => buildPersonSeed(p)),
        viewerTz,
        now: at,
        lang: 'en',
        sources: { saju: true, astro: true },
        withAstro: true,
      })
    let s0 = sweCalls
    t = performance.now()
    const cold = await build(now)
    out.coldMs = ms(t)
    out.sweCold = sweCalls - s0
    s0 = sweCalls
    t = performance.now()
    const warm = await build(now)
    out.warmMs = ms(t)
    out.sweWarm = sweCalls - s0
    out.identical = cold.cachedUserContext === warm.cachedUserContext
    t = performance.now()
    await build(nextDay)
    out.dailyOnlyMs = ms(t)
    out.chars = cold.cachedUserContext.length
    out.tokens = estimateTokens(cold.cachedUserContext)
  } else {
    throw new Error(`unknown case ${id}`)
  }
  process.stdout.write(`TIMING ${JSON.stringify(out)}\n`)
}

// ─── parent: one child per case ───

function runChild(id: string): Record<string, unknown> {
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const k of Object.keys(env)) if (/^(UPSTASH_|KV_|REDIS)/.test(k)) delete env[k]
  env.DATABASE_URL ??= 'postgresql://perf:perf@localhost:5432/perf'
  if (flag('--profile')) {
    const dir = path.join(ROOT, 'tmp/perf-profiles')
    fs.mkdirSync(dir, { recursive: true })
    env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --cpu-prof --cpu-prof-dir=${dir} --cpu-prof-name=${id}.cpuprofile`
  }
  const r = spawnSync(
    process.execPath,
    ['--import', 'tsx', fileURLToPath(import.meta.url), '--child', id],
    {
      cwd: ROOT,
      env,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }
  )
  const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('TIMING '))
  if (r.status !== 0 || !line) {
    const text = (r.stderr || r.stdout || `exit ${r.status}`).trim().split('\n')
    const msg = text.find((l) => /Error\b/.test(l)) ?? text[text.length - 1]
    return { id, error: msg.trim() }
  }
  return JSON.parse(line.slice('TIMING '.length))
}

function parent() {
  const only = opt('--case')
  const ids = only ? [only] : [...Object.keys(cases.destiny), ...Object.keys(cases.compat)]
  const rows = ids.map(runChild)
  const over: string[] = []
  for (const r of rows) {
    if (r.error) {
      over.push(`${r.id}: ${r.error}`)
      continue
    }
    const isDestiny = String(r.id) in cases.destiny
    const cold = Number(r.coldMs)
    if (isDestiny && cold >= BUDGET.destinyColdMs)
      over.push(`${r.id}: cold ${cold} ms ≥ ${BUDGET.destinyColdMs}`)
    if (!isDestiny && cold >= BUDGET.compatColdMs)
      over.push(`${r.id}: cold ${cold} ms ≥ ${BUDGET.compatColdMs}`)
    if (isDestiny && Number(r.sweCold) > BUDGET.destinySweCold)
      over.push(`${r.id}: ${r.sweCold} swe_calc_ut calls > ${BUDGET.destinySweCold}`)
    if (r.identical === false) over.push(`${r.id}: cold and warm builds differ`)
  }
  if (flag('--json')) {
    process.stdout.write(
      `${JSON.stringify({ pinnedNow: cases.pinnedNow, budget: BUDGET, rows, over }, null, 2)}\n`
    )
  } else {
    const cols = [
      'id',
      'importMs',
      'coldMs',
      'warmMs',
      'dailyOnlyMs',
      'hitMs',
      'sweCold',
      'sweWarm',
      'tokens',
      'identical',
    ]
    const fmt = (v: unknown) => (v === undefined ? '-' : String(v))
    process.stdout.write(`${cols.join('\t')}\n`)
    for (const r of rows)
      process.stdout.write(
        `${r.error ? `${r.id}\tERROR ${r.error}` : cols.map((c) => fmt(r[c])).join('\t')}\n`
      )
    if (over.length) process.stdout.write(`\nOVER BUDGET:\n  ${over.join('\n  ')}\n`)
  }
  process.exit(over.length ? 1 : 0)
}

if (flag('--child')) {
  child(args[args.indexOf('--child') + 1]).then(
    () => process.exit(0),
    (e: unknown) => {
      process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`)
      process.exit(1)
    }
  )
} else {
  parent()
}
