// tests/a11y/singleMainLandmark.test.ts
//
// 한 페이지에 <main> 랜드마크는 하나 — 루트 레이아웃(src/app/layout.tsx)의 <main id="main-content"> 뿐이다(D36).
// 페이지 · 클라이언트 · 공용 컴포넌트는 모두 그 안에서 그려지므로, 자기 <main> 을 또 그리면 중첩
// 랜드마크가 된다(axe landmark-no-duplicate-main · landmark-main-is-top-level, 엄격한 'main' 로케이터
// 실패). 로딩 뼈대(tests/components/branding/loadingLandmarks.test.tsx)보다 넓게, src 전체를 본다.
//
// 정규식 대신 TypeScript 파서로 JSX 를 읽는다 — 주석 · 문자열 속 '<main>' 은 걸리지 않고, JSX 태그 ·
// role="main" · createElement('main') 만 센다.
//
// 건너뛰기 링크(K1): 'Skip to main content' 는 레이아웃 <body> 의 첫 요소(SkipLink)이고, 폴백 href 는 그
// <main> 이다. 자기 상단 바 · 이동 경로(M1)를 <main> 안에 그리는 화면은 그 바로 뒤에 <SkipTarget /> 을
// 하나 두고, 링크는 그 자리로 포커스를 옮긴다 — 자리(data-skip-target)는 SkipTarget 만 달고, 쓰는 곳은
// 아래 목록뿐이다.

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import ts from 'typescript'

const ROOT = path.resolve(__dirname, '../..')
const SRC = path.join(ROOT, 'src')
const ROOT_LAYOUT = 'src/app/layout.tsx'

const SKIP_LINK = 'src/components/ui/SkipLink.tsx'
const SKIP_TARGET = 'src/components/ui/SkipTarget.tsx'
/**
 * <SkipTarget /> 을 그리는 곳 — 자기 상단 바(사이트 내비)를 루트 레이아웃의 <main> 안에 그리는 화면과,
 * <main> 맨 위에 이동 경로(breadcrumb <nav>)를 그리는 SEO 페이지(M1 — 이동 경로도 내비로 본다, owner
 * decision 21). 각 파일은 바 · 이동 경로 바로 뒤에 정확히 하나를 두고, 한 페이지엔 이 중 하나만 그려진다.
 * 새 화면이 <main> 안에 상단 바 · 이동 경로를 그리면 여기에 더한다(빠뜨리면 건너뛰기가 <main> 시작 —
 * 그 바 — 으로 간다).
 */
const SKIP_TARGET_USERS = [
  'src/app/(main)/MainPageClient.tsx', // 홈 — HomeNav
  'src/app/admin/layout.tsx', // 어드민 — AdminNav
  'src/app/auth/error/page.tsx', // 로그인 오류 — V9TopBar(S2)
  'src/app/auth/signin/page.tsx', // 로그인 — V9TopBar(S2)
  'src/app/calendar/CalendarClient.tsx', // 운세 달력 · 미리보기 — V9TopBar
  'src/app/compatibility/counselor/page.tsx', // 궁합 상담사 — 사이드바 + AppHeader
  'src/app/destiny-counselor/page.tsx', // 운명 상담사 — 사이드바 + AppHeader
  'src/app/destiny/LifeFlow.tsx', // 인생 흐름 — V9TopBar
  'src/components/ui/AppShell.tsx', // 타로 — AppHeader
  // 이동 경로(breadcrumb)가 <main> 맨 위인 SEO 페이지(M1).
  'src/app/tarot/cards/page.tsx', // 타로 카드 의미 사전
  'src/app/tarot/cards/[slug]/page.tsx', // 타로 카드 한 장
  'src/app/saju/ilju/[slug]/page.tsx', // 일주 한 개
  'src/app/saju/sibsin/[slug]/page.tsx', // 십신 한 개
  'src/app/compatibility/zodiac/page.tsx', // 띠 궁합 목록
  'src/app/compatibility/zodiac/[pair]/page.tsx', // 띠 궁합 한 쌍
  'src/app/compatibility/ilgan/[pair]/page.tsx', // 일간 궁합 한 쌍
  'src/app/fortune/page.tsx', // 띠별 오늘의 운세
  'src/app/fortune/[animal]/page.tsx', // 띠 하나의 오늘 운세
]

/** 이동 경로 페이지 — SkipTarget 이 <main> 맨 위 이동 경로 <nav> 바로 뒤의 형제인지 본다. */
const BREADCRUMB_PAGES = SKIP_TARGET_USERS.filter((f) =>
  /^src\/app\/(tarot\/cards|saju|compatibility\/(zodiac|ilgan)|fortune)\//.test(f)
)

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

type Scan = {
  file: string
  mains: Hit[]
  mainContentIds: Hit[]
  /** JSX 의 data-skip-target 속성. */
  skipTargetAttrs: Hit[]
  /** <SkipTarget /> 요소. */
  skipTargets: Hit[]
}

