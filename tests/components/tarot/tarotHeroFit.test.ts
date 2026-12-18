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
    ]) {
      expect(tsx).toContain(cls)
    }
    // 예전 고정 크기(Tailwind) 는 모듈 규칙과 겨루지 않게 빠졌다.
    expect(tsx).not.toMatch(/h-24 md:h-28/)
    expect(tsx).not.toMatch(/w-14 h-20 md:w-16 md:h-24/)
  })
})
