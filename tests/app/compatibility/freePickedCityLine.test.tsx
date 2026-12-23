/**
 * 고른 출생지 한 줄("Birth place: …")이 밝은 카드에서도 보이는지(사이트 점검 FX-05).
 *
 * 공용 BirthInfoFields 의 기본 hint 색은 다크 카드용 연한 글씨다. classes 를 넘기는 모든 호출처가
 * 어두운 hint 색을 넘기는지 소스에서 확인한다(모두 흰 모달·크림 카드 같은 밝은 면이라 연한 글씨면
 * 안 보인다). 무료 궁합은 이제 자기 도시 칸을 쓴다(components/compatibility/couple/CityField).
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

// ── 소스 가드: classes 로 폼을 다시 칠하는 곳은 모두 어두운 hint 를 넘긴다 ─────────
function walk(dir: string, out: string[] = []): string[] {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(p, out)
    else if (/\.tsx$/.test(ent.name)) out.push(p)
  }
  return out
}

// WCAG 상대 휘도 — 0 검정 ~ 1 흰색.
function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const full =
    n.length === 3
      ? n
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : n
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

describe('BirthInfoFields 호출처 hint 가드', () => {
  const root = path.resolve(__dirname, '../../../src')
  const callers = walk(root).filter((f) => {
    if (f.endsWith(path.join('components', 'birth', 'BirthInfoFields.tsx'))) return false
    const src = fs.readFileSync(f, 'utf8')
    return /<BirthInfoFields[\s\S]*?classes=/.test(src)
  })

  it('classes 를 넘기는 호출처가 있다(가드가 비어 있지 않음)', () => {
    const rel = callers.map((f) => path.relative(root, f).split(path.sep).join('/')).sort()
    expect(rel).toEqual(
      expect.arrayContaining([
        'app/(main)/components/BirthInfoModal.tsx',
        'app/compatibility/components/form/PersonCard.tsx',
        'app/profile/components/CircleAddModal.tsx',
        'app/profile/components/ProfileEditModal.tsx',
      ])
    )
  })

  it.each(callers.map((f) => [path.relative(root, f), f]))(
    '%s — 밝은 면 위 어두운 hint 색(대비 4.5:1 이상)',
    (_rel, file) => {
      const src = fs.readFileSync(file, 'utf8')
      const m = src.match(/hint:\s*'text-\[(#[0-9a-fA-F]{3,6})\]'/)
      expect(m, 'hint 클래스가 없음 — 고른 출생지 줄이 기본 연한 글씨로 남는다').not.toBeNull()
      // 흰 바탕(#ffffff) 기준 대비 — 크림(#fcfbf7)도 사실상 같다.
      const contrast = (1 + 0.05) / (luminance(m![1]) + 0.05)
      expect(contrast).toBeGreaterThanOrEqual(4.5)
    }
  )
})