/**
 * 파일 하나의 <main> 요소 · role="main" · createElement('main') · id="main-content" ·
 * data-skip-target · <SkipTarget />.
 */
function scan(file: string): Scan {
  const text = readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  const mains: Hit[] = []
  const mainContentIds: Hit[] = []
  const skipTargetAttrs: Hit[] = []
  const skipTargets: Hit[] = []
  const result: Scan = { file: rel, mains, mainContentIds, skipTargetAttrs, skipTargets }
  if (!/main|[Ss]kip/.test(text)) return result

  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const at = (node: ts.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1

  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf)
      if (tag === 'main') {
        mains.push({ file: rel, line: at(node), what: '<main>' })
      }
      if (tag === 'SkipTarget') {
        skipTargets.push({ file: rel, line: at(node), what: '<SkipTarget>' })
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
        if (name === 'data-skip-target') {
          skipTargetAttrs.push({ file: rel, line: at(prop), what: 'data-skip-target' })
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
  return result
}

/** 레이아웃 <body> 의 첫 JSX 자식 요소 이름(공백 · 주석은 건너뛴다). */
function firstBodyChild(file: string): string | null {
  const text = readFileSync(path.join(ROOT, file), 'utf8')
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let first: string | null = null
  const visit = (node: ts.Node) => {
    if (
      first === null &&
      ts.isJsxElement(node) &&
      node.openingElement.tagName.getText(sf) === 'body'
    ) {
      for (const child of node.children) {
        if (ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces) continue
        if (ts.isJsxExpression(child) && !child.expression) continue // {/* 주석 */}
        first = ts.isJsxElement(child)
          ? child.openingElement.tagName.getText(sf)
          : ts.isJsxSelfClosingElement(child)
            ? child.tagName.getText(sf)
            : child.getText(sf)
        return
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return first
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

  it('건너뛰기 링크는 <body> 의 첫 요소이고, 폴백 href 는 레이아웃의 <main> 이다', () => {
    // <body> 의 첫 요소가 SkipLink — 문서의 첫 Tab 자리.
    expect(firstBodyChild(ROOT_LAYOUT)).toBe('SkipLink')
    const layout = readFileSync(path.join(ROOT, ROOT_LAYOUT), 'utf8')
    expect(layout).toMatch(/import SkipLink from '@\/components\/ui\/SkipLink'/)
    const skipLink = readFileSync(path.join(ROOT, SKIP_LINK), 'utf8')
    expect(skipLink).toMatch(/<a\s+href="#main-content"/)
    expect(skipLink).toMatch(/MAIN_CONTENT_ID = 'main-content'/)
  })

  it('건너뛰기 자리(data-skip-target)는 SkipTarget 만 단다', () => {
    expect(results.flatMap((r) => r.skipTargetAttrs).map(fmt)).toEqual([
      expect.stringMatching(new RegExp(`^${SKIP_TARGET}:\\d+ data-skip-target$`)),
    ])
  })

  it('<SkipTarget /> 은 <main> 안에 상단 바를 그리는 화면에만, 파일마다 하나', () => {
    const users = results.filter((r) => r.skipTargets.length > 0)
    expect(users.map((r) => r.file).sort()).toEqual([...SKIP_TARGET_USERS].sort())
    for (const r of users) expect(r.skipTargets.map(fmt)).toHaveLength(1)
  })

  it.each(BREADCRUMB_PAGES)(
    '%s — SkipTarget 은 이동 경로 <nav aria-label="Breadcrumb"> 바로 다음 형제',
    (file) => {
      const text = readFileSync(path.join(ROOT, file), 'utf8')
      const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
      let checked = false
      const visit = (node: ts.Node) => {
        if (checked) return
        if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
          const kids = node.children.filter(
            (c) =>
              !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces) &&
              !(ts.isJsxExpression(c) && !c.expression)
          )
          const at = kids.findIndex(
            (c) => ts.isJsxSelfClosingElement(c) && c.tagName.getText(sf) === 'SkipTarget'
          )
          if (at !== -1) {
            const prev = kids[at - 1]
            expect(prev && ts.isJsxElement(prev)).toBe(true)
            const open = (prev as ts.JsxElement).openingElement
            expect(open.tagName.getText(sf)).toBe('nav')
            expect(open.attributes.getText(sf)).toMatch(
              /aria-label=\{isKo \? '[^']+' : 'Breadcrumb'\}/
            )
            checked = true
            return
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(sf)
      expect(checked, 'SkipTarget found').toBe(true)
    }
  )

  it('레이아웃 밖 어디에도 <main> · role="main" 이 없다', () => {
    // 레이아웃 안에서 그려지는 페이지는 <div>(제목 있는 영역이면 <section aria-labelledby>),
    // 로딩 · 확인 중 화면은 role="status" + aria-busy 를 쓴다.
    expect(allMains.filter((h) => h.file !== ROOT_LAYOUT).map(fmt)).toEqual([])
  })
})
