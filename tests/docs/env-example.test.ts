// @vitest-environment node
/**
 * Every setting that the app reads from the environment stands in .env.example with a word on
 * what it does, and nothing stands there that no code reads. Names that the hosting platform or a tool sets by itself are listed in
 * docs/code-map/areas.json ("envNotInExample").
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadCodeMap } from '../../scripts/docs/codeMap'
import { environmentNames, environmentProblems } from '../../scripts/docs/codeMapCheck'
import { buildImportGraph, type ImportGraph } from '../../scripts/docs/importGraph'

const root = process.cwd()
let graph: ImportGraph

beforeAll(() => {
  graph = buildImportGraph(root)
}, 120_000)

const withSource = (source: string): ImportGraph => ({
  ...graph,
  text: new Map([['src/lib/example.ts', source]]),
})
const namesIn = (source: string) => [...environmentNames(withSource(source)).keys()]

describe('.env.example', () => {
  it('knows every name that the app reads', () => {
    const problems = environmentProblems(root, loadCodeMap(root), graph)
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('is asked for a name that a change brings in, and to drop one that nobody reads now', () => {
    const changed = withSource('export const key = process.env.BRAND_NEW_KEY')
    const problems = environmentProblems(root, loadCodeMap(root), changed).join('\n')
    expect(problems).toContain(
      'BRAND_NEW_KEY is read in src/lib/example.ts, but .env.example does not know it'
    )
    expect(problems).toContain('DATABASE_URL stands in .env.example, but nothing in src')
  })
})

describe('names are found', () => {
  it('in process.env, with a dot or in brackets', () => {
    expect(namesIn(`process.env.ONE_KEY; process.env['TWO_KEY']`)).toEqual(['ONE_KEY', 'TWO_KEY'])
  })

  it('when they are taken out of process.env all at once', () => {
    expect(namesIn('const { FIVE_KEY, SIX_KEY: six, SEVEN_KEY = "x" } = process.env')).toEqual([
      'FIVE_KEY',
      'SIX_KEY',
      'SEVEN_KEY',
    ])
  })

  it('in functions that take the environment as an argument', () => {
    expect(namesIn('const f = (env = process.env) => env.THREE_KEY')).toEqual(['THREE_KEY'])
  })

  it('when a variable holds the name', () => {
    expect(namesIn(`const NAME = 'FOUR_KEY'; read(process.env[NAME])`)).toEqual(['FOUR_KEY'])
  })

  it('but not in files without the environment', () => {
    expect(namesIn(`const code = 'NOT_A_SETTING'`)).toEqual([])
  })
})
