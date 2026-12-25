import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// public/manifest.json 은 사이트를 폰·컴퓨터에 설치할 때 브라우저가 보여 주는 이름·설명·색이다.
// 홈과 다른 말을 하면 안 된다 — 같은 이름, 같은 이야기(사주 + 점성), 같은 색.
const read = (file: string) => readFileSync(path.resolve(__dirname, '../..', file), 'utf8')
const manifest = JSON.parse(read('public/manifest.json')) as {
  name: string
  short_name: string
  description: string
  theme_color: string
  background_color: string
}
const layout = read('src/app/layout.tsx')

describe('public/manifest.json', () => {
  it('says what the site is: saju and astrology', () => {
    expect(manifest.description).toMatch(/\bsaju\b/i)
    expect(manifest.description).toMatch(/\bastrology\b/i)
  })

  it('does not promise care, healing or psychology', () => {
    expect(manifest.description).not.toMatch(
      /mental|care|heal|diagnos|psycholog|therap|spiritual|platform/i
    )
  })

  it('stays short enough to be read in an install window', () => {
    expect(manifest.description.length).toBeLessThanOrEqual(160)
  })

  it('has the name and the colour of the site', () => {
    const brand = layout.match(/apple-mobile-web-app-title" content="([^"]+)"/)?.[1]
    // <html> 바탕색 — 설치한 앱의 첫 화면이 페이지로 넘어갈 때 색이 튀지 않게 같아야 한다.
    const colour = layout.match(/backgroundColor: '([^']+)'/)?.[1]
    expect(brand).toBeTruthy()
    expect(colour).toBeTruthy()
    expect(manifest.short_name).toBe(brand)
    expect(manifest.name.startsWith(String(brand))).toBe(true)
    expect(manifest.theme_color).toBe(colour)
    expect(manifest.background_color).toBe(colour)
  })
})
