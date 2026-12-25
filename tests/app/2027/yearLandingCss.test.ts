/**
 * FX-07 — /2027 첫 화면 · 계산 실패 화면의 큰 버튼이 폰에서 25px 띠로 줄던 회귀를 막는다.
 * globals.css 가 폰에서 모든 버튼에 크기와 패딩을 주고, 이 화면은 그것을 되돌린다. 그 되돌림이 큰 버튼까지
 * 덮었던 것이 원인이다. 이제 되돌림은 Press(달 · 날 · 줄)에만 걸리고, 버튼은 모두 사이트의 Button 이다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')
const CSS = read('src/components/yearReport/yearCalendar.module.css')
const FOLDERS = ['src/app/2027', 'src/components/yearReport', 'src/app/year-report/[id]']

describe('/2027 buttons keep their tap size on phones (FX-07)', () => {
  it('the landing uses the buttons of the site, which are at least 44px high', () => {
    const landing = read('src/app/2027/YearLanding.tsx')
    expect(landing.match(/<Button\b/g)?.length).toBeGreaterThanOrEqual(5)
    const site = read('src/components/site/site.module.css')
    const look = site.match(/\n\.button\.button\.button\.button \{([^}]*)\}/)?.[1] ?? ''
    expect(parseFloat(look.match(/min-height: (\d+)px/)?.[1] ?? '0')).toBeGreaterThanOrEqual(44)
  })

  it('no plain <button> but the one inside Press', () => {
    const plain = FOLDERS.flatMap((dir) =>
      fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.tsx'))
        .filter((f) => /<button\b/.test(read(`${dir}/${f}`)))
        .map((f) => `${dir}/${f}`)
    )
    expect(plain).toEqual(['src/components/yearReport/ui.tsx'])
    expect(read('src/components/yearReport/ui.tsx').match(/<button\b/g)).toHaveLength(1)
  })

  it('only .press undoes the size that globals.css gives every button', () => {
    const undone = [
      ...CSS.matchAll(/([^{}]+)\{[^{}]*min-(?:height|width): (?:var\(--tall, )?0[^{}]*\}/g),
    ]
      .map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim())
      .filter((sel) => !sel.startsWith('.pillarCell'))
    expect(undone).toEqual(['.press.press.press.press'])
  })
})
