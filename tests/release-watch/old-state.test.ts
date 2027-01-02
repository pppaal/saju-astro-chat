// @vitest-environment node
//
// The old state on main, in a real little repository: the files equal the live version one by one, and when
// anything is not exactly as expected nothing is pushed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { putOldStateBack } from '../../scripts/release-watch/old-state.mjs'
import { isOldState } from '../../scripts/release-watch/wait.mjs'

const root = mkdtempSync(path.join(tmpdir(), 'old-state-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

let folder = ''
let count = 0
const git = (...args: string[]) =>
  execFileSync(
    'git',
    [
      '-C',
      folder,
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
const write = (files: Record<string, string | null>) => {
  for (const [file, text] of Object.entries(files)) {
    const place = path.join(folder, file)
    mkdirSync(path.dirname(place), { recursive: true })
    if (text === null) rmSync(place)
    else writeFileSync(place, text)
  }
  git('add', '-A')
  git('commit', '--quiet', '-m', 'step')
  git('push', '--quiet', 'origin', 'HEAD:refs/heads/main')
  return git('rev-parse', 'HEAD')
}
const main = () => git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]
const files = (commit: string) => git('ls-tree', '-r', commit)

beforeEach(() => {
  count += 1
  const far = path.join(root, `far-${count}`)
  folder = path.join(root, `near-${count}`)
  execFileSync('git', ['init', '--quiet', '--bare', far])
  execFileSync('git', ['init', '--quiet', folder])
  git('remote', 'add', 'origin', far)
})

describe('main gets the files back that visitors have', () => {
  it('file by file the same, one commit on top, nothing lost', () => {
    const live = write({ 'src/a.ts': 'one', 'src/b.ts': 'two', 'docs/c.md': 'three' })
    const held = write({ 'src/a.ts': 'broken', 'src/b.ts': null, 'src/new.ts': 'new' })
    const { word, commit } = putOldStateBack({ folder, live, held })
    expect(word).toBe('old-state-back')
    expect(main()).toBe(commit)
    expect(files(commit!)).toBe(files(live))
    expect(git('rev-parse', `${commit}^`)).toBe(held)
    expect(git('log', '-1', '--format=%an', commit!)).toBe('github-actions[bot]')
  })
  it('dry says so and pushes nothing', () => {
    const live = write({ 'src/a.ts': 'one' })
    const held = write({ 'src/a.ts': 'broken' })
    expect(putOldStateBack({ folder, live, held, push: false }).word).toBe(
      'would-put-old-state-back'
    )
    expect(main()).toBe(held)
  })
  it('main moved on: nothing', () => {
    const live = write({ 'src/a.ts': 'one' })
    const held = write({ 'src/a.ts': 'broken' })
    const newer = write({ 'src/a.ts': 'repaired' })
    expect(putOldStateBack({ folder, live, held })).toEqual({ word: 'main-moved', commit: null })
    expect(main()).toBe(newer)
  })
  it.each(['prisma/schema.prisma', '.github/workflows/ci.yml'])('%s changed: nothing', (file) => {
    const live = write({ 'src/a.ts': 'one' })
    const held = write({ 'src/a.ts': 'broken', [file]: 'x' })
    expect(putOldStateBack({ folder, live, held }).word).toBe('closed-place')
    expect(main()).toBe(held)
  })
  it('work below the held version that visitors never had: nothing is thrown out with it', () => {
    const live = write({ 'src/a.ts': 'one' })
    const unseen = write({ 'src/b.ts': 'never built' })
    const held = write({ 'src/a.ts': 'broken' })
    expect(putOldStateBack({ folder, live, held })).toEqual({ word: 'closed-place', commit: null })
    expect(main()).toBe(held)
    // But an old state in between is the same as the live version itself.
    write({ 'src/a.ts': 'one', 'src/b.ts': null })
    const next = write({ 'src/a.ts': 'broken again' })
    expect(putOldStateBack({ folder, live, held: next }).word).toBe('old-state-back')
    expect(git('log', '--format=%H', 'origin/main')).toContain(unseen)
  })
  it('GitHub refuses the push: nothing, and the word says so', () => {
    const live = write({ 'src/a.ts': 'one' })
    const held = write({ 'src/a.ts': 'broken' })
    writeFileSync(path.join(root, `far-${count}`, 'hooks', 'pre-receive'), '#!/bin/sh\nexit 1\n', {
      mode: 0o755,
    })
    expect(putOldStateBack({ folder, live, held })).toEqual({ word: 'push-refused', commit: null })
    expect(main()).toBe(held)
  })
  it('a live version that is not in the history of main: nothing', () => {
    const held = write({ 'src/a.ts': 'broken' })
    expect(putOldStateBack({ folder, live: 'f'.repeat(40), held }).word).toBe('closed-place')
  })
})

it('such a commit is known again later: written by the robot, with the files of an earlier one', async () => {
  const entry = (tree: string, login: string) => ({
    commit: { tree: { sha: tree } },
    author: { login },
  })
  const ask = (line: unknown[]) => isOldState('x', { gh: { read: async () => line } } as any)
  const robot = 'github-actions[bot]'
  expect(await ask([entry('1', robot), entry('2', 'a'), entry('1', 'a')])).toBe(true)
  expect(await ask([entry('1', 'somebody'), entry('2', 'a'), entry('1', 'a')])).toBe(false)
  expect(await ask([entry('3', robot), entry('2', 'a'), entry('1', 'a')])).toBe(false)
})
