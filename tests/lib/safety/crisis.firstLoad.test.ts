/**
 * The word list of the help check is big, so no page may carry it in its first load: a client file
 * reaches it only through `import()` (src/hooks/useHelpFirst.ts).
 *
 * The walk starts at every route file, takes each client module that a route imports, and follows
 * the static imports from there. `import()` and `import type` end the walk.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(process.cwd(), 'src')
const WORD_LIST = ['lib/safety/crisis.ts', 'lib/safety/crisisPhrases.ts']
const ROUTE_FILE =
  /^(page|layout|template|loading|error|global-error|not-found|default|instrumentation-client)\.tsx?$/
const STATIC_IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[\w*\s{},$]*?\s*from\s*)?['"]([^'"]+)['"]/g

const read = new Map<string, { client: boolean; imports: string[] }>()

function resolveFile(from: string, name: string): string | null {
  const base = name.startsWith('@/')
    ? join(SRC, name.slice(2))
    : name.startsWith('.')
      ? resolve(dirname(from), name)
      : null
  if (!base) return null
  const tries = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
  return tries.find((f) => /\.tsx?$/.test(f) && existsSync(f) && statSync(f).isFile()) ?? null
}

function moduleOf(file: string) {
  let found = read.get(file)
  if (!found) {
    const code = readFileSync(file, 'utf8')
    found = {
      client: /^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*['"]use client['"]/.test(code),
      imports: [...code.matchAll(STATIC_IMPORT)]
        .map((m) => resolveFile(file, m[1]))
        .filter((f): f is string => !!f),
    }
    read.set(file, found)
  }
  return found
}

function walk(starts: string[]): Set<string> {
  const seen = new Set(starts)
  for (const file of seen) for (const next of moduleOf(file).imports) seen.add(next)
  return seen
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return routeFiles(path)
    return ROUTE_FILE.test(entry.name) ? [path] : []
  })
}

describe('first load of every page', () => {
  it('does not carry the word list of the help check', () => {
    const routes = routeFiles(join(SRC, 'app'))
    const firstLoad = walk([...walk(routes)].filter((file) => moduleOf(file).client))
    const names = [...firstLoad].map((file) => relative(SRC, file))

    // The walk works: it finds the boxes and the check itself, and most of the client code.
    expect(names).toEqual(
      expect.arrayContaining([
        'components/counselor/chat/Composer.tsx',
        'components/tarot/TarotChatScreen.tsx',
        'hooks/useHelpFirst.ts',
        'lib/safety/crisisMessage.ts',
      ])
    )
    expect(names.length).toBeGreaterThan(200)
    expect(names.filter((name) => WORD_LIST.includes(name))).toEqual([])
  })

  it('would notice a static import', () => {
    const code = `import { x } from './a'\nimport type { T } from './t'\nexport * from './b'\nimport './c'\nconst d = () => import('./d')\nimport {\n  one,\n  type Two,\n} from './e'\n`
    expect([...code.matchAll(STATIC_IMPORT)].map((m) => m[1])).toEqual(['./a', './b', './c', './e'])
  })
})
