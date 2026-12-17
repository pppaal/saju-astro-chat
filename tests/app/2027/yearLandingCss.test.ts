/**
 * FX-07 — /2027 첫 화면 · 계산 실패 화면의 큰 버튼이 폰에서 25px 띠로 줄던 회귀를 막는다.
 * yearCalendar.module.css 의 모바일 되돌림(`.root button:not(...)`, 특이도 0-4-1)이 min-height · padding 을
 * 0 으로 만들기 때문에, YearLanding 이 버튼에 쓰는 클래스는 같은 미디어 쿼리 안에서, 되돌림보다 뒤에,
 * 같은 꼴(0-4-1)로 높이와 패딩을 다시 줘야 한다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')
const CSS = read('src/components/yearReport/yearCalendar.module.css')
const TSX = read('src/app/2027/YearLanding.tsx')
const RESET = '.root button:not(.btn-primary):not(.btn-ghost):not(.btn-soft)'

/** `open` 위치의 `{` 와 짝이 맞는 `}` 까지의 본문. */
function braceBody(src: string, open: number): string {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i)
  }
  throw new Error('unbalanced braces')
}

/** 되돌림 규칙을 담은 `@media (max-width: 768px)` 블록 본문. */
function mobileResetBlock(): string {
  const at = CSS.indexOf(RESET)
  expect(at).toBeGreaterThan(-1)
  const media = CSS.lastIndexOf('@media (max-width: 768px)', at)
  expect(media).toBeGreaterThan(-1)
  const body = braceBody(CSS, CSS.indexOf('{', media))
  expect(body).toContain(RESET)
  return body
}

/** 선택자 목록에 `sel` 이 들어 있는 첫 규칙의 위치와 본문. */
function ruleFor(src: string, sel: string): { at: number; body: string } | null {
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const selectors = m[1]
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split(',')
      .map((s) => s.trim())
    if (selectors.includes(sel)) return { at: m.index, body: m[2] }
  }
  return null
}

const prop = (body: string, name: string) =>
  body.match(new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+);`))?.[1]?.trim() ?? ''

/** YearLanding 의 <button> 에 붙는 styles.X 클래스 이름들. */
function buttonClasses(): string[] {
  const names = new Set<string>()
  for (const m of TSX.matchAll(/<button\b[^>]*?className=\{styles\.(\w+)\}/g)) names.add(m[1])
  return [...names]
}

describe('/2027 landing buttons keep their tap size on phones (FX-07)', () => {
  it('YearLanding renders its CTAs as landingBtn / landingBtnGhost buttons', () => {
    expect(buttonClasses().sort()).toEqual(['landingBtn', 'landingBtnGhost'])
  })

  it.each(['landingBtn', 'landingBtnGhost'])(
    '.%s is re-padded inside the 768px reset, after it, at the same specificity',
    (cls) => {
      const block = mobileResetBlock()
      const reset = block.indexOf(RESET)
      const rule = ruleFor(block, `.root button.${cls}:not(.btn-ghost):not(.btn-soft)`)
      expect(rule, `no mobile rule for .${cls}`).not.toBeNull()
      expect(rule!.at).toBeGreaterThan(reset)
      expect(parseFloat(prop(rule!.body, 'min-height'))).toBeGreaterThanOrEqual(44)
      const pad = prop(rule!.body, 'padding')
      expect(pad).not.toBe('')
      expect(pad.split(/\s+/).some((v) => parseFloat(v) > 0)).toBe(true)
    }
  )

  it('the desktop base rule still sets the same 52px height', () => {
    const base = ruleFor(CSS, '.landingBtn')
    expect(base).not.toBeNull()
    expect(prop(base!.body, 'min-height')).toBe('52px')
    expect(prop(base!.body, 'padding')).toBe('0 22px')
  })
})
