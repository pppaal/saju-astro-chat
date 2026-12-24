// @vitest-environment node
/**
 * GitHub runs the workflows only after a push or at night, so a renamed command or file is
 * noticed late. Here: every npm command and file that a workflow names exists.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const folder = path.join(root, '.github/workflows')
const workflows = readdirSync(folder).filter((file) => file.endsWith('.yml'))
const { scripts } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>
}

/** The checks before a merge, the release, and the regular ones. */
const NEEDED = [
  'ci.yml',
  'deploy-production.yml',
  'e2e-browser.yml',
  'owasp-zap.yml',
  'performance-tests.yml',
  'pr-checks.yml',
  'security.yml',
]

describe('GitHub workflows', () => {
  it('are all there', () => {
    expect(workflows).toEqual(expect.arrayContaining(NEEDED))
  })

  it.each(workflows)('%s names only commands and files that exist', (file) => {
    const text = readFileSync(path.join(folder, file), 'utf8')
    const commands = [...text.matchAll(/npm run (?:-\S+ )*([a-z][\w:.-]*)/g)].map((m) => m[1])
    const files = [
      ...text.matchAll(/\b(?:scripts|e2e|tests|prisma|docs|src)\/[\w./[\]-]+\.\w+\b/g),
      ...text.matchAll(/\b[\w.-]+\.config\.m?[jt]s\b/g),
    ].map((m) => m[0])
    const problems = [
      ...commands.filter((name) => !scripts[name]).map((name) => `npm run ${name} does not exist`),
      ...files
        .filter((name) => !existsSync(path.join(root, name)))
        .map((name) => `${name} is gone`),
    ]
    expect(problems, problems.join('\n')).toEqual([])
  })
})
