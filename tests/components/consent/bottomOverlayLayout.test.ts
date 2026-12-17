/**
 * 첫 방문 쿠키 배너(하단 안내 카드)가 각 페이지의 메인 동작을 덮지 않게 하는 CSS 계약.
 *
 * 실제 겹침(elementFromPoint)은 브라우저에서만 잴 수 있어 Playwright 로 확인했고, 여기서는
 * 그 결과를 만든 규칙이 사라지거나 어긋나지 않게 묶는다:
 *  - 타로 · 운명 상담사 · 궁합 상담사의 공용 입력창(ChatInputArea)은 배너 위로 올라선다
 *    (메인 홈은 바깥 래퍼가 이미 올라서므로 제외 — 두 번 뜨면 안 된다).
 *  - 생년월일 모달(BirthInfoModal)이 떠 있는 동안 배너는 비켜 서고, 닫히면 돌아온다.
 *  - 데스크톱 한 화면 홈도 배너가 떠 있는 동안 입력창이 그 위에 선다.
 *  - 키가 낮은 폰 홈은 히어로를 줄여 두 버튼이 sticky 입력창 밑에 깔리지 않는다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const INPUT_CSS = stripComments(
  read('src/components/destiny-map/chat-panels/ChatInputArea.module.css')
)
const HOME_CSS = stripComments(read('src/app/(main)/main-page.module.css'))

/** `open` 위치의 `{` 와 짝이 맞는 `}` 까지의 본문. */
function braceBody(src: string, open: number): string {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i)
  }
  throw new Error('unbalanced braces')
}

/** 맨 바깥(어떤 @media 에도 들지 않은) 규칙만 — 선택자 → 본문. */
function topLevelRules(css: string): Map<string, string> {
  const out = new Map<string, string>()
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const head = css.slice(i, open).trim()
    const body = braceBody(css, open)
    if (!head.startsWith('@')) out.set(head.replace(/\s+/g, ' '), body)
    i = open + body.length + 2
  }
  return out
}

const prop = (body: string, name: string) =>
  body.match(new RegExp(`(?:^|[;\\s{])${name}:\\s*([^;]+);`))?.[1]?.trim() ?? ''

describe('chat composers stand above the cookie banner (tarot · destiny · compatibility)', () => {
  const rules = topLevelRules(INPUT_CSS)
  const base = rules.get('.inputArea') ?? ''

  it('lifts the shared input box by the published overlay height', () => {
    const lift = rules.get(':global(html[data-bottom-overlay]) .inputArea:not([data-embedded])')
    expect(lift).toBeDefined()
    expect(prop(lift!, 'padding-bottom')).toBe('calc(var(--bottom-overlay-h, 0px) + 8px)')
    // 입력창이 화면 맨 아래(sticky bottom:0 · 100dvh 칸 끝)에 있어야 위 여백이 "배너 위"가 된다.
    expect(prop(base, 'position')).toBe('sticky')
    expect(prop(base, 'bottom')).toBe('0')
  })

  it('does not lift the home composer twice (its wrapper already stands above the banner)', () => {
    const reset = rules.get(
      ':global(html[data-bottom-overlay] [data-bottom-composer]) .inputArea:not([data-embedded])'
    )
    expect(reset).toBeDefined()
    // 기본 규칙의 아래 여백(padding 단축형의 세 번째 값)으로 되돌린다.
    expect(prop(base, 'padding')).toBe('6px 8px max(6px, env(safe-area-inset-bottom))')
    expect(prop(reset!, 'padding-bottom')).toBe('max(6px, env(safe-area-inset-bottom))')
    // 제외 규칙은 홈 래퍼의 data-bottom-composer 에 걸린다.
    expect(read('src/app/(main)/components/HomeChatInput.tsx')).toContain('data-bottom-composer=""')
  })

  it('applies to the three counselor composers (own styles, not embedded)', () => {
    for (const file of [
      'src/components/tarot/TarotChatScreen.tsx',
      'src/components/destiny-map/Chat.tsx',
      'src/app/compatibility/counselor/CompatChatArea.tsx',
    ]) {
      const src = read(file)
      const at = src.indexOf('<ChatInputArea')
      expect(at, file).toBeGreaterThan(-1)
      const props = src.slice(at, src.indexOf('/>', src.indexOf('onSend', at)))
      expect(props, file).not.toMatch(/\bembedded\b/)
      expect(props, file).not.toMatch(/\bstyles=/)
    }
  })
})

