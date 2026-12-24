// @vitest-environment node
/**
 * No file that nobody uses, and no test that tests nothing.
 * A source file counts as used when a page, route, script or settings file reaches it; tests do
 * not count. The few files that wait for another branch are listed with the reason in
 * docs/code-map/areas.json ("unreached"). A script counts as known when a command, a
 * document or another file names it.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadCodeMap } from '../../scripts/docs/codeMap'
import { unknownScripts, unusedSources } from '../../scripts/docs/codeMapCheck'
import { buildImportGraph, type ImportGraph } from '../../scripts/docs/importGraph'

const root = process.cwd()
let graph: ImportGraph

beforeAll(() => {
  graph = buildImportGraph(root)
}, 120_000)

/** These run apart from `npm test`, against a server or a database. */
const RUN_APART = /^tests\/(e2e|integration|performance)\//
const HELPERS = /^tests\/(setup|helpers|mocks)/
/** Such a test opens files or starts a program instead of importing the code. */
const OPENS_FILES = /readFile|readdir|existsSync|execFile|execSync|spawn/

function testsWithoutCode(of: ImportGraph): string[] {
  return of.files.filter((file) => {
    if (!/^tests\/.*\.(test|spec)\.tsx?$/.test(file) || RUN_APART.test(file)) {
      return false
    }
    const loads = [...(of.imports.get(file) ?? [])].filter((target) => !HELPERS.test(target))
    return loads.length === 0 && !OPENS_FILES.test(of.text.get(file) ?? '')
  })
}

describe('source files', () => {
  it('are all used by a page, route, script or settings file', () => {
    const problems = unusedSources(loadCodeMap(root), graph)
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('are reported when only a test uses them', () => {
    const file = 'src/lib/config/onlyTested.ts'
    const test = 'tests/lib/config/onlyTested.test.ts'
    const changed: ImportGraph = {
      ...graph,
      files: [...graph.files, file, test],
      imports: new Map([...graph.imports, [test, new Set([file])]]),
      runtime: new Map([...graph.runtime, [test, new Set([file])]]),
    }
    expect(unusedSources(loadCodeMap(root), changed).join('\n')).toContain(
      `${file} is used by no page, route, script or settings file`
    )
  })
})

describe('the exceptions', () => {
  const file = 'src/lib/waiting/engine.ts'
  const changed = (): ImportGraph => ({ ...graph, files: [...graph.files, file] })
  /** Only what is said about the made-up file: a real unused file is the business of the test above. */
  const said = (of: ImportGraph, entry: string, goesWith?: string) => {
    const data = loadCodeMap(root)
    const unreached = [...data.unreached, { path: entry, why: 'waits', goesWith }]
    return unusedSources({ ...data, unreached }, of)
      .filter((problem) => problem.includes('src/lib/wait'))
      .join('\n')
  }

  it('cover a file or a whole folder', () => {
    expect(said(changed(), file)).toBe('')
    expect(said(changed(), 'src/lib/waiting')).toBe('')
    expect(said(changed(), 'src/lib/wait')).toContain(`${file} is used by no page`)
  })

  it('go when they are no longer needed, unless another branch settles them', () => {
    expect(said(graph, 'src/lib/waiting')).toContain('still names src/lib/waiting')
    expect(said(graph, 'src/lib/waiting', 'claude/later')).toBe('')
  })
})

describe('scripts', () => {
  it('are all named by a command, a document or another file', () => {
    const problems = unknownScripts(root, graph)
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('are reported when nobody names them', () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'scripts-'))
    const code = {
      'scripts/one.mjs': `import './part.ts'`,
      'scripts/part.ts': '',
      'scripts/lonely.ts': '// npx tsx scripts/lonely.ts',
      'src/lib/table.ts': '// Made by scripts/table.py. Do not edit.',
    }
    const files = {
      ...code,
      'package.json': '{ "scripts": { "one": "node scripts/one.mjs" } }',
      'vercel.json': '{ "buildCommand": "node scripts/live.mjs" }',
      '.husky/pre-commit': 'node scripts/hook.mjs',
      '.github/workflows/ci.yml': 'run: node scripts/ci.mjs',
      'README.md': 'Start `scripts/zero.sh`.',
      'docs/how.md': 'Start `scripts/two.sh`.',
      'tests/README.md': 'Start `scripts/three.sh`.',
      'docs/archive/old.md': 'Start `scripts/forgotten.sh`.',
    }
    const others = 'live.mjs hook.mjs ci.mjs zero.sh two.sh three.sh table.py forgotten.sh'
    others.split(' ').forEach((name) => Object.assign(files, { [`scripts/${name}`]: '' }))
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.join(project, path.dirname(file)), { recursive: true })
      fs.writeFileSync(path.join(project, file), text)
    }
    const loads = new Map([['scripts/one.mjs', new Set(['scripts/part.ts'])]])
    const found = unknownScripts(project, {
      files: Object.keys(code),
      imports: loads,
      runtime: loads,
      text: new Map(Object.entries(code)),
    })
    fs.rmSync(project, { recursive: true, force: true })
    expect(found.map((problem) => problem.split(':')[0]).sort()).toEqual([
      'scripts/forgotten.sh',
      'scripts/lonely.ts',
    ])
  })
})

describe('tests', () => {
  it('all look at code of this project', () => {
    const problems = testsWithoutCode(graph).map(
      (file) =>
        `${file} loads nothing from src or scripts, so it stays green whatever happens to the code. Import what it is about, or delete it.`
    )
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('that check a copy of the code are found', () => {
    const file = 'tests/lib/copy.test.ts'
    const changed: ImportGraph = {
      files: [file],
      imports: new Map([[file, new Set(['tests/helpers/user.ts'])]]),
      runtime: new Map(),
      text: new Map([[file, 'const add = (a, b) => a + b; expect(add(1, 1)).toBe(2)']]),
    }
    expect(testsWithoutCode(changed)).toEqual([file])
    expect(fs.existsSync(path.join(root, file))).toBe(false)
  })
})
