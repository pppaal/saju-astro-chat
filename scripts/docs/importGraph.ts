/**
 * Who loads whom in this repo, read from the files themselves: no build, no network, two or
 * three seconds. Used by the code map (codeMap.ts), its guard test (tests/docs/code-map.test.ts)
 * and `npm run check:changed`.
 *
 * It follows: import, export from, import(), require(), vi.mock(), new URL('./x', …), and in
 * style files @import and composes. For import(`./cards/${id}.ts`) every file that fits counts.
 * It does not see a name that comes out of a variable alone, nor files opened by path (fs.readFile).
 */
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

export interface ImportGraph {
  /** Every file it read, from the repo root, with forward slashes, sorted. */
  files: string[]
  /** file -> the repo files it names, `import type` included. */
  imports: Map<string, Set<string>>
  /** The same without `import type` and vi.mock(): what is really loaded when the program runs. */
  runtime: Map<string, Set<string>>
  /** file -> its text (JSON files excepted). */
  text: Map<string, string>
}

/** Folders the graph reads. Generated and foreign code (public, android, .next) stays out. */
const FOLDERS = ['src', 'tests', 'e2e', 'scripts', 'eslint-rules']
const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/
const STYLE = /\.css$/
const JSON_FILE = /\.json$/
const TRY = [
  '',
  '.ts',
  '.tsx',
  '.mts',
  '.js',
  '.jsx',
  '.mjs',
  '.json',
  '.css',
  '/index.ts',
  '/index.tsx',
  '/index.js',
]

function listFiles(root: string): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') {
          walk(rel)
        }
      } else if (CODE.test(rel) || STYLE.test(rel) || JSON_FILE.test(rel)) {
        out.push(rel)
      }
    }
  }
  FOLDERS.filter((dir) => fs.existsSync(path.join(root, dir))).forEach(walk)
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && CODE.test(entry.name)) {
      out.push(entry.name)
    }
  }
  return out.sort()
}

