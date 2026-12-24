// @vitest-environment node
/**
 * Every npm command can run: the files and the other commands it names exist.
 * (Whether the scripts themselves load is the business of `npm run typecheck`.)
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const { scripts } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>
}

/** Paths of the repository in a command line; of a pattern the part before the first star. */
const filesIn = (command: string) =>
  command
    .split(/[\s"'=]+/)
    .map((word) => word.split('*')[0])
    .filter((word) => /^(scripts|src|tests|e2e|prisma)\/|^[\w.-]+\.(m?[jt]s|json)$/.test(word))

const commandsIn = (command: string) =>
  [...command.matchAll(/npm run (?:-\S+ )*([a-z][\w:.-]*)/g)].map(([, name]) => name)

describe('npm commands', () => {
  it('name only files and commands that exist', () => {
    const problems = Object.entries(scripts).flatMap(([name, command]) => [
      ...filesIn(command)
        .filter((file) => !existsSync(path.join(root, file)))
        .map((file) => `npm run ${name} needs ${file}, which does not exist`),
      ...commandsIn(command)
        .filter((other) => !scripts[other])
        .map((other) => `npm run ${name} calls npm run ${other}, which does not exist`),
    ])
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('are read correctly by this test', () => {
    const command =
      'npm run -s lint && cross-env A=1 vitest run --config=vitest.config.ts tests/lib'
    expect(filesIn(command)).toEqual(['vitest.config.ts', 'tests/lib'])
    expect(commandsIn(command)).toEqual(['lint'])
  })
})