describe('the birth-info modal is never covered by the cookie banner', () => {
  it('hides bottom cards while the modal overlay is in the DOM', () => {
    const rule = topLevelRules(HOME_CSS).get(
      ':global(html):has(.modalOverlay) :global([data-bottom-card])'
    )
    expect(rule).toBeDefined()
    expect(prop(rule!, 'display')).toBe('none')
    expect(read('src/components/consent/ConsentBanner.tsx')).toContain('data-bottom-card="consent"')
  })

  it('only matches while the modal is open, so the banner comes back after it closes', () => {
    const src = read('src/app/(main)/components/BirthInfoModal.tsx')
    const closed = src.indexOf('if (!open) return null')
    const overlay = src.indexOf('className={styles.modalOverlay}')
    expect(closed).toBeGreaterThan(-1)
    expect(overlay).toBeGreaterThan(closed)
    // 다른 컴포넌트가 같은 클래스를 늘 그려 두면 배너가 영영 숨는다.
    expect(src.match(/styles\.modalOverlay/g)).toHaveLength(1)
  })
})

describe('home stands above the cookie banner on desktop too', () => {
  it('pads the one-screen home body by the overlay height outside any media query', () => {
    const rule = topLevelRules(HOME_CSS).get(':global(html[data-bottom-overlay]) .homeBody')
    expect(rule).toBeDefined()
    expect(prop(rule!, 'padding-bottom')).toBe('var(--bottom-overlay-h, 0px)')
  })

  it('tightens the desktop hero only while the banner is up (complement of the scrolling home)', () => {
    const head = '@media (min-width: 768px) and (pointer: fine) and (min-height: 621px)'
    const at = HOME_CSS.indexOf(head)
    expect(at).toBeGreaterThan(-1)
    const body = braceBody(HOME_CSS, HOME_CSS.indexOf('{', at))
    expect(body).toMatch(/:global\(html\[data-bottom-overlay\]\) \.homeBody\s*{[^}]*padding-top:/)
    expect(body).toMatch(
      /:global\(html\[data-bottom-overlay\]\) \.homeOrnament\s*{[^}]*height:\s*63px/
    )
  })
})

describe('short phones keep both hero buttons above the sticky composer', () => {
  const head =
    '@media (max-width: 767px) and (max-height: 800px), (pointer: coarse) and (max-height: 800px)'
  const at = HOME_CSS.indexOf(head)

  it('shrinks the hero and the composer padding on phones up to 800px tall', () => {
    expect(at).toBeGreaterThan(-1)
    const body = braceBody(HOME_CSS, HOME_CSS.indexOf('{', at))
    const ornament = body.match(/\.homeOrnament\s*{([^}]*)}/)?.[1] ?? ''
    expect(parseFloat(prop(ornament, 'height'))).toBeLessThan(81)
    const inner = body.match(/\.homeChatBarInner\s*{([^}]*)}/)?.[1] ?? ''
    expect(prop(inner, 'padding-top')).toBe('0')
    expect(prop(inner, 'padding-bottom')).toBe('0')
    expect(body).toMatch(/\.homeBody\s*{[^}]*padding-top:\s*1rem/)
  })

  // 같은 특이도라 소스 순서가 이긴다 — 위쪽 "Short viewports" 블록의 히어로 값이 뒤의 기본
  // 규칙에 덮여 죽어 있던 것처럼 되지 않게, 이 블록은 기본 규칙들보다 뒤에 있어야 한다.
  it('comes after the base hero rules it overrides', () => {
    for (const sel of [
      '.homeHero {',
      '.homeOrnament {',
      '.homeHeadline {',
      '.homeChatBarInner {',
    ]) {
      const baseAt = HOME_CSS.search(
        new RegExp(`\\n${sel.replace('.', '\\.').replace('{', '\\{')}`)
      )
      expect(baseAt, sel).toBeGreaterThan(-1)
      expect(at, sel).toBeGreaterThan(baseAt)
    }
  })
})
