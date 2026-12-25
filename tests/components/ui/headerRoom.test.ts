/**
 * 떠 있는 공용 머리글(폰에서 높이 56px)이 밝은 페이지의 첫 줄을 덮지 않게 — 위 여백이 그보다 커야 한다.
 * /year-report 는 머리글이 카드 위에, /compatibility/free 는 '← Free tools' 위에 얹혀 있었다.
 */
import fs from 'node:fs'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(p, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')
const HEADER_PX = 56

/** `.cls { … }` 의 위 여백(px) — padding 한 줄이거나 padding-top. */
function topPadding(css: string, cls: string): number {
  const body = new RegExp(`\\.${cls}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
  return Number(/padding(?:-top)?:\s*(\d+)px/.exec(body)?.[1] ?? 0)
}

describe('머리글 아래 여백', () => {
  it('/year-report 목록', () => {
    const page = read('src/app/year-report/page.tsx')
    const css = read('src/app/year-report/[id]/report.module.css')
    const mains = page.match(/<main className=[^>]*>/g) ?? []
    expect(mains.length).toBeGreaterThan(0)
    for (const main of mains) expect(main).toContain('styles.underSiteHeader')
    expect(topPadding(css, 'underSiteHeader')).toBeGreaterThan(HEADER_PX)
  })

  it('/compatibility/free', () => {
    const css = read('src/app/compatibility/free/freeCompat.module.css')
    expect(topPadding(css, 'container')).toBeGreaterThan(HEADER_PX)
  })
})
