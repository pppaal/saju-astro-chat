// tests/a11y/modalDialogs.test.ts
//
// 모든 모달 대화상자(aria-modal="true")는 공용 useFocusTrap 하나로 키보드 · 보조기기 동작을 얻는다(M1):
// 포커스를 안으로 · Tab/Shift+Tab 순환 · 바깥 inert · Esc(닫을 수 있는 모달) · 닫히면 연 자리로.
// 동작은 tests/hooks/useFocusTrap.test.tsx 가 보고, 여기선 소스를 TypeScript 파서로 읽어
//   - aria-modal="true" 를 그리는 파일이 모두 useFocusTrap 을 부르고 그 ref 를 JSX 에 다는지,
//   - 닫을 수 있는 모달이 Esc 처리(onEscape 또는 같은 파일의 Escape 처리기)를 갖는지,
//   - 화면 아래 겹층(동의 배너 등)이 모달 아래로 숨는 규칙이 z-index 숫자에 기대지 않는지
// 를 지킨다. 예전엔 /compatibility 의 로그인 모달이 포커스를 옮기지도 가두지도 않아 Tab 이 뒤의 폼만
// 돌았고, 동의 배너는 '모든 모달은 z 60 이상' 이라는 가정으로만 모달 밑에 깔렸다.

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import ts from 'typescript'

const ROOT = path.resolve(__dirname, '../..')
const SRC = path.join(ROOT, 'src')

/** 막는 모달 — 닫기가 없다(Esc 로 닫히면 안 된다). 나머지는 모두 Esc 로 닫힌다. */
const BLOCKING_MODALS = new Map<string, string>([
  ['src/components/legal/LegalConsentModal.tsx', '약관 동의 전엔 화면을 잠근다(PIPA)'],
  [
    'src/app/compatibility/counselor/CompatPersonPickerModal.tsx',
    '궁합 상담사의 필수 입력 — onClose 가 없다',
  ],
])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return name.endsWith('.tsx') ? [full] : []
  })
}

type ModalFile = {
  file: string
  ariaModalTrue: number
  /** useFocusTrap(...) 를 받은 변수 이름. */
  trapRefs: string[]
  /** ref={x} 로 JSX 에 단 이름. */
  jsxRefs: string[]
  /** useFocusTrap(..., { onEscape }) 를 넘겼다. */
  passesOnEscape: boolean
  /** 같은 파일에 'Escape' 키 처리 또는 useModalDismiss(Esc 포함 공용 훅)가 있다. */
  ownEscape: boolean
}

function scan(file: string): ModalFile | null {
  const text = readFileSync(file, 'utf8')
  if (!text.includes('aria-modal')) return null
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const result: ModalFile = {
    file: rel,
    ariaModalTrue: 0,
    trapRefs: [],
    jsxRefs: [],
    passesOnEscape: false,
    ownEscape: /['"]Escape['"]/.test(text) || /\buseModalDismiss\(/.test(text),
  }
  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(sf)
      const init = node.initializer
      if (name === 'aria-modal' && init) {
        const value = ts.isStringLiteral(init)
          ? init.text
          : ts.isJsxExpression(init) && init.expression
            ? init.expression.getText(sf)
            : ''
        if (value === 'true' || value === "'true'") result.ariaModalTrue++
      }
      if (name === 'ref' && init && ts.isJsxExpression(init) && init.expression) {
        result.jsxRefs.push(init.expression.getText(sf))
      }
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      node.initializer.expression.getText(sf) === 'useFocusTrap'
    ) {
      result.trapRefs.push(node.name.getText(sf))
      const opts = node.initializer.arguments[1]
      if (
        opts &&
        ts.isObjectLiteralExpression(opts) &&
        opts.properties.some((p) => p.name?.getText(sf) === 'onEscape')
      ) {
        result.passesOnEscape = true
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return result.ariaModalTrue > 0 ? result : null
}

const modals = sourceFiles(SRC)
  .map(scan)
  .filter((m): m is ModalFile => m !== null)

describe('모달 대화상자는 모두 공용 useFocusTrap 을 쓴다 (M1)', () => {
  it('src 의 aria-modal="true" 를 실제로 찾는다', () => {
    expect(modals.length).toBeGreaterThanOrEqual(18)
    expect(modals.map((m) => m.file)).toContain('src/components/auth/LoginRequiredModal.tsx')
  })

  it.each(modals.map((m) => [m.file, m] as const))(
    '%s — useFocusTrap 의 ref 를 대화상자에 단다',
    (_file, m) => {
      expect(m.trapRefs.length, 'useFocusTrap() 호출').toBeGreaterThan(0)
      for (const ref of m.trapRefs) expect(m.jsxRefs, `ref={${ref}} 를 JSX 에`).toContain(ref)
    }
  )

  it.each(modals.map((m) => [m.file, m] as const))(
    '%s — 닫을 수 있으면 Esc 로 닫히고, 막는 모달은 Esc 처리가 없다',
    (file, m) => {
      const escapes = m.passesOnEscape || m.ownEscape
      expect(escapes, BLOCKING_MODALS.get(file) ?? 'Esc 로 닫혀야 한다').toBe(
        !BLOCKING_MODALS.has(file)
      )
    }
  )

  it('막는 모달 목록은 실제로 있는 모달만 가리킨다', () => {
    const files = new Set(modals.map((m) => m.file))
    for (const file of BLOCKING_MODALS.keys()) expect(files.has(file), file).toBe(true)
  })
})

describe('모달이 열린 동안 화면 아래 겹층은 z-index 숫자와 무관하게 숨는다 (M1)', () => {
  const css = readFileSync(path.join(SRC, 'app/globals.css'), 'utf8')
  // 주석을 걷어 내고 규칙만 본다.
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const modalOpenRules = Array.from(
    rules.matchAll(/([^{}]*:has\(\[aria-modal='true'\]\)[^{}]*)\{([^}]*)\}/g)
  ).map(([, selector, body]) => ({ selector: selector.trim(), body: body.trim() }))

  it('겹층([data-bottom-overlay])을 visibility: hidden 으로 — 그리지도, Tab · 보조기기로 닿지도 않게', () => {
    const overlayRules = modalOpenRules.filter((r) => r.selector.includes('[data-bottom-overlay]'))
    expect(overlayRules).toHaveLength(1)
    expect(overlayRules[0].body).toMatch(/visibility:\s*hidden/)
    // 겹층 자신이 모달이면 스스로를 숨기지 않는다.
    expect(overlayRules[0].selector).toContain(":not([aria-modal='true'])")
  })

  it("'모든 모달은 z 60 이상' 가정이 없다 — 모달이 열렸을 때 겹층의 z-index 를 바꾸지 않는다", () => {
    for (const rule of modalOpenRules) expect(rule.body, rule.selector).not.toMatch(/z-index/)
  })
})
