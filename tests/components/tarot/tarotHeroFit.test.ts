/**
 * /tarot 히어로가 남는 높이에 맞춰 접히는 CSS 계약(TarotChatScreen.module.css).
 *
 * 첫 방문 쿠키 배너가 떠 있으면 입력창이 배너 높이(데스크톱 약 147px)만큼 올라서고 히어로 칸이
 * 그만큼 준다. 실사이트 1366×657 에선 덱 그림(y268-380)이 추천 질문 칩 줄(y319-363)을 덮어 칩을
 * 누르면 덱이 눌렸다. 실제 겹침(elementFromPoint)은 브라우저에서만 잴 수 있어 Playwright
 * (e2e/consent-banner-overlap.spec.ts — /tarot 데스크톱 7개 크기 · 폰)로 본다. 여기서는 그 결과를
 * 만든 규칙이 사라지거나 순서가 뒤집히지 않게 묶는다(postcss 로 읽어 모양 차이에는 흔들리지 않음):
 *  - 히어로 칸 자신이 높이 컨테이너다(내용이 칸 크기를 밀어내지 않고, 칸 높이로 단계를 고른다).
 *  - 헤더 아래 여백이 가장 먼저 줄고, 그다음 장식 아이콘 → 덱 그림 크기 → 덱 그림 → 안내 문장 순으로
 *    양보한다. 마지막엔 히어로 안쪽만 스크롤된다 — 어떤 높이에서도 칩 줄로 넘치지 않는다.
 *  - 덱 그림은 칸에 맞춰 줄고(카드도 덱 칸 높이를 따라), 줄어들 수 있는 건 덱 그림뿐이다.
 *  - 칩 줄 오른쪽 끝은 흐려져 옆으로 더 있다는 게 보이고, 끝 여백으로 마지막 칩도 다 보인다.
 *  - 칩 줄 + 입력창 묶음(.dock)이 입력창(sticky)의 붙는 범위라, 보통 화면에선 긴 질문을 써도 입력창이
 *    칩 줄 위끝에서 멈춰 히어로를 덮지 않는다.
 *  - 가로로 눕힌 폰(높이 290-440)처럼 아주 낮은 화면: 히어로는 0 까지 접히지 않고 제목 + 오늘의 타로
 *    한 줄을 바닥으로 지킨다. 그게 없으면(f64fd0c1f) 배너가 떠 있을 때 히어로 안쪽 높이가 0 이 되어
 *    제목 · 오늘의 타로를 누를 수도 스크롤할 수도 없었고, 입력창이 헤더 바로 밑까지 올라서 위로 여는
 *    덱 · 스프레드 메뉴의 'Deck' 이 화면 위(y-31..21)로 잘렸다. 그 높이에선 메뉴를 버튼 옆으로 연다.
 *  - 같은 높이에서 묶음에 갇힌 입력창(#1737)은 칩 줄 위끝(y108)에서 멈춰 보내기 버튼이 배너 밑에
 *    깔렸다(iPhone SE 568×320 · Galaxy S9+ 658×320 · iPhone 12 Mini · iPhone 14 가로, Pixel 5 802×293 은
 *    질문 칸까지). 이제 그 높이에선 덱 · 스프레드 버튼이 보내기 줄로 내려가 입력 박스가 한 줄 낮아지고
 *    (공용 ChatInputArea 클래스에 타로 전용 고리를 덧붙여서), 묶음이 풀려 입력창이 배너 8px 위에 선다.
 *    히어로는 바닥 높이를 지켜 페이지 칸을 내리면 다시 보인다. 덧붙인 고리 규칙은 그 높이 안에만 있다 —
 *    데스크톱 · 세로 폰 모양은 그대로.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss, { type AtRule, type Rule } from 'postcss'
import { describe, it, expect } from 'vitest'

const CSS_FILE = 'src/components/tarot/TarotChatScreen.module.css'
const TSX_FILE = 'src/components/tarot/TarotChatScreen.tsx'
const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')

interface FlatRule {
  selector: string
  /** 감싼 @media / @container 조건(바깥부터, 공백 하나로). */
  at: string[]
  decls: Record<string, string>
}

const squash = (s: string) => s.replace(/\s+/g, '')

