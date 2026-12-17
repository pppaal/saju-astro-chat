/**
 * 소스에 날 NUL 바이트(0x00)가 들어가면 git/GitHub 가 파일을 바이너리로 보고 diff·리뷰가 안 된다
 * (tarot/followup 라우트의 contentTagFor 해시 구분자가 그랬다). 런타임 문자열이 필요하면 이스케이프
 * (`\u0000`)로 쓴다 — 같은 문자열이라 해시 값도 같다.
 */
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(path))
    else if (/\.(ts|tsx|js|mjs|json|css|md)$/.test(entry.name)) out.push(path)
  }
  return out
}

describe('source text files', () => {
  it('contain no raw NUL bytes (git would treat them as binary)', () => {
    const withNul = sourceFiles(join(process.cwd(), 'src')).filter((p) =>
      readFileSync(p).includes(0)
    )
    expect(withNul).toEqual([])
  })

  it('the tarot follow-up content tag keeps its NUL separator as an escape', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/tarot/followup/route.ts'), 'utf8')
    expect(src).toContain('`${question}\\u0000${cardSig}`')
  })
})
