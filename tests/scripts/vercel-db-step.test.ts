// @vitest-environment node
//
// The build line of the host (`vercel-build` in package.json) runs here for real, with a stand-in
// for every command. A test build leaves the database alone; the live build changes it before the
// new site is built.
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const STEP = 'scripts/vercel-db-step.mjs'
const ADDRESS = 'postgresql://made-up.invalid/db'
const BUILD_LINE = (
  JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>
  }
).scripts['vercel-build']

const DATABASE = [
  'node scripts/prisma-migrate-recovery.js',
  'prisma migrate deploy',
  'node scripts/prisma-schema-verify.js',
]
const BEFORE = ['prisma generate --config prisma.config.ts']
const AFTER = [
  'node scripts/copy-pdf-worker.mjs',
  'next build',
  'node scripts/verify-engine-traces.mjs',
]

/** Stands in for node, prisma and next: notes the call, answers with the address it was given. */
const STAND_IN = `#!/bin/sh
call="\${0##*/} $*"
[ "$call" = "node ${STEP}" ] && exec "$REAL_NODE" "$@"
echo "$call" >> "$CALLS"
echo "$call at $DATABASE_URL"
[ "$call" = "$FAILS" ] && exit 7
exit 0
`

let dir: string
let calls: string

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'build-line-'))
  calls = path.join(dir, 'calls.txt')
  mkdirSync(path.join(dir, 'bin'))
  mkdirSync(path.join(dir, 'scripts'))
  for (const name of ['node', 'prisma', 'next']) {
    writeFileSync(path.join(dir, 'bin', name), STAND_IN)
    chmodSync(path.join(dir, 'bin', name), 0o755)
  }
  if (existsSync(path.join(ROOT, STEP))) {
    copyFileSync(path.join(ROOT, STEP), path.join(dir, STEP))
  }
})
beforeEach(() => writeFileSync(calls, ''))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function run(line: string, vercelEnv: string | undefined, fails = '') {
  const { status, stdout, stderr } = spawnSync(line, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    env: {
      NODE_ENV: 'production',
      PATH: [path.join(dir, 'bin'), '/usr/bin', '/bin'].join(path.delimiter),
      REAL_NODE: process.execPath,
      CALLS: calls,
      DATABASE_URL: ADDRESS,
      FAILS: fails,
      ...(vercelEnv === undefined ? {} : { VERCEL_ENV: vercelEnv }),
    },
  })
  return { status, stdout, stderr, called: readFileSync(calls, 'utf8').split('\n').filter(Boolean) }
}

describe('the build line of the host', () => {
  it('live build: changes the database in the known order, before the new site is built', () => {
    const { status, stdout, called } = run(BUILD_LINE, 'production')
    expect(called).toEqual([...BEFORE, ...DATABASE, ...AFTER])
    expect(status).toBe(0)
    // Same environment, and what the commands say stands in the log of the build.
    for (const command of DATABASE) expect(stdout).toContain(`${command} at ${ADDRESS}`)
  })

  it('a test build: builds the site and leaves the database alone', () => {
    const { status, stdout, called } = run(BUILD_LINE, 'preview')
    expect(called).toEqual([...BEFORE, ...AFTER])
    expect(status).toBe(0)
    expect(stdout).toContain('Database step left out')
  })

  // The host may keep the variable to itself. A live site must not start without its new tables.
  it.each([undefined, ''])(
    'without the variable (%j): runs the database step and warns',
    (word) => {
      const { status, stderr, called } = run(BUILD_LINE, word)
      expect(called).toEqual([...BEFORE, ...DATABASE, ...AFTER])
      expect(status).toBe(0)
      expect(stderr).toContain('VERCEL_ENV is not set')
    }
  )

  it.each(DATABASE)('stops with the exit code of the command that fails: %s', (command) => {
    const { status, called } = run(BUILD_LINE, 'production', command)
    expect(called).toEqual([...BEFORE, ...DATABASE.slice(0, DATABASE.indexOf(command) + 1)])
    expect(status).toBe(7)
  })
})

describe('the database step', () => {
  it.each([
    'Production',
    'PRODUCTION',
    'production ',
    ' production',
    'production\n',
    'productions',
    'preview',
    'development',
    'true',
  ])('%j is not the live build, and one line of the log says so', (word) => {
    const { status, stdout, stderr, called } = run(`node ${STEP}`, word)
    expect(called).toEqual([])
    expect(status).toBe(0)
    expect(stderr).toBe('')
    expect(stdout.match(/\n/g)).toHaveLength(1)
    expect(stdout).toContain(`exactly "production"`)
    expect(stdout).toContain(JSON.stringify(word))
  })
})