function rulesOf(file: string): FlatRule[] {
  const out: FlatRule[] = []
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    const at: string[] = []
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule') {
        const a = p as AtRule
        at.unshift(`@${a.name} ${a.params.replace(/\s+/g, ' ').trim()}`)
      }
    }
    const decls: Record<string, string> = {}
    rule.walkDecls((d) => {
      decls[d.prop] = d.value.replace(/\s+/g, ' ').trim()
    })
    out.push({ selector: squash(rule.selector), at, decls })
  })
  return out
}

const RULES = rulesOf(CSS_FILE)
const base = (selector: string) =>
  RULES.filter((r) => r.at.length === 0 && r.selector === squash(selector))
const declOf = (selector: string, prop: string) =>
  base(selector)
    .map((r) => r.decls[prop])
    .filter(Boolean)
    .pop()

/** `@container tarot-hero (max-height: Npx)` 안의 규칙들 — 높이(px)와 함께(다른 조건이면 NaN). */
const containerTiers = RULES.flatMap((r) => {
  const c = r.at.find((a) => a.startsWith('@container'))
  if (!c) return []
  const m = /^@container tarot-hero \(max-height: (\d+)px\)$/.exec(c)
  return [{ ...r, condition: c, maxHeight: m ? Number(m[1]) : Number.NaN }]
})

/** `@media (max-height: Npx)` 하나로만 감싼 규칙들 — 아주 낮은 화면용. */
const shortScreen = RULES.flatMap((r) => {
  if (r.at.length !== 1) return []
  const m = /^@media \(max-height: (\d+)px\)$/.exec(r.at[0])
  return m ? [{ ...r, maxHeight: Number(m[1]) }] : []
})
const shortDecl = (selector: string, prop: string) =>
  shortScreen
    .filter((r) => r.selector === squash(selector))
    .map((r) => r.decls[prop])
    .filter(Boolean)
    .pop()
/** '3.25rem' · '52px' → px(1rem = 16px). */
const toPx = (v: string | undefined) => {
  const m = /^([\d.]+)(rem|px)$/.exec(v ?? '')
  if (!m) return Number.NaN
  return Number(m[1]) * (m[2] === 'rem' ? 16 : 1)
}

/** 그 selector 를 display:none 으로 숨기는 컨테이너 단계의 높이(px). */
const hiddenBelow = (selector: string) => {
  const hit = containerTiers.filter(
    (r) => r.selector === squash(selector) && r.decls.display === 'none'
  )
  expect(hit, `${selector} is never hidden by a container tier`).toHaveLength(1)
  return hit[0].maxHeight
}

