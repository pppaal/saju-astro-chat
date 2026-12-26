/** Follows the static imports of the source, for tests that lock what a file may pull in. */
import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()

/** 이 파일에서 시작해 정적 import 로 닿는 저장소 안 파일들(타입 import 는 빼고). */
export function staticImports(entry: string): Set<string> {
  const seen = new Set<string>()
  const visit = (file: string) => {
    if (seen.has(file)) return
    seen.add(file)
    if (!/\.tsx?$/.test(file)) return
    const src = readFileSync(path.join(root, file), 'utf8')
    // import … from '…' · import '…' · export … from '…' 만(코드 안의 import('…') 는 나중에 받는 것).
    const re =
      /^(?:import\s+(?!type\b)(?:[\w*{}\s,$]+?\sfrom\s+)?|export\s+[*{][\w*{}\s,$]*?\sfrom\s+)['"]([^'"]+)['"]/gm
    for (const m of src.matchAll(re)) {
      const spec = m[1]
      const base = spec.startsWith('@/')
        ? path.join('src', spec.slice(2))
        : spec.startsWith('.')
          ? path.join(path.dirname(file), spec)
          : null
      if (!base) continue
      const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
        (f) => {
          try {
            readFileSync(path.join(root, f))
            return true
          } catch {
            return false
          }
        }
      )
      if (hit) visit(hit)
    }
  }
  visit(entry)
  return seen
}
