/**
 * 쿠키 동의 배너의 아주 낮은 넓은 화면 배치(consentBanner.module.css).
 *
 * 폭 769px 이상에선 배너가 가운데 640px 카드라 글이 세 줄로 접혀 119px(아래 여백 포함 139px)였다 —
 * 가로로 눕힌 Pixel 5(802×293)에선 화면의 절반 가까이라, 배너 바로 위에 서는 /tarot 입력창이 제목
 * 줄 밑에 다 들지 못해 입력 박스 아래끝이 카드 뒤로 11px 들어갔다. 높이 345px 이하에선 카드를 넓히고
 * 안쪽 여백을 줄여 같은 글이 두 줄(약 88px)이 된다. 실제 높이 · 겹침은 Playwright
 * (e2e/consent-banner-overlap.spec.ts — /tarot 아주 낮은 화면)로 본다. 여기서는 그 규칙이 그 크기에만
 * 걸리고, 글이나 버튼을 숨기거나 바꾸지 않는지 묶는다(postcss 로 읽어 모양 차이에는 흔들리지 않음).
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss, { type AtRule, type Rule } from 'postcss'
import { describe, it, expect } from 'vitest'

const CSS_FILE = 'src/components/consent/consentBanner.module.css'

interface FlatRule {
  selector: string
  /** 감싼 @media 조건(바깥부터). */
  at: string[]
  decls: Record<string, string>
}

const squash = (s: string) => s.replace(/\s+/g, '')

function rulesOf(file: string): FlatRule[] {
  const out: FlatRule[] = []
  const css = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')
  postcss.parse(css).walkRules((rule: Rule) => {
    const at: string[] = []
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule') {
        const a = p as AtRule
        if (a.name === 'keyframes') return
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

/** 폭 · 높이 조건만 있는 @media 인지(prefers-* 등은 화면 크기와 상관없어 뺀다). */
const isSizeMedia = (at: string) => /^@media \((min|max)-(width|height): \d+px\)/.test(at)

/** `@media` 조건(쉼표 = 또는, and = 그리고 · (min|max)-(width|height): Npx 만)이 w×h 화면에 맞는지. */
function mediaMatches(at: string, w: number, h: number): boolean {
  const m = /^@media (.+)$/.exec(at)
  if (!m) throw new Error(`not a media rule: ${at}`)
  return m[1].split(',').some((alt) =>
    alt
      .trim()
      .split(/\s+and\s+/)
      .every((cond) => {
        const c = /^\((min|max)-(width|height): (\d+)px\)$/.exec(cond.trim())
        if (!c) throw new Error(`unknown media condition: ${cond}`)
        const v = c[2] === 'width' ? w : h
        return c[1] === 'min' ? v >= Number(c[3]) : v <= Number(c[3])
      })
  )
}

/** w×h 화면에서 그 selector 에 걸리는 선언(기본 규칙 → 맞는 크기 @media 규칙 순으로, 소스 순서대로 덮어씀). */
const declsAt = (selector: string, w: number, h: number) =>
  Object.assign(
    {},
    ...RULES.filter(
      (r) =>
        r.selector === squash(selector) &&
        (r.at.length === 0 ||
          (r.at.length === 1 && isSizeMedia(r.at[0]) && mediaMatches(r.at[0], w, h)))
    ).map((r) => r.decls)
  ) as Record<string, string>

const SHORT_WIDE = [
  [802, 293], // Pixel 5 가로
  [828, 308], // Galaxy Z Flip 6 가로
  [788, 308], // Galaxy Z Fold 7 커버 가로
  [840, 312], // Pixel 4a 가로
  [867, 332], // 412×915 급 안드로이드 크롬 가로
  [769, 286],
  [940, 345],
  [1280, 332], // 낮은 데스크톱 창
]

describe('cookie banner on very short wide screens', () => {
  it('widens the card and tightens its padding at 769px+ wide and 345px or less tall', () => {
    for (const [w, h] of SHORT_WIDE) {
      const d = declsAt('.banner.banner', w, h)
      expect(d['max-width'], `${w}x${h}`).toBe('760px')
      expect(d.padding, `${w}x${h}`).toBe('0.625rem 1rem')
      expect(d.gap, `${w}x${h}`).toBe('1rem')
      // 배치(가로 한 줄: 글 · 버튼 둘)와 자리(화면 아래 가운데)는 그대로.
      expect(d['flex-direction'], `${w}x${h}`).toBeUndefined()
      expect(d.position, `${w}x${h}`).toBe('fixed')
      expect(d.margin, `${w}x${h}`).toBe('0 auto')
    }
  })

  it('leaves taller screens and narrower screens on their existing layout', () => {
    // 폭 769px 이상이라도 346px 이상이면 예전 640px 카드.
    for (const [w, h] of [
      [863, 360],
      [802, 346],
      [1366, 657],
      [1440, 900],
    ]) {
      const d = declsAt('.banner.banner', w, h)
      expect(d['max-width'], `${w}x${h}`).toBe('640px')
      expect(d.padding, `${w}x${h}`).toBe('1rem 1.25rem')
    }
    // 폭 768px 이하는 원래 꽉 찬 폭 규칙 그대로(새 규칙이 끼어들지 않는다).
    for (const [w, h] of [
      [768, 293],
      [750, 340],
      [658, 320],
    ]) {
      const d = declsAt('.banner.banner', w, h)
      expect(d['max-width'], `${w}x${h}`).toBe('none')
      expect(d.padding, `${w}x${h}`).not.toBe('0.625rem 1rem')
    }
  })

  it('never hides or shrinks the consent text or makes the two buttons unequal there', () => {
    const shortRules = RULES.filter(
      (r) => r.at.length === 1 && r.at[0] === '@media (min-width: 769px) and (max-height: 345px)'
    )
    expect(shortRules.length).toBeGreaterThan(0)
    // 그 크기 전용 규칙은 카드 겉모양(.banner.banner)만 바꾼다 — 제목 · 설명 · 버튼 규칙은 손대지 않는다.
    for (const r of shortRules) expect(r.selector).toBe('.banner.banner')
    for (const [w, h] of SHORT_WIDE) {
      for (const sel of ['.text', '.title', '.description', '.policyLink', '.actions']) {
        expect(declsAt(sel, w, h).display, `${sel} ${w}x${h}`).not.toBe('none')
      }
      expect(declsAt('.description', w, h)['font-size'], `${w}x${h}`).toBe('0.8125rem')
      // 거절 · 수락은 같은 크기(EDPB) — 공통 .actions button 규칙만 있고 한쪽만 바꾸는 크기 규칙이 없다.
      const btn = declsAt('.actions button', w, h)
      expect(btn['min-height'], `${w}x${h}`).toBe('36px')
      expect(declsAt('.primary', w, h)['min-height']).toBeUndefined()
      expect(declsAt('.secondary', w, h)['min-height']).toBeUndefined()
    }
  })
})
