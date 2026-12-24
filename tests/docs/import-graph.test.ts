// @vitest-environment node
/**
 * The import graph (scripts/docs/importGraph.ts) decides what counts as used and which tests
 * `npm run check:changed` picks. One small made-up project with every kind of import.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  addressOf,
  buildImportGraph,
  isAppEntry,
  isConfigEntry,
  isTestFile,
  reach,
  reversed,
  type ImportGraph,
} from '../../scripts/docs/importGraph'

const PROJECT: Record<string, string> = {
  'src/app/(main)/things/[id]/page.tsx': [
    `import { one } from '@/lib/one'`,
    `import type { Shape } from '@/lib/shapes'`,
    `import { type Only, type Types } from '@/lib/onlyTypes'`,
    `import styles from './page.module.css'`,
    `const Later = dynamic(() => import('@/lib/later'))`,
    `export default function Page() {}`,
  ].join('\n'),
  'src/app/(main)/things/[id]/page.module.css': `@import './shared.css';\n.a { composes: b from './base.module.css'; }`,
  'src/app/(main)/things/[id]/shared.css': '',
  'src/app/(main)/things/[id]/base.module.css': '',
  'src/lib/one.ts': `export * from './folder'\nexport const one = require('./old.js')`,
  'src/lib/old.ts': '',
  'src/lib/folder/index.ts': `import data from '../data.json'\nnew Worker(new URL('./worker.ts', import.meta.url))`,
  'src/lib/folder/worker.ts': '',
  'src/lib/cards/load.ts':
    'export const card = (id: string) => import(`./all/${id}.ts`)\nimport(`./${id}/words.json`)',
  'src/lib/cards/all/sun.ts': '',
  'src/lib/cards/all/moon.ts': '',
  'src/lib/cards/all/old/star.ts': '',
  'src/lib/cards/en/words.json': '{}',
  'src/lib/data.json': '{}',
  'src/lib/shapes.ts': 'export type Shape = string',
  'src/lib/onlyTypes.ts': 'export type Only = 1\nexport type Types = 2',
  'src/lib/later.ts': '',
  'src/lib/nobody.ts': `import { one } from './one'`,
  'src/lib/talks.ts': `// once: import('./old')\n/* require('./later') */\nconst say = "import('./one')"`,
  'tests/lib/one.test.ts': `import { one } from '@/lib/one'\nvi.mock('@/lib/later', () => ({}))`,
  'tests/lib/late.test.ts': `import type { Shape } from '@/lib/shapes'\nconst { one } = await import('@/lib/one')`,
}

let root: string
let graph: ImportGraph

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'import-graph-'))
  for (const [file, source] of Object.entries(PROJECT)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), source)
  }
  graph = buildImportGraph(root)
})
afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const page = 'src/app/(main)/things/[id]/page.tsx'
const loads = (file: string) => [...(graph.runtime.get(file) ?? [])].sort()

describe('import graph', () => {
  it('follows every way to load a file', () => {
    expect(loads(page)).toEqual([
      'src/app/(main)/things/[id]/page.module.css',
      'src/lib/later.ts',
      'src/lib/one.ts',
    ])
    expect(loads('src/lib/one.ts')).toEqual(['src/lib/folder/index.ts', 'src/lib/old.ts'])
    expect(loads('src/lib/folder/index.ts')).toEqual([
      'src/lib/data.json',
      'src/lib/folder/worker.ts',
    ])
    expect(loads('src/lib/cards/load.ts')).toEqual([
      'src/lib/cards/all/moon.ts',
      'src/lib/cards/all/sun.ts',
      'src/lib/cards/en/words.json',
    ])
    expect(loads('src/app/(main)/things/[id]/page.module.css')).toEqual([
      'src/app/(main)/things/[id]/base.module.css',
      'src/app/(main)/things/[id]/shared.css',
    ])
  })

  it('takes a file that only a comment or a sentence names for unused', () => {
    expect(loads('src/lib/talks.ts')).toEqual([])
  })

  it('keeps types and mocks apart from what is really loaded', () => {
    expect(graph.imports.get(page)).toContain('src/lib/shapes.ts')
    expect(graph.imports.get(page)).toContain('src/lib/onlyTypes.ts')
    expect(loads(page)).not.toContain('src/lib/shapes.ts')
    expect(loads(page)).not.toContain('src/lib/onlyTypes.ts')
    expect(graph.imports.get('tests/lib/one.test.ts')).toContain('src/lib/later.ts')
    expect(loads('tests/lib/one.test.ts')).toEqual(['src/lib/one.ts'])
    expect(loads('tests/lib/late.test.ts')).toEqual(['src/lib/one.ts'])
  })

  it('knows what a page reaches, and who uses a file', () => {
    const reached = reach(graph.runtime, [page])
    expect(reached).toContain('src/lib/folder/worker.ts')
    expect(reached).not.toContain('src/lib/nobody.ts')
    expect([...reversed(graph.runtime).get('src/lib/one.ts')!].sort()).toEqual([
      page,
      'src/lib/nobody.ts',
      'tests/lib/late.test.ts',
      'tests/lib/one.test.ts',
    ])
  })

  it('tells entries, settings and tests apart', () => {
    expect(isAppEntry(page)).toBe(true)
    expect(isAppEntry('src/app/api/things/route.ts')).toBe(true)
    expect(isAppEntry('src/app/things/helper.ts')).toBe(false)
    expect(isConfigEntry('next.config.ts')).toBe(true)
    expect(isTestFile('tests/lib/one.test.ts')).toBe(true)
    expect(addressOf(page)).toBe('/things/[id]')
  })
})