/** `import type …`, `export type …` and `import { type A, type B }` leave nothing behind at run time. */
function isTypeOnly(text: string, literalStart: number): boolean {
  const before = text.slice(Math.max(0, literalStart - 4000), literalStart)
  if (/\(\s*['"`]?$/.test(before)) {
    return false // import('./x') and require('./x')
  }
  const start = Math.max(before.lastIndexOf('import '), before.lastIndexOf('export '))
  const statement = start < 0 ? '' : before.slice(start)
  if (/^(import|export)\s+type\s+[\w{*]/.test(statement)) {
    return true
  }
  const names = /^(?:import|export)\s*\{([^}]*)\}\s*from\s*['"]?$/.exec(statement)?.[1]
  const list = names?.split(',').map((name) => name.trim())
  return Boolean(list?.length) && list!.filter(Boolean).every((name) => name.startsWith('type '))
}

/** Calls that TypeScript does not report. It finds import() and require() itself, and none in a comment. */
const CALLS = /(importActual|new URL|vi\.mock|vi\.doMock)\(\s*['"`]([^'"`$]+)['"`]/g
/** Calls with a variable part in the name: `./cards/${id}.ts`. */
const OPEN_CALLS = /(?:import|require|importActual|new URL)\(\s*`([@.][^`]*\$\{[^`]*)`/g
const CSS_NAMES = /@import\s+(?:url\()?\s*['"]([^'"]+)['"]|composes:[^;]*from\s+['"]([^'"]+)['"]/g

/** '@/lib/x' and './x' as a path from the repo root, null for a package. */
function fromRoot(from: string, name: string): string | null {
  if (name.startsWith('@/')) {
    return `src/${name.slice(2)}`
  }
  return name.startsWith('.') ? path.posix.join(path.posix.dirname(from), name) : null
}

/** Every file that a name with variable parts may mean. */
function filesThatFit(files: string[], pattern: string): string[] {
  const parts = pattern.split(/\$\{[^}]*\}/)
  const fixed = parts.map((part) => part.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'))
  const fits = new RegExp(`^${fixed.join('[^/]+')}(\\.\\w+)?$`)
  return files.filter((file) => file.startsWith(parts[0]) && fits.test(file))
}

export function buildImportGraph(root: string): ImportGraph {
  const files = listFiles(root)
  const known = new Set(files)
  const resolve = (from: string, name: string): string | null => {
    const target = fromRoot(from, name)?.replace(/\?.*$/, '')
    if (!target) {
      return null
    }
    const found = TRY.map((end) => target + end).find((file) => known.has(file))
    if (found) {
      return found
    }
    const bare = target.replace(/\.(js|mjs)$/, '')
    return ['.ts', '.tsx', '.mts'].map((end) => bare + end).find((file) => known.has(file)) ?? null
  }

  const imports = new Map<string, Set<string>>()
  const runtime = new Map<string, Set<string>>()
  const text = new Map<string, string>()
  for (const file of files) {
    const all = new Set<string>()
    const live = new Set<string>()
    imports.set(file, all)
    runtime.set(file, live)
    if (JSON_FILE.test(file)) {
      continue
    }
    const source = fs.readFileSync(path.join(root, file), 'utf8')
    text.set(file, source)
    const add = (name: string, typeOnly: boolean) => {
      const target = resolve(file, name)
      if (target && target !== file) {
        all.add(target)
        if (!typeOnly) {
          live.add(target)
        }
      }
    }
    if (STYLE.test(file)) {
      for (const match of source.matchAll(CSS_NAMES)) {
        const name = match[1] ?? match[2]
        add(/^[@.]/.test(name) ? name : `./${name}`, false)
      }
      continue
    }
    for (const found of ts.preProcessFile(source, true, true).importedFiles) {
      add(found.fileName, isTypeOnly(source, found.pos))
    }
    for (const [, call, name] of source.matchAll(CALLS)) {
      add(name, call.startsWith('vi.'))
    }
    for (const [, name] of source.matchAll(OPEN_CALLS)) {
      for (const target of filesThatFit(files, fromRoot(file, name) ?? '\n')) {
        all.add(target)
        live.add(target)
      }
    }
  }
  return { files, imports, runtime, text }
}

/** Every file that is reached from `starts` (the starts included). */
export function reach(edges: Map<string, Set<string>>, starts: Iterable<string>): Set<string> {
  const seen = new Set(starts)
  const queue = [...seen]
  while (queue.length) {
    for (const next of edges.get(queue.pop()!) ?? []) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

/** The arrows turned round: file -> the files that name it. */
export function reversed(edges: Map<string, Set<string>>): Map<string, Set<string>> {
  const back = new Map<string, Set<string>>()
  for (const [from, targets] of edges) {
    for (const target of targets) {
      if (!back.has(target)) {
        back.set(target, new Set())
      }
      back.get(target)!.add(from)
    }
  }
  return back
}

export const isTestFile = (file: string): boolean =>
  /^(tests|e2e)\//.test(file) || /\.(test|spec)\.[a-z]+$/.test(file)

/** Files Next.js opens by itself, because of their name. */
const NEXT_FILES =
  /^src\/app\/(?:.*\/)?(page|layout|route|loading|error|not-found|global-error|template|default|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(ts|tsx|js)$/

export const isAppEntry = (file: string): boolean =>
  NEXT_FILES.test(file) ||
  /^src\/(proxy|middleware|instrumentation|instrumentation-client)\.(ts|js)$/.test(file)

/** Settings files in the root folder (next.config.ts, vitest.config.ts …) and the lint rules. */
export const isConfigEntry = (file: string): boolean =>
  !file.includes('/') || file.startsWith('eslint-rules/')

/** src/app/(main)/calendar/page.tsx -> /calendar */
export function addressOf(file: string): string {
  const folders = path.posix
    .dirname(file)
    .replace(/^src\/app\/?/, '')
    .split('/')
    .filter((part) => part && !/^\(.*\)$/.test(part))
  return `/${folders.join('/')}`
}