describe('the /tarot hero folds into the height it is given', () => {
  it('only ever queries the hero height (one named container, max-height in px)', () => {
    expect(containerTiers.length).toBeGreaterThan(0)
    for (const t of containerTiers) expect(t.maxHeight, t.condition).not.toBeNaN()
  })

  it('is a size container that fills the space above the chips without pushing them', () => {
    expect(declOf('.hero', 'container-type')).toBe('size')
    expect(declOf('.hero', 'container-name')).toBe('tarot-hero')
    expect(declOf('.hero', 'flex')).toBe('1 1 0%')
    expect(declOf('.hero', 'min-height')).toBe('0')
    // 칩 줄과 붙지 않게 아래 틈.
    expect(declOf('.hero', 'padding-bottom')).toBeDefined()
  })

  it('gives up the space under the header first, down to a small minimum', () => {
    const flex = declOf('.heroTop', 'flex')!.split(' ')
    expect(flex[0]).toBe('0') // 칸이 넉넉해도 늘지 않는다 — 가운데 정렬은 auto 여백이 맡는다.
    expect(Number(flex[1])).toBeGreaterThanOrEqual(100) // 다른 무엇보다 먼저 준다.
    expect(declOf('.heroTop', 'min-height')).toBe('0.5rem')
  })

  it('centres the content in what is left, but never lets it start above the space', () => {
    expect(declOf('.heroInner', 'margin-block')).toBe('auto')
    expect(declOf('.heroInner', 'min-height')).toBe('0')
    expect(declOf('.heroInner>*', 'flex-shrink')).toBe('0')
  })

  it('lets only the deck picture shrink, and the cards follow the deck height', () => {
    expect(declOf('.heroInner>.deckArea', 'flex')).toBe('0 1 auto')
    expect(declOf('.heroInner>.deckArea', 'min-height')).toBe('0')
    expect(declOf('.deckArea>*', 'flex-shrink')).toBe('0')
    expect(declOf('.deckArea>.deck', 'flex')).toMatch(/^0 1 /)
    expect(declOf('.deckArea>.deck', 'min-height')).toBe('0')
    expect(declOf('.deckArea>.deck', 'position')).toBe('relative')
    expect(declOf('.deckArea>.deck', 'z-index')).toBe('0')
    expect(declOf('.card', 'position')).toBe('absolute')
    expect(declOf('.card', 'height')).toMatch(/^calc\(100% - /)
    expect(declOf('.card', 'aspect-ratio')).toBeDefined()
  })

  it('folds in order: decorative icon, then the deck picture, then the hint line', () => {
    const icon = hiddenBelow('.heroInner>.icon')
    const deck = hiddenBelow('.deckArea>.deck')
    const sub = hiddenBelow('.heroInner>.sub')
    expect(icon).toBeGreaterThan(deck)
    expect(deck).toBeGreaterThan(sub)
    // 1366×657 · 1280×640 은 배너가 떠 있어도 덱 그림이 남을 만큼(히어로 칸 약 238-255px) —
    // 덱이 숨는 단계는 그보다 낮아야 한다.
    expect(deck).toBeLessThan(238)
  })

  it('scrolls inside the hero as the last resort, never spilling onto the chips', () => {
    const lowest = Math.min(...containerTiers.map((r) => r.maxHeight))
    const scroll = containerTiers.find(
      (r) => r.selector === squash('.heroInner') && r.decls['overflow-y'] === 'auto'
    )
    expect(scroll).toBeDefined()
    // 덱 그림이 숨는 단계와 같거나 더 높은 칸에서부터 — 남은 글줄이 넘치면 그 안에서 스크롤.
    expect(scroll!.maxHeight).toBeGreaterThanOrEqual(lowest)
    expect(scroll!.maxHeight).toBe(hiddenBelow('.deckArea>.deck'))
  })

  it('below the stacked height, puts the heading and the daily tarot button side by side', () => {
    const row = containerTiers.find(
      (r) => r.selector === squash('.heroInner') && r.decls['flex-direction'] === 'row'
    )
    expect(row, 'no one-line tier').toBeDefined()
    expect(row!.decls['flex-wrap']).toBe('wrap')
    expect(row!.decls['align-items']).toBe('center')
    // 한 줄 설명도 그 단계에서 숨는다 — 남는 건 제목과 오늘의 타로뿐.
    expect(hiddenBelow('.heroInner>.deckArea')).toBe(row!.maxHeight)
    // 안내 문장이 숨은 뒤(세로로 쌓은 제목 · 오늘의 타로 · 한 줄 설명이 안 들어갈 때) 들어간다.
    expect(row!.maxHeight).toBeLessThan(hiddenBelow('.heroInner>.sub'))
    expect(row!.maxHeight).toBeGreaterThanOrEqual(120)
    // 그 단계에선 헤더 아래 틈도 더 준다 — 한 줄(터치 버튼 44px)이 바닥 높이 안에 든다.
    const top = containerTiers.find(
      (r) => r.maxHeight === row!.maxHeight && r.selector === squash('.heroTop')
    )
    expect(toPx(top?.decls['min-height'])).toBeLessThan(toPx(declOf('.heroTop', 'min-height')))
  })

  it('keeps the chips and the composer in one dock, so the sticky composer stops at the chips', () => {
    expect(declOf('.dock', 'display')).toBe('flex')
    expect(declOf('.dock', 'flex-direction')).toBe('column')
    expect(declOf('.dock', 'flex-shrink')).toBe('0')
    // 묶음을 바꾸는 단계는 아주 낮은 화면 규칙 하나뿐 — 히어로 접기 단계(@container)는 건드리지 않는다.
    expect(containerTiers.filter((r) => r.selector === squash('.dock'))).toHaveLength(0)
  })

  it('on a very short screen releases the dock, so the composer stands right above the banner', () => {
    const dock = shortScreen.find((r) => r.selector === squash('.dock'))
    expect(dock, 'no short-screen rule for the dock').toBeDefined()
    // 히어로 바닥과 같은 높이 조건 — 바닥 높이가 있어야 입력창이 덮은 히어로를 페이지 스크롤로 꺼낸다.
    expect(dock!.maxHeight).toBe(shortScreen.find((r) => r.selector === squash('.hero'))!.maxHeight)
    // 묶음 상자를 없앤다(칩 줄 · 입력창은 그대로 본문 칸의 세로 줄에) — 입력창의 붙는 범위가 본문 칸 전체.
    expect(dock!.decls.display).toBe('contents')
    expect(Object.keys(dock!.decls)).toEqual(['display'])
  })

  it('on a very short screen moves Deck & Spread down beside send, one row lower input box', () => {
    const heroAt = shortScreen.find((r) => r.selector === squash('.hero'))!.maxHeight
    const box = shortScreen.find((r) => r.selector === squash('.composerBox.composerBox'))
    expect(box, 'no short-screen grid for the input box').toBeDefined()
    expect(box!.maxHeight).toBe(heroAt)
    expect(box!.decls.display).toBe('grid')
    // 위 줄 = 질문 칸(두 칸 모두), 아래 줄 = 덱 · 스프레드(왼쪽, 제 너비) + 보내기 줄(나머지).
    expect(box!.decls['grid-template-areas']).toBe("'text text' 'menu actions'")
    expect(box!.decls['grid-template-columns']).toBe('auto minmax(0, 1fr)')
    expect(box!.decls['align-items']).toBe('center')
    const area = (sel: string) =>
      shortScreen.find((r) => r.selector === squash(sel) && r.maxHeight === heroAt)?.decls[
        'grid-area'
      ]
    expect(area('.composerText')).toBe('text')
    expect(area('.composerTop')).toBe('menu')
    expect(area('.composerActions')).toBe('actions')
    // 배너 높이 반올림(최대 1px) 몫 — 배너가 떠 있는 동안만 박스를 1px 더 띄워 8px 틈을 지킨다.
    const lift = shortScreen.find(
      (r) => r.selector === squash(':global(html[data-bottom-overlay]) .composerBox.composerBox')
    )
    expect(lift, 'no banner-only lift for the input box').toBeDefined()
    expect(lift!.maxHeight).toBe(heroAt)
    expect(lift!.decls['margin-bottom']).toBe('1px')
  })

  it('adds no input-box rules outside the very short screen (desktop and portrait phones unchanged)', () => {
    const hooks = /\.composer(Box|Text|Top|Actions)\b/
    const hooked = RULES.filter((r) => hooks.test(r.selector))
    expect(hooked.length).toBeGreaterThan(0)
    const heroAt = shortScreen.find((r) => r.selector === squash('.hero'))!.maxHeight
    for (const r of hooked) {
      expect(r.at, r.selector).toEqual([`@media (max-height: ${heroAt}px)`])
    }
  })

  it('on a very short screen keeps a one-line floor for the heading and daily tarot (landscape phones)', () => {
    const q = shortScreen.find((r) => r.selector === squash('.hero'))
    expect(q, 'no short-screen floor for .hero').toBeDefined()
    // 가로로 눕힌 폰(높이 320-380)이 들어가고, 1366×657 · 1280×640 같은 노트북 창은 안 들어간다.
    expect(q!.maxHeight).toBeGreaterThanOrEqual(380)
    expect(q!.maxHeight).toBeLessThan(460)
    const floor = toPx(q!.decls['min-height'])
    const pad = toPx(q!.decls['padding-bottom'])
    const top = toPx(
      containerTiers.find((r) => r.selector === squash('.heroTop') && r.decls['min-height'])?.decls[
        'min-height'
      ]
    )
    // 바닥 = 위 틈 + 한 줄(터치 버튼 44px) + 아래 틈, 그리고 그 높이는 한 줄 단계 안이다.
    expect(floor).toBeGreaterThanOrEqual(top + 44 + pad)
    const row = containerTiers.find(
      (r) => r.selector === squash('.heroInner') && r.decls['flex-direction'] === 'row'
    )!
    expect(floor).toBeLessThanOrEqual(row.maxHeight)
    // 바닥이 너무 높으면 입력창이 배너 뒤로 밀린다(Pixel 7 가로 863×360: 질문 칸 아래끝 191 < 배너 221).
    expect(floor).toBeLessThanOrEqual(56)
  })

  it('on a very short screen opens the Deck & Spread menu beside its button, not above it', () => {
    const menu = shortScreen.find((r) => r.selector === squash('.optionsMenu.optionsMenu'))
    expect(menu, 'no short-screen rule for the options menu').toBeDefined()
    expect(menu!.maxHeight).toBe(shortScreen.find((r) => r.selector === squash('.hero'))!.maxHeight)
    expect(menu!.decls.top).toBe('auto')
    expect(menu!.decls.bottom).toBe('0')
    expect(menu!.decls.left).toBe('100%')
    expect(menu!.decls['margin-bottom']).toBe('0')
  })

  it('fades the right end of the question chip row and pads it so the last chip clears the fade', () => {
    const mask = declOf('.chipScroller', 'mask-image')!
    expect(mask).toMatch(
      /^linear-gradient\(to right, #000 calc\(100% - ([\d.]+rem)\), transparent\)$/
    )
    expect(declOf('.chipScroller', '-webkit-mask-image')).toBe(mask)
    const fade = /calc\(100% - ([\d.]+rem)\)/.exec(mask)![1]
    expect(declOf('.chipScroller', 'padding-right')).toBe(fade)
  })
})

describe('TarotChatScreen wires the folding hero', () => {
  const tsx = read(TSX_FILE)

  it('moves the body top padding into the hero (so it can shrink first)', () => {
    const body = /bodyClassName="([^"]+)"/.exec(tsx)
    expect(body).not.toBeNull()
    const cls = body![1].split(/\s+/)
    expect(cls).toContain('pt-0')
    expect(cls.some((c) => /^(md:)?pt-(?!0$)/.test(c))).toBe(false)
    for (const keep of ['flex-1', 'flex', 'flex-col', 'min-h-0', 'px-5', 'mx-auto']) {
      expect(cls).toContain(keep)
    }
  })

  it('uses the module classes for the hero, deck, cards and chip row', () => {
    for (const cls of [
      'styles.hero',
      'styles.heroTop',
      'styles.heroInner',
      'styles.icon',
      'styles.sub',
      'styles.deckArea',
      'styles.deck',
      'styles.card',
      'styles.chipScroller',
      'styles.dock',
      'styles.optionsMenu',
      'styles.composerBox',
      'styles.composerTop',
      'styles.composerText',
      'styles.composerActions',
    ]) {
      expect(tsx).toContain(cls)
    }
    // 예전 고정 크기(Tailwind) 는 모듈 규칙과 겨루지 않게 빠졌다.
    expect(tsx).not.toMatch(/h-24 md:h-28/)
    expect(tsx).not.toMatch(/w-14 h-20 md:w-16 md:h-24/)
  })

  it('passes the shared input classes through unchanged, only appending the tarot hooks', () => {
    // 공용 ChatInputArea 클래스를 통째로 펼친 뒤 네 칸에만 타로 고리를 덧붙인다(공용 CSS 는 안 건드림).
    expect(tsx).toMatch(
      /import inputAreaStyles from '@\/components\/destiny-map\/chat-panels\/ChatInputArea\.module\.css'/
    )
    const obj = /const TAROT_INPUT_STYLES[^=]*=\s*\{([\s\S]*?)\n\}/.exec(tsx)
    expect(obj, 'no TAROT_INPUT_STYLES').not.toBeNull()
    const body = obj![1]
    expect(body).toMatch(/^\s*\.\.\.inputAreaStyles,/)
    for (const [key, hook] of [
      ['inputBox', 'composerBox'],
      ['inputBoxTop', 'composerTop'],
      ['textarea', 'composerText'],
      ['inputBoxActions', 'composerActions'],
    ]) {
      expect(body).toContain(`${key}: \`\${inputAreaStyles.${key}} \${styles.${hook}}\``)
    }
    expect(tsx).toMatch(/<ChatInputArea[\s\S]*?styles=\{TAROT_INPUT_STYLES\}/)
  })
})
