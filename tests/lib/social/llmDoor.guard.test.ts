// tests/lib/social/llmDoor.guard.test.ts
//
// 가드: 소셜 코드의 Claude 호출은 전부 src/lib/social/llm.ts(예산 장부 예약·정산을
// 거치는 유일한 문)로만 나가야 한다. 다른 소셜 모듈이 callClaude / callClaudeStream 을
// 직접 import 하면 월 예산 가드를 우회해 상한($200)이 깨질 수 있으므로 CI 에서 막는다.
// spend.ts 는 isClaudeAvailable(키 존재 여부)만 쓸 수 있다.
//
// 소셜 에이전트도 같은 문을 쓴다: src/lib/social/agent 는 src/lib/social 아래라 이미 포함,
// 에이전트 라우트는 src/app/api/admin/social 아래, 어드민 화면은 src/app/admin/agent.
// 동적 import / require / re-export 로 우회하거나, Anthropic 엔드포인트·키 헤더를 직접
// 쓰는 것(raw fetch)도 막는다.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = process.cwd()
const SOCIAL_DIRS = [
  resolve(ROOT, 'src/lib/social'),
  resolve(ROOT, 'src/app/api/cron'),
  resolve(ROOT, 'src/app/api/admin/social'),
  resolve(ROOT, 'src/app/admin/agent'),
]

function sourceFiles(dir: string): string[] {
  // 아직 없는 폴더(UI 가 나중에 들어오는 경우)는 건너뛴다
  if (!existsSync(dir)) return []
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

const CLAUDE_SPEC = String.raw`(?:@\/lib\/llm\/claude|(?:\.\.\/)+llm\/claude)`

/** import('…/llm/claude') · require('…/llm/claude') · export … from '…/llm/claude' */
function claudeBypasses(src: string): string[] {
  const found: string[] = []
  if (new RegExp(String.raw`\bimport\s*\(\s*['"]${CLAUDE_SPEC}['"]`).test(src))
    found.push('dynamic import')
  if (new RegExp(String.raw`\brequire\s*\(\s*['"]${CLAUDE_SPEC}['"]`).test(src))
    found.push('require')
  if (
    new RegExp(
      String.raw`\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+['"]${CLAUDE_SPEC}['"]`
    ).test(src)
  ) {
    found.push('re-export')
  }
  return found
}

/** Anthropic API 를 직접 부르는 흔적 (raw fetch 로 장부를 우회). */
const RAW_API_MARKERS = ['api.anthropic.com', 'x-api-key'] as const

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

  it('covers the agent folder and the agent routes', () => {
    const rels = files.map((f) => relative(ROOT, f))
    expect(rels.some((r) => r.startsWith('src/lib/social/agent/'))).toBe(true)
    expect(rels.some((r) => r.startsWith('src/app/api/admin/social/agent/'))).toBe(true)
  })

  it('no dynamic import / require / re-export of the Claude client outside llm.ts', () => {
    const offenders: string[] = []
    for (const f of files) {
      const rel = relative(ROOT, f)
      if (ALLOWED[rel]?.includes('*ANY*')) continue
      const bad = claudeBypasses(readFileSync(f, 'utf8'))
      if (bad.length > 0) offenders.push(`${rel}: ${bad.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })

  it('no social file talks to the Anthropic API directly (endpoint or key header)', () => {
    const offenders: string[] = []
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      const hits = RAW_API_MARKERS.filter((m) => src.includes(m))
      if (hits.length > 0) offenders.push(`${relative(ROOT, f)}: ${hits.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })

  it('the bypass detectors catch what they claim to', () => {
    expect(claudeBypasses(`const m = await import('@/lib/llm/claude')`)).toEqual(['dynamic import'])
    expect(claudeBypasses(`const m = require("../../llm/claude")`)).toEqual(['require'])
    expect(claudeBypasses(`export { callClaude } from '@/lib/llm/claude'`)).toEqual(['re-export'])
    expect(claudeBypasses(`export * from '@/lib/llm/claude'`)).toEqual(['re-export'])
    expect(claudeBypasses(`import { callSocialAgentModel } from '@/lib/social/llm'`)).toEqual([])
    expect(claudeBypasses(`const ff = require('@ffmpeg-installer/ffmpeg')`)).toEqual([])
    expect(claudeImports(`import { callClaudeMessages } from '@/lib/llm/claude'`)).toEqual([
      'callClaudeMessages',
    ])
  })
})
