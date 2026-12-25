/**
 * 통합 리포트 CSS — 폰에서 글자가 끊기거나 덮이던 두 곳.
 *  - 테마 오른쪽 이름표('Unrelated')가 줄어들며 'Unrel / ated' 로 끊겼다.
 *  - '쉽게 풀이' 상자의 위 여백이 음수라 바로 위 문단의 마지막 줄을 덮었다.
 */
import fs from 'node:fs'
import { describe, it, expect } from 'vitest'

const css = fs
  .readFileSync('src/components/report/integrated/IntegratedReport.module.css', 'utf-8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector: string) => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? ''

describe('통합 리포트 — 폰 배치', () => {
  it('이름표는 줄어들지 않는다', () => {
    expect(rule('.themeBadge')).toMatch(/flex:\s*none|flex-shrink:\s*0/)
  })

  it('"쉽게 풀이" 상자는 위 문단을 덮지 않는다', () => {
    expect(rule('.explain')).toMatch(/margin:\s*\d+px/)
  })
})
