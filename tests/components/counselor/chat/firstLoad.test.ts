import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()

/** What a file takes from others when it loads. Types and import() are not part of that. */
function takenBy(file: string): string[] {
  const code = readFileSync(file, 'utf8')
  const froms = code.matchAll(
    /^(?:import|export)\s+(?!type\b)([^'";]*?)\s*(?:from\s+)?['"]([^'"\n]+)['"]/gm
  )
  return [...froms].flatMap(([, names, from]) => {
    const onlyTypes = /^\{(?:\s*type\s[^,}]+,?)+\s*\}$/.test(names)
    return onlyTypes ? [] : (fileOf(from, file) ?? [])
  })
}

function fileOf(from: string, by: string): string | null {
  const base = from.startsWith('@/')
    ? join(ROOT, 'src', from.slice(2))
    : from.startsWith('.')
      ? join(dirname(by), from)
      : null
  if (!base) return null
  const tries = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
  return tries.find((path) => existsSync(path) && statSync(path).isFile()) ?? null
}

/** Every own file that comes with the first load of a page. */
function firstLoadOf(folder: string): string[] {
  const seen = new Set(['page.tsx', 'loading.tsx'].map((file) => join(ROOT, folder, file)))
  for (const file of seen) {
    if (/\.tsx?$/.test(file)) for (const next of takenBy(file)) seen.add(next)
  }
  return [...seen].map((file) => relative(ROOT, file))
}

describe.each(['src/app/destiny-counselor', 'src/app/compatibility/counselor'])(
  'the first load of %s',
  (folder) => {
    const files = firstLoadOf(folder)

    it('has the chat in it', () => {
      expect(files).toContain('src/components/counselor/chat/Thread.tsx')
      expect(files).toContain('src/components/counselor/chat/Composer.tsx')
      expect(files).toContain('src/hooks/useClarifierCard.ts')
    })

    it('leaves out what is big and seldom opened: 78 cards, the chart dictionary, windows', () => {
      const big =
        /lib\/tarot\/data|lib\/chart-dictionary|InlineTarotModal|ClarifierCardModal|CompatChartModal|chat\/(?:BirthWindow|PairWindow)/
      expect(files.filter((file) => big.test(file))).toEqual([])
    })
  }
)
