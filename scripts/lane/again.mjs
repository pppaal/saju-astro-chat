#!/usr/bin/env node
/**
 * One more run for checks that failed once, then the lane again from the start. A job of its own,
 * because room 1 may only read. It gets numbers and nothing else.
 */
import { pathToFileURL } from 'node:url'
import { github } from './github.mjs'
import { say } from './rules.mjs'

export async function again({ hub, number, runs }) {
  for (const id of runs) {
    // Never a third time, whoever asks.
    const run = await hub.get(`/actions/runs/${id}`)
    if (run.run_attempt !== 1 || run.conclusion !== 'failure') return 'checks-red'
  }
  for (const id of runs)
    if ((await hub.ask('POST', `/actions/runs/${id}/rerun-failed-jobs`)).failed) return 'checks-red'
  const next = await hub.ask('POST', '/actions/workflows/lane.yml/dispatches', {
    ref: 'main',
    inputs: { pull: String(number) },
  })
  return next.failed ? 'checks-late' : 'again'
}

async function main() {
  const { PULL = '', RUNS = '' } = process.env
  if (!/^[1-9]\d{0,6}$/.test(PULL) || !/^\d{1,15}(,\d{1,15}){0,4}$/.test(RUNS))
    return say('unreadable')
  const hub = github({ repo: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN })
  return say(await again({ hub, number: Number(PULL), runs: RUNS.split(',').map(Number) }))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch(() => {
    say('unreadable')
    process.exitCode = 1
  })
