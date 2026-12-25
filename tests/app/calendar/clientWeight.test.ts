/**
 * 캘린더 화면이 휴대폰에 보내는 자바스크립트 — 이 화면이 그리지 않는 큰 덩어리 둘이 다시 붙지 않게 잠근다.
 *   - 한국어 도시 · 지역 이름 표(gzip 약 145 KB): 생일 폼은 나라 이름만 쓴다(cityLabel.ts).
 *   - 예전 5 티어 화면(gzip 약 160 KB): 킬 스위치를 켠 화면만 받는다(preview/tierView.tsx).
 * 소스의 정적 import 를 따라가며 본다 — import('…') 는 그 화면을 그릴 때 받는 것이라 세지 않는다.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()

/** 이 파일에서 시작해 정적 import 로 닿는 저장소 안 파일들(타입 import 는 빼고). */
function staticImports(entry: string): Set<string> {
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

describe('what the birth form and the calendar page pull in', () => {
  it('the birth forms do not import the Korean city and region tables', () => {
    for (const [form, cityField] of [
      ['src/components/birth/paper/BirthStart.tsx', 'src/components/birth/paper/CityField.tsx'],
      ['src/app/(main)/components/BirthInfoModal.tsx', 'src/components/birth/paper/CityField.tsx'],
    ]) {
      const files = [...staticImports(form)]
      expect(files).toContain(cityField)
      expect(files.filter((f) => /(city|region)-names-kr\.json$/.test(f))).toEqual([])
    }
  })

  it('the calendar page does not import the old tier screens', () => {
    for (const page of ['src/app/calendar/page.tsx', 'src/app/calendar/preview/page.tsx']) {
      const files = [...staticImports(page)]
      expect(files).toContain('src/components/calendar/fortune/FortuneCalendar.tsx')
      expect(files.filter((f) => /components\/calendar\/tiers\/\w+Tier\.tsx$/.test(f))).toEqual([])
      expect(files).not.toContain('src/app/calendar/preview/PreviewClient.tsx')
    }
  })
})
