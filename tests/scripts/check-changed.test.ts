// @vitest-environment node
/**
 * `npm run check:changed` is what most changes are checked with, so its choice must not miss a
 * test, and it must never look like a success when it checked nothing.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { chooseTests, leftOut, stillOpen } from '../../scripts/changedChecks'
import { areaOf, loadCodeMap, type Area } from '../../scripts/docs/codeMap'
import { buildImportGraph, type ImportGraph } from '../../scripts/docs/importGraph'

const root = process.cwd()

/** A small project: who loads what, and the text of the tests. */
function project(loads: Record<string, string[]>, text: Record<string, string> = {}): ImportGraph {
  const edges = new Map(Object.entries(loads).map(([file, targets]) => [file, new Set(targets)]))
  return {
    files: [...new Set([...Object.keys(loads), ...Object.values(loads).flat()])],
    imports: edges,
    runtime: edges,
    text: new Map(Object.entries(text)),
  }
}

describe('the choice of tests', () => {
  const graph = project(
    {
      'src/lib/price.ts': [],
      'src/lib/shop.ts': ['src/lib/price.ts'],
      'src/lib/alone.ts': [],
      'tests/price.test.ts': ['src/lib/price.ts'],
      'tests/shop.test.ts': ['src/lib/shop.ts'],
      'tests/guard.test.ts': [],
      'tests/integration/shop.test.ts': ['src/lib/price.ts'],
    },
    { 'tests/guard.test.ts': `readFileSync('src/lib/alone.ts'); vi.mock('@/lib/old')` }
  )

  it('takes tests that load the file, directly or through another one', () => {
    const { run, left } = chooseTests(graph, ['src/lib/price.ts'], [])
    expect(run).toEqual(['tests/price.test.ts', 'tests/shop.test.ts'])
    expect(left).toBe(0)
  })

  it('takes tests that only name the file, also when it was removed', () => {
    expect(chooseTests(graph, ['src/lib/alone.ts'], []).run).toEqual(['tests/guard.test.ts'])
    expect(chooseTests(graph, [], ['src/lib/old/index.ts']).run).toEqual(['tests/guard.test.ts'])
  })

  it('says which files no test loads', () => {
    const { untested } = chooseTests(graph, ['src/lib/alone.ts', 'src/lib/price.ts'], [])
    expect(untested).toEqual(['src/lib/alone.ts'])
  })

  it('counts what it leaves out of a very wide change', () => {
    const far = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [`tests/far${i}.test.ts`, ['src/lib/shop.ts']])
    )
    const wide = project({ 'src/lib/shop.ts': ['src/lib/price.ts'], ...far })
    expect(chooseTests(wide, ['src/lib/price.ts'], [])).toMatchObject({ run: [], left: 60 })
    expect(chooseTests(wide, ['src/lib/price.ts'], [], true).run).toHaveLength(60)
  })

  it('always runs a known result that loads the change, however far away', () => {
    const far = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [`tests/far${i}.test.ts`, ['src/lib/shop.ts']])
    )
    const wide = project({
      'src/lib/shop.ts': ['src/lib/price.ts'],
      'tests/golden/shop.golden.test.ts': ['src/lib/shop.ts'],
      'tests/golden/other.golden.test.ts': [],
      ...far,
    })
    const { run, left } = chooseTests(wide, ['src/lib/price.ts'], [])
    expect(run).toEqual(['tests/golden/shop.golden.test.ts'])
    expect(left).toBe(60)
  })

  it('runs every known result when the engine changed, and says what none of them loads', () => {
    const engine = project({
      'src/lib/saju/age.ts': [],
      'src/lib/saju/new.ts': [],
      'tests/golden/marks.golden.test.ts': [],
      'tests/golden/saju.golden.test.ts': ['src/lib/saju/age.ts'],
    })
    const golden = ['tests/golden/marks.golden.test.ts', 'tests/golden/saju.golden.test.ts']
    const { run, unproven } = chooseTests(
      engine,
      ['src/lib/saju/age.ts', 'src/lib/saju/new.ts'],
      []
    )
    expect(run).toEqual(golden)
    expect(unproven).toEqual(['src/lib/saju/new.ts'])
    expect(chooseTests(engine, [], ['src/lib/saju/old.ts']).run).toEqual(golden)
    expect(chooseTests(graph, ['src/lib/price.ts'], []).unproven).toEqual([])
  })
})

describe('in this repository', () => {
  let graph: ImportGraph
  beforeAll(() => {
    graph = buildImportGraph(root)
  }, 120_000)

  it('a change of the refund code runs its tests and asks for the money checks', () => {
    const file = 'src/lib/credits/creditRefund.ts'
    expect(chooseTests(graph, [file], []).run.join('\n')).toMatch(/creditRefund/)
    const area = areaOf(loadCodeMap(root), file) as Area
    expect(stillOpen([file], [], [area]).join('\n')).toContain('tests/lib/credits')
  })

  it('a wrong start of the ten-year cycles meets the known results', () => {
    const { run } = chooseTests(graph, ['src/lib/saju/daeunAge.ts'], [])
    expect(run.filter((test) => test.startsWith('tests/golden/'))).not.toEqual([])
  })
})

describe('what stays open', () => {
  const open = (file: string) => stillOpen([file], [], []).join('\n')

  it('names the bigger check that belongs to the file', () => {
    expect(open('src/lib/saju/saju.ts')).toContain('test:destiny:release')
    expect(open('src/lib/saju/saju.ts')).toContain('engineVersions.ts')
    expect(open('prisma/schema.prisma')).toContain('db:migrate')
    expect(open('src/app/pricing/page.tsx')).toContain('390')
    expect(open('tests/integration/credits.test.ts')).toContain('test:integration')
    expect(open('README.md')).toContain('npm run check:all')
  })

  it('names neither itself nor tests that it has just run', () => {
    const { areas } = loadCodeMap(root)
    const named = stillOpen(['tests/setup.ts'], [], areas, ['tests/scripts', 'tests/docs'])
    expect(named.join('\n')).not.toContain('check:changed')
    expect(named.join('\n')).not.toContain('vitest run tests/scripts tests/docs')
    expect(stillOpen(['tests/setup.ts'], [], areas, ['tests/scripts'])).toContain(
      'Scripts: `npx vitest run tests/scripts tests/docs` (30 s)'
    )
  })

  it('sees a test file that vitest silently left out', () => {
    const asked = ['tests/docs', 'tests/lib/a.test.ts', 'tests/lib/b.test.ts']
    const ran = ['tests/docs/code-map.test.ts', 'tests/lib/a.test.ts']
    expect(leftOut(asked, ran)).toEqual(['tests/lib/b.test.ts'])
  })

  it('ends with an error when there was nothing to compare with', () => {
    const { status, stderr } = spawnSync(
      path.join(root, 'node_modules/.bin/tsx'),
      ['scripts/check-changed.ts', '--base=no-such-branch'],
      { cwd: root, encoding: 'utf8' }
    )
    expect(stderr).toContain('Nothing was checked')
    expect(status).toBe(1)
  }, 240_000)
})
