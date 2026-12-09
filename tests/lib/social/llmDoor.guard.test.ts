// tests/lib/social/llmDoor.guard.test.ts
//
// 가드: 소셜 코드의 Claude 호출은 전부 src/lib/social/llm.ts(예산 장부 예약·정산을
// 거치는 유일한 문)로만 나가야 한다. 다른 소셜 모듈이 callClaude / callClaudeStream 을
// 직접 import 하면 월 예산 가드를 우회해 상한($200)이 깨질 수 있으므로 CI 에서 막는다.
// spend.ts 는 isClaudeAvailable(키 존재 여부)만 쓸 수 있다.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = process.cwd()
const SOCIAL_DIRS = [
  resolve(ROOT, 'src/lib/social'),
  resolve(ROOT, 'src/app/api/cron'),
  resolve(ROOT, 'src/app/api/admin/social'),
]

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

/** `import { a, b } from '@/lib/llm/claude'` (상대경로 포함) 의 import 이름들. */
function claudeImports(src: string): string[] {
  const names: string[] = []
  const re =
    /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"](?:@\/lib\/llm\/claude|(?:\.\.\/)+llm\/claude)['"]/g
  for (const m of src.matchAll(re)) {
    for (const part of m[1].split(',')) {
      const name = part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
      if (name) names.push(name)
    }
  }
  if (/import\s+\*\s+as\s+\w+\s+from\s+['"]@\/lib\/llm\/claude['"]/.test(src)) names.push('*')
  return names
}

const ALLOWED: Record<string, readonly string[]> = {
  'src/lib/social/llm.ts': ['*ANY*'],
  'src/lib/social/spend.ts': ['isClaudeAvailable'],
}

describe('social Claude calls go through src/lib/social/llm.ts only', () => {
  const files = SOCIAL_DIRS.flatMap(sourceFiles).filter((f) => {
    const rel = relative(ROOT, f)
    // cron 디렉터리는 소셜 크론만 본다(다른 크론은 이 가드의 대상이 아님).
    return !rel.startsWith('src/app/api/cron/') || rel.includes('/social-')
  })

  it('finds the social sources', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it('no other social module imports callClaude / callClaudeStream', () => {
    const offenders: string[] = []
    for (const f of files) {
      const rel = relative(ROOT, f)
      const names = claudeImports(readFileSync(f, 'utf8'))
      if (names.length === 0) continue
      const allowed = ALLOWED[rel]
      if (allowed?.includes('*ANY*')) continue
      const bad = names.filter((n) => !allowed?.includes(n))
      if (bad.length > 0) offenders.push(`${rel}: ${bad.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })
})
