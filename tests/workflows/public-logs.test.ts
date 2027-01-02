// @vitest-environment node
//
// The checks of a pull request run with made-up values: the same for everybody, written in the
// file. Only the two names below are handed in by GitHub. Who needs another value in a check
// writes a made-up one into the workflow.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

const ALLOWED = ['GITHUB_TOKEN', 'CODECOV_TOKEN']
const folder = path.join(process.cwd(), '.github/workflows')
const files = readdirSync(folder).filter((name) => /\.ya?ml$/.test(name))
const read = (name: string) => readFileSync(path.join(folder, name), 'utf8')

type Workflow = { on: string | string[] | Record<string, unknown> }

function triggers(text: string): string[] {
  const { on } = load(text) as Workflow
  if (typeof on === 'string') return [on]
  return Array.isArray(on) ? on : Object.keys(on)
}

const runsOnPullRequests = (text: string) =>
  triggers(text).some((name) => name.startsWith('pull_request'))

/** Names a workflow asks GitHub for. '*' stands for "all of them" or a name we cannot read. */
function askedFor(text: string): string[] {
  const names: string[] = []
  const walk = (value: unknown, key = '') => {
    if (typeof value === 'string') {
      if (key === 'secrets' && value.trim() === 'inherit') names.push('*')
      // Inside ${{ }} and in an `if:`, which needs no brackets. Our own comments are not here.
      const expressions = key === 'if' ? [value] : (value.match(/\$\{\{[\s\S]*?\}\}/g) ?? [])
      for (const expression of expressions) {
        for (const match of expression.matchAll(
          /\bsecrets\b(?:\s*\.\s*([\w-]+)|\s*\[\s*'([^']+)'\s*\])?/gi
        )) {
          names.push((match[1] ?? match[2] ?? '*').toUpperCase())
        }
      }
    } else if (value && typeof value === 'object') {
      for (const [child, inner] of Object.entries(value)) walk(inner, child)
    }
  }
  walk(load(text))
  return [...new Set(names)]
}

describe('the checks of a pull request', () => {
  it('are found by their trigger, however it is written', () => {
    expect(runsOnPullRequests('on: pull_request')).toBe(true)
    expect(runsOnPullRequests('on: [push, pull_request_target]')).toBe(true)
    expect(runsOnPullRequests('on:\n  push:\n  pull_request:\n    branches: [main]')).toBe(true)
    expect(runsOnPullRequests('on:\n  schedule:\n    - cron: "0 2 * * 1"')).toBe(false)
  })

  it.each([
    ['a plain name', 'env: { A: "${{ secrets.SOME_KEY }}" }', ['SOME_KEY']],
    ['a name with a fallback', `env: { A: "\${{ secrets.SOME_KEY || 'x' }}" }`, ['SOME_KEY']],
    ['a name in brackets', `env: { A: "\${{ secrets['some_key'] }}" }`, ['SOME_KEY']],
    ['a name in a command', 'run: |\n  # ${{ secrets.SOME_KEY }}\n  true', ['SOME_KEY']],
    ['a condition without brackets', "if: secrets.SOME_KEY != ''", ['SOME_KEY']],
    ['all of them at once', 'env: { A: "${{ toJSON(secrets) }}" }', ['*']],
    ['a name that is put together', 'env: { A: "${{ secrets[matrix.name] }}" }', ['*']],
    ['handing all on', 'secrets: inherit', ['*']],
    ['a comment of ours', '# secrets.SOME_KEY is not used here\nrun: echo "no secrets."', []],
  ])('reads %s', (_, text, names) => {
    expect(askedFor(text)).toEqual(names)
  })

  const checks = files.filter((name) => runsOnPullRequests(read(name)))

  it('are the files we know of', () => {
    expect(checks).toEqual(
      expect.arrayContaining(['ci.yml', 'e2e-browser.yml', 'pr-checks.yml', 'security.yml'])
    )
  })

  it.each(checks)('%s uses made-up values only', (name) => {
    expect(askedFor(read(name)).filter((asked) => !ALLOWED.includes(asked))).toEqual([])
  })
})
