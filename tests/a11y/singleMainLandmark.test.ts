// tests/a11y/singleMainLandmark.test.ts
//
// 한 페이지에 <main> 랜드마크는 하나 — 루트 레이아웃(src/app/layout.tsx)의 <main id="main-content"> 뿐이다(D36).
// 페이지 · 클라이언트 · 공용 컴포넌트는 모두 그 안에서 그려지므로, 자기 <main> 을 또 그리면 중첩
// 랜드마크가 된다(axe landmark-no-duplicate-main · landmark-main-is-top-level, 엄격한 'main' 로케이터
// 실패). 로딩 뼈대(tests/components/branding/loadingLandmarks.test.tsx)보다 넓게, src 전체를 본다.
//
// 정규식 대신 TypeScript 파서로 JSX 를 읽는다 — 주석 · 문자열 속 '<main>' 은 걸리지 않고, JSX 태그 ·
// role="main" · createElement('main') 만 센다.

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import ts from 'typescript'

const ROOT = path.resolve(__dirname, '../..')
const SRC = path.join(ROOT, 'src')
const ROOT_LAYOUT = 'src/app/layout.tsx'

type Hit = { file: string; line: number; what: string }

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.(tsx|ts)$/.test(name) && !name.endsWith('.d.ts') ? [full] : []
  })
}

function attrString(attr: ts.JsxAttribute): string | null {
  const init = attr.initializer
  if (!init) return null
  if (ts.isStringLiteral(init)) return init.text
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)) {
    return init.expression.text
  }
  return null
}

/** 파일 하나의 <main> 요소 · role="main" · createElement('main') · id="main-content". */
function scan(file: string): { mains: Hit[]; mainContentIds: Hit[] } {
  const text = readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  const mains: Hit[] = []
  const mainContentIds: Hit[] = []
  if (!/main/.test(text)) return { mains, mainContentIds }

  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const at = (node: ts.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1

  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (node.tagName.getText(sf) === 'main') {
        mains.push({ file: rel, line: at(node), what: '<main>' })
      }
      for (const prop of node.attributes.properties) {
        if (!ts.isJsxAttribute(prop)) continue
        const name = prop.name.getText(sf)
        const value = attrString(prop)
        if (name === 'role' && value === 'main') {
          mains.push({ file: rel, line: at(prop), what: 'role="main"' })
        }
        if (name === 'id' && value === 'main-content') {
          mainContentIds.push({ file: rel, line: at(prop), what: 'id="main-content"' })
        }
      }
    }
    if (
      ts.isCallExpression(node) &&
      /(^|\.)createElement$/.test(node.expression.getText(sf)) &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      node.arguments[0].text === 'main'
    ) {
      mains.push({ file: rel, line: at(node), what: "createElement('main')" })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { mains, mainContentIds }
}

const results = sourceFiles(SRC).map(scan)
const allMains = results.flatMap((r) => r.mains)
const allMainContentIds = results.flatMap((r) => r.mainContentIds)
const fmt = (h: Hit) => `${h.file}:${h.line} ${h.what}`

describe('<main> 랜드마크는 루트 레이아웃 하나뿐 (D36)', () => {
  it('src 를 실제로 훑는다', () => {
    expect(results.length).toBeGreaterThan(500)
  })

  it('루트 레이아웃은 <main id="main-content"> 를 정확히 하나 그린다', () => {
    const inLayout = allMains.filter((h) => h.file === ROOT_LAYOUT)
    expect(inLayout.map(fmt)).toHaveLength(1)
    expect(inLayout[0].what).toBe('<main>')
    expect(allMainContentIds.map(fmt)).toEqual([
      `${ROOT_LAYOUT}:${inLayout[0].line} id="main-content"`,
    ])
  })

  it('건너뛰기 링크는 레이아웃의 <main> 으로 간다', () => {
    const layout = readFileSync(path.join(ROOT, ROOT_LAYOUT), 'utf8')
    expect(layout).toMatch(/<a\s+href="#main-content"/)
  })

  it('레이아웃 밖 어디에도 <main> · role="main" 이 없다', () => {
    // 레이아웃 안에서 그려지는 페이지는 <div>(제목 있는 영역이면 <section aria-labelledby>),
    // 로딩 · 확인 중 화면은 role="status" + aria-busy 를 쓴다.
    expect(allMains.filter((h) => h.file !== ROOT_LAYOUT).map(fmt)).toEqual([])
  })
})
