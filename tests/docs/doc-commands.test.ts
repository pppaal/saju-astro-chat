// @vitest-environment node
/**
 * A document that tells the reader to run a command which is gone costs him the trust in the rest.
 * Every `npm run` in a living document exists in package.json. docs/archive and the notes of
 * finished migrations tell the past and are left out.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const PLACES = ['docs', 'src', 'tests', 'e2e', 'scripts', '.github']
const LEFT_OUT = /^(docs\/archive|src\/data\/blog)\//

const { scripts } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>
}

const documents = [
  ...fs.readdirSync(root),
  ...PLACES.flatMap((place) =>
    fs
      .readdirSync(path.join(root, place), { recursive: true, encoding: 'utf8' })
      .map((name) => `${place}/${name.split(path.sep).join('/')}`)
  ),
].filter((file) => file.endsWith('.md') && !LEFT_OUT.test(file))

const commandsIn = (text: string) =>
  [...text.matchAll(/npm run (?:-\S+ )*([a-z][\w:.-]*)/g)].map(([, name]) =>
    name.replace(/\.$/, '')
  )

describe('commands in documents', () => {
  it('can all be run', () => {
    const problems = documents.flatMap((file) =>
      commandsIn(fs.readFileSync(path.join(root, file), 'utf8'))
        .filter((name) => !scripts[name])
        .map((name) => `${file} says npm run ${name}, which does not exist in package.json`)
    )
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('are found with options and at the end of a sentence', () => {
    expect(commandsIn('Run `npm run -s lint` first, then npm run docs:sync:check.')).toEqual([
      'lint',
      'docs:sync:check',
    ])
  })
})
