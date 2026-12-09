// 어드민 탭 제목 — 페이지마다 고유한 title 을 내보내고, 레이아웃이 어드민 전용
// 템플릿을 쓰는지 소스 기준으로 확인한다(여러 탭을 열어도 구분되게).
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const ADMIN_DIR = path.join(process.cwd(), 'src/app/admin')
// 다른 페이지로 바로 넘기는 옛 주소 — 화면이 없으니 제목도 필요 없다.
const REDIRECT_ONLY = new Set(['grant-credits/page.tsx', 'refunds/page.tsx'])

function pages(dir: string, rel = ''): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    const r = rel ? `${rel}/${name}` : name
    if (statSync(full).isDirectory()) return pages(full, r)
    return name === 'page.tsx' ? [r] : []
  })
}

describe('admin page titles', () => {
  it('gives every admin page its own title', () => {
    const titles = new Map<string, string>()
    for (const rel of pages(ADMIN_DIR)) {
      if (REDIRECT_ONLY.has(rel)) continue
      const src = readFileSync(path.join(ADMIN_DIR, rel), 'utf8')
      const m = src.match(/export const metadata: Metadata = \{ title: '([^']+)' \}/)
      expect(m, `${rel} has no metadata title`).not.toBeNull()
      titles.set(rel, m![1])
    }
    expect(titles.size).toBeGreaterThanOrEqual(15)
    expect(new Set(titles.values()).size).toBe(titles.size)
  })

  it('uses an admin title template instead of the public site title', () => {
    const src = readFileSync(path.join(ADMIN_DIR, 'layout.tsx'), 'utf8')
    expect(src).toContain("template: '%s · DestinyPal 관리자'")
  })
})
