/**
 * V9Scope — 포털 · navy 화면 안 v9 부품의 토큰 범위(S1a). tokens.root + display:contents 상자,
 * data-v9-scope 표지. data-surface 를 달지 않는다 — globals.css 의 html:has([data-surface='paper'])
 * 가 html · body 배경을 종이색으로 바꾸므로, 시트 하나 띄웠다고 navy 페이지 배경이 바뀌면 안 된다.
 * 글꼴 변수(--font-v9-*)는 루트 layout 의 <body> 에 있다(포털도 읽는다).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'
import V9Scope from '@/components/v9/V9Scope'
import V9Root from '@/components/v9/server/V9Root'

const ROOT = path.resolve(__dirname, '../../..')
const GLOBALS = readFileSync(path.join(ROOT, 'src/app/globals.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
)
const SCOPE_CSS = readFileSync(path.join(ROOT, 'src/components/v9/V9Scope.module.css'), 'utf8')
const LAYOUT = readFileSync(path.join(ROOT, 'src/app/layout.tsx'), 'utf8')

/** globals.css 의 html:has(...) 안쪽 선택자들 — html 배경을 바꾸는 조건. */
const PAPER_TRIGGERS = Array.from(
  new Set(Array.from(GLOBALS.matchAll(/html:has\(([^)]*\])\)/g)).map((m) => m[1]))
)

describe('V9Scope', () => {
  it('자식을 data-v9-scope 상자 안에 그린다(토큰 클래스 + 상자 없는 클래스)', () => {
    render(
      <V9Scope>
        <p>sheet child</p>
      </V9Scope>
    )
    const scope = screen.getByText('sheet child').parentElement as HTMLElement
    expect(scope).toHaveAttribute('data-v9-scope')
    // CSS 모듈 목은 클래스 이름을 그대로 돌려준다 — tokens.root 와 V9Scope.scope 두 개.
    expect(scope.className.split(/\s+/).filter(Boolean)).toHaveLength(2)
  })

  it('상자를 만들지 않는다(display: contents)', () => {
    expect(SCOPE_CSS).toMatch(/\.scope\s*\{[^}]*display:\s*contents/)
  })

  it('data-surface 를 달지 않는다 — html 배경(paper 규칙)이 켜지지 않는다', () => {
    expect(PAPER_TRIGGERS.length).toBeGreaterThan(0)
    const { container } = render(
      <V9Scope>
        <p>on a navy page</p>
      </V9Scope>
    )
    expect(container.querySelector('[data-surface]')).toBeNull()
    // html:has(X) 는 문서에 X 가 있을 때만 맞는다 — 어떤 트리거도 문서에 없다.
    for (const trigger of PAPER_TRIGGERS) {
      expect(document.querySelector(trigger), trigger).toBeNull()
    }
  })

  it('대조: V9Root 는 paper 트리거를 켠다(같은 검사가 실제로 잡는다)', () => {
    render(
      <V9Root>
        <p>paper page</p>
      </V9Root>
    )
    expect(PAPER_TRIGGERS.some((t) => document.querySelector(t) !== null)).toBe(true)
  })

  it('v9 글꼴 변수는 루트 layout 의 <body> 에 — 포털도 --font-v9-* 를 읽는다', () => {
    expect(LAYOUT).toMatch(/import \{ v9FontVars \} from '@\/app\/fonts\/v9'/)
    const body = LAYOUT.match(/<body[\s\S]*?className=\{`([\s\S]*?)`\}/)
    expect(body).not.toBeNull()
    expect(body![1]).toContain('${v9FontVars}')
  })
})
