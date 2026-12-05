/**
 * signinCopy — 로그인 경로 문구(S2): 모든 항목이 ko/en 한 쌍, 영어 쪽에 한글 없음, 자리표시자가 같고,
 * 가입 보너스 수는 문구에 적지 않는다(SIGNUP_BONUS_CREDITS = creditService 의 SIGNUP_BONUS). 'FREE!' ·
 * 'it's FREE' 같은 옛 문구가 없다. 맥락 제목 · 오류 코드 문구 · 자리 나누기 도우미를 본다.
 * 클라이언트 쪽 로그인 파일은 creditService 를 값으로 가져오지 않는다(Prisma · pg 가 번들로 샌다).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import * as copy from '@/components/auth/signinCopy'
import {
  AUTH_ERRORS,
  AUTH_ERROR_DEFAULT,
  SIGNIN_CONTEXTS,
  SIGNUP_BONUS_CREDITS,
  authErrorCopy,
  displayableErrorCode,
  signInContextForSurface,
  signInTitle,
  templateParts,
} from '@/components/auth/signinCopy'
import { SIGNUP_BONUS } from '@/lib/credits/creditService'
import { FUNNEL_SURFACES } from '@/lib/metrics/funnelEvents'

type Pair = { ko: string; en: string }
const isPair = (v: unknown): v is Pair =>
  !!v &&
  typeof v === 'object' &&
  typeof (v as Pair).ko === 'string' &&
  typeof (v as Pair).en === 'string'

function collect(v: unknown, p: string, out: Array<[string, Pair]>) {
  if (isPair(v)) out.push([p, v])
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) collect(x, `${p}.${k}`, out)
}

const pairs: Array<[string, Pair]> = []
for (const [name, v] of Object.entries(copy)) if (typeof v === 'object') collect(v, name, pairs)

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/
const ROOT = path.resolve(__dirname, '../../..')

describe('signinCopy — ko/en 한 쌍', () => {
  it('문구 쌍이 모였다(시트 · 패널 · 페이지 · 오류 · 동의)', () => {
    expect(pairs.length).toBeGreaterThan(50)
    for (const group of ['SIGNIN', 'PANEL', 'PAGE', 'AUTH_ERROR_PAGE', 'AUTH_ERRORS', 'CONSENT']) {
      expect(
        pairs.some(([p]) => p.startsWith(`${group}.`)),
        group
      ).toBe(true)
    }
  })

  it.each(pairs)('%s — ko/en 둘 다 비어 있지 않고, en 에 한글이 없다', (_p, bi) => {
    expect(bi.ko.trim()).not.toBe('')
    expect(bi.en.trim()).not.toBe('')
    expect(bi.en).not.toMatch(HANGUL)
  })

  it.each(pairs)('%s — ko/en 자리표시자가 같다', (_p, bi) => {
    const keys = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    expect(keys(bi.ko)).toEqual(keys(bi.en))
  })

  it("옛 문구 없음 — 'FREE!' · 느낌표 · 호박색 강조용 대문자 FREE", () => {
    for (const [, bi] of pairs) {
      expect(bi.en).not.toMatch(/FREE|!/)
      expect(bi.ko).not.toMatch(/무료!|!/)
    }
  })

  it('가입 보너스 수는 문구에 적지 않는다 — 시트 · 패널 · 페이지 문구에 숫자 없음', () => {
    for (const [p, bi] of pairs) {
      if (!/^(SIGNIN|PANEL|PAGE)\./.test(p)) continue
      expect(bi.en, p).not.toMatch(/\d/)
      expect(bi.ko, p).not.toMatch(/\d/)
    }
  })

  it('SIGNUP_BONUS_CREDITS 는 creditService 의 SIGNUP_BONUS 와 같다', () => {
    expect(SIGNUP_BONUS_CREDITS).toBe(SIGNUP_BONUS)
  })

  it("대화상자 이름의 앞부분 — en 'Sign in required'(e2e 09 · counselor-pages 정규식)", () => {
    expect(copy.SIGNIN.eyebrow.en).toBe('Sign in required')
    expect(copy.SIGNIN.eyebrow.ko).toBe('로그인 필요')
  })

  it("약관 링크 이름은 'Terms' 를 지킨다", () => {
    expect(copy.PANEL.terms.en).toBe('Terms')
    expect(copy.PANEL.agree.en).toContain('{terms}')
    expect(copy.PANEL.agree.ko).toContain('{terms}')
  })
})

describe('맥락 제목', () => {
  it.each([
    ['send', 'Sign in to send your question.'],
    ['tarot', 'Sign in to read your cards.'],
    ['buy', 'Sign in to buy credits.'],
    ['default', 'Sign in to keep going.'],
  ] as const)('%s → %s', (ctx, title) => {
    expect(signInTitle(ctx, 'en')).toBe(title)
  })

  it('compat — 상대 이름이 있으면 이름, 없거나 빈칸이면 두 사람', () => {
    expect(signInTitle('compat', 'en', 'Alex')).toBe('Sign in to ask about you and Alex.')
    expect(signInTitle('compat', 'ko', 'Alex')).toBe('로그인하고 Alex님과의 궁합을 물어보세요.')
    expect(signInTitle('compat', 'en')).toBe('Sign in to ask about the two of you.')
    expect(signInTitle('compat', 'en', '   ')).toBe('Sign in to ask about the two of you.')
  })

  it('모든 맥락 × 언어에 제목이 있다', () => {
    for (const ctx of SIGNIN_CONTEXTS) {
      expect(signInTitle(ctx, 'en')).toMatch(/^Sign in to /)
      expect(signInTitle(ctx, 'ko')).toMatch(/^로그인하고 /)
    }
  })

  it('경로의 퍼널 표면 → 맥락(상담사 = 질문 보내기, 궁합 = 궁합, 타로 = 리딩, 요금제 = 구매)', () => {
    expect(signInContextForSurface('counselor')).toBe('send')
    expect(signInContextForSurface('compat')).toBe('compat')
    expect(signInContextForSurface('compat_free')).toBe('compat')
    expect(signInContextForSurface('tarot')).toBe('tarot')
    expect(signInContextForSurface('pricing')).toBe('buy')
    expect(signInContextForSurface('paywall')).toBe('buy')
    for (const s of ['home', 'life', 'calendar', 'report', 'other'] as const) {
      expect(signInContextForSurface(s)).toBe('default')
    }
    for (const s of FUNNEL_SURFACES) expect(SIGNIN_CONTEXTS).toContain(signInContextForSurface(s))
  })
})

describe('/auth/error 문구', () => {
  it('아는 코드는 그 문구, 모르는 코드 · 프로토타입 키는 기본 문구', () => {
    expect(authErrorCopy('AccessDenied')).toBe(AUTH_ERRORS.AccessDenied)
    expect(authErrorCopy('AccountNotLinked')).toBe(AUTH_ERRORS.OAuthAccountNotLinked)
    expect(authErrorCopy('Nope')).toBe(AUTH_ERROR_DEFAULT)
    expect(authErrorCopy('constructor')).toBe(AUTH_ERROR_DEFAULT)
    expect(authErrorCopy('')).toBe(AUTH_ERROR_DEFAULT)
    expect(authErrorCopy(null)).toBe(AUTH_ERROR_DEFAULT)
  })

  it('화면에 찍는 오류 코드는 영문자만', () => {
    expect(displayableErrorCode('Configuration')).toBe('Configuration')
    expect(displayableErrorCode('<script>')).toBeNull()
    expect(displayableErrorCode('a b')).toBeNull()
    expect(displayableErrorCode('')).toBeNull()
    expect(displayableErrorCode('x'.repeat(41))).toBeNull()
  })
})

describe('templateParts', () => {
  it('글 조각과 자리로 나눈다', () => {
    expect(templateParts('I agree to the {terms} and the {privacy}.')).toEqual([
      { text: 'I agree to the ' },
      { slot: 'terms' },
      { text: ' and the ' },
      { slot: 'privacy' },
      { text: '.' },
    ])
    expect(templateParts('{link}에 동의합니다.')).toEqual([
      { slot: 'link' },
      { text: '에 동의합니다.' },
    ])
    expect(templateParts('plain')).toEqual([{ text: 'plain' }])
  })
})

describe('번들 경계 — 클라이언트 로그인 파일은 creditService 를 값으로 가져오지 않는다', () => {
  it.each([
    'src/components/auth/signinCopy.ts',
    'src/components/auth/SignInOffer.tsx',
    'src/components/auth/LoginRequiredModal.tsx',
    'src/components/auth/GoogleLoginPanel.tsx',
    'src/components/legal/LegalConsentModal.tsx',
    'src/app/auth/signin/page.tsx',
    'src/components/v9/moneyCopy.ts',
  ])('%s', (file) => {
    const text = readFileSync(path.join(ROOT, file), 'utf8')
    const lines = text.split('\n').filter((l) => l.includes("'@/lib/credits/creditService'"))
    for (const line of lines) expect(line, line).toMatch(/^import type /)
  })
})

describe('로그인 경로 CSS — v9 토큰만(원색 hex · rgb 없음, 빨강 없음)', () => {
  it.each([
    'src/components/auth/signin.module.css',
    'src/components/legal/LegalConsentModal.module.css',
  ])('%s', (file) => {
    const css = readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).not.toMatch(/\brgba?\(/i)
    expect(css).not.toMatch(/var\(--seal/)
    expect(css).not.toMatch(/backdrop-filter/)
  })
})
