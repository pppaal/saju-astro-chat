import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import { AI_PROVIDER_COPY } from '@/lib/legal/aiProviderCopy'

function readUtf8(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), 'utf8')
}

describe('content consistency guardrails', () => {
  it('uses one support email source of truth', () => {
    // 실제 운영 지원 수신함은 rheeco88@gmail.com (1인 운영). NEXT_PUBLIC_SUPPORT_EMAIL
    // env 로 prod 에서 덮어쓸 수 있다. 정책 페이지에 gmail 노출 금지 가드는 별도(아래).
    expect(SUPPORT_EMAIL).toBe('rheeco88@gmail.com')
  })

  it('keeps pricing FAQ/refund phrasing aligned in English copy', () => {
    const enMisc = JSON.parse(readUtf8('src/i18n/locales/en/misc.json')) as {
      pricing: {
        validityDesc: string
        guaranteeDesc: string
        faqs: { a2: string; a5: string }
      }
    }

    // Credit-pack only: no subscriptions, no billing cycles.
    expect(enMisc.pricing.validityDesc.toLowerCase()).toContain('3 months')
    expect(enMisc.pricing.faqs.a2.toLowerCase()).toContain('3 months')
    expect(enMisc.pricing.faqs.a5.toLowerCase()).toContain('credit pack')
    expect(enMisc.pricing.faqs.a5.toLowerCase()).toContain('7 days')
    expect(enMisc.pricing.guaranteeDesc.toLowerCase()).toContain('unused credit packs')
    expect(enMisc.pricing.guaranteeDesc.toLowerCase()).not.toContain('subscription')
  })

  // src/app/api/me/refund-credit-pack/route.ts keeps the card fee, and the 2027 calendar costs credits.
  it.each(['en', 'ko'])('promises no full refund and no free 2027 calendar (%s prices)', (lang) => {
    const { pricing } = JSON.parse(readUtf8(`src/i18n/locales/${lang}/misc.json`)) as {
      pricing: { guaranteeDesc: string; freeFeatureDesc: string; faqs: Record<string, string> }
    }
    expect(JSON.stringify(pricing)).not.toMatch(/fully refundable|full refund|전액/i)
    for (const text of [pricing.guaranteeDesc, pricing.faqs.a5]) {
      expect(text).toContain('3.5%')
      expect(text).toContain('300')
    }
    for (const text of [pricing.freeFeatureDesc, pricing.faqs.a1]) {
      expect(text).not.toMatch(/only for AI|Reports (are free|need no)|AI 채팅 답변에만|리포트는/i)
    }
  })

  it('keeps pricing FAQ/refund phrasing aligned in Korean copy', () => {
    const koMisc = JSON.parse(readUtf8('src/i18n/locales/ko/misc.json')) as {
      pricing: {
        validityDesc: string
        guaranteeDesc: string
        faqs: { a2: string; a5: string }
      }
    }

    expect(koMisc.pricing.validityDesc).toContain('3개월')
    expect(koMisc.pricing.faqs.a2).toContain('3개월')
    expect(koMisc.pricing.faqs.a5).toContain('7일')
    expect(koMisc.pricing.guaranteeDesc).toContain('미사용 크레딧 팩')
    expect(koMisc.pricing.guaranteeDesc).not.toContain('구독')
  })

  it('avoids unlimited-reading claim on the FAQ and About pages', () => {
    for (const f of ['src/app/faq/words.ts', 'src/app/about/words.ts']) {
      expect(readUtf8(f).toLowerCase(), f).not.toContain('unlimited readings')
    }
  })

  // 없는 상품을 약속하지 않는다 — 캘린더엔 과금 코드가 없고(확장 기간 1크레딧 없음),
  // '프리미엄 리포트(유료)'도 없다(리포트는 전부 무료·결정적 엔진). 커플 타로는 비활성
  // (/api/tarot/couple-reading 404), 로그인은 Google OAuth 뿐이라 비밀번호 찾기가 없다.
  it('pricing / FAQ / home FAQ copy does not promise features that do not exist', () => {
    const files = [
      'src/i18n/locales/en/misc.json',
      'src/i18n/locales/ko/misc.json',
      'src/app/faq/words.ts',
      'src/app/about/words.ts',
      'src/app/(main)/page.tsx',
    ]
    for (const f of files) {
      const txt = readUtf8(f)
      const lower = txt.toLowerCase()
      expect(lower, f).not.toContain('additional credit')
      expect(lower, f).not.toContain('extended yearly')
      expect(lower, f).not.toContain('premium report')
      expect(txt, f).not.toContain('프리미엄 리포트')
      expect(txt, f).not.toContain('1크레딧이 추가로')
      expect(txt, f).not.toContain('확장된 일·월·년')
      expect(txt, f).not.toContain("'Forgot Password'")
      expect(txt, f).not.toContain('비밀번호 찾기')
    }
    // 커플 타로는 비활성 — FAQ·소개 어디에도 나오면 안 된다.
    for (const f of ['src/app/faq/words.ts', 'src/app/about/words.ts']) {
      expect(readUtf8(f).toLowerCase(), f).not.toContain('couple reading')
      expect(readUtf8(f), f).not.toContain('커플 리딩')
    }
  })

  it('policy pages do not contain personal gmail addresses', () => {
    const terms = readUtf8('src/app/policy/terms/page.tsx').toLowerCase()
    const privacy = readUtf8('src/app/policy/privacy/page.tsx').toLowerCase()
    const refund = readUtf8('src/app/policy/refund/page.tsx').toLowerCase()

    expect(terms).not.toContain('gmail.com')
    expect(privacy).not.toContain('gmail.com')
    expect(refund).not.toContain('gmail.com')
  })

  // 공급사는 요청과 답을 최대 30일 보관한다 — "일시적 처리"나 "모두 삭제"만으로 끝나는 문장은 사실이 아니다.
  it('every page says the same about the copies our AI provider keeps', () => {
    const privacy = readUtf8('src/app/policy/privacy/page.tsx')
    const terms = readUtf8('src/app/policy/terms/page.tsx')
    const pages = [privacy, terms, 'src/app/faq/words.ts', 'src/app/llms.txt/route.ts'].map((f) =>
      f.length < 60 ? readUtf8(f) : f
    )
    for (const text of pages)
      expect(text).not.toMatch(/transient processing|not retained by|일시적 처리|학습 비저장/i)

    const rows = privacy.split('\\n').filter((line) => line.startsWith('- Anthropic PBC / '))
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatch(
      /up to 30 days for safety and abuse checks, then deleted.*not used for training/
    )
    expect(rows[1]).toMatch(/최대 30일 보관 후 삭제.*학습에 사용하지 않음/)

    const section = privacy.split("id: 'ai-provider-copies'")[1].split("id: 'sharing'")[0]
    for (const part of [
      /up to 30 days/,
      /longer only if its safety systems flag them or the law requires it/,
      /when you delete a chat or your account here/,
      /does not use them to train its models/,
      /최대 30일/,
      /안전 시스템에 걸렸거나 법이 요구하는 경우에만/,
      /대화나 계정을 삭제해도/,
      /모델 학습에 사용하지 않습니다/,
    ])
      expect(section).toMatch(part)

    expect(AI_PROVIDER_COPY.en).toMatch(/up to 30 days/)
    expect(AI_PROVIDER_COPY.ko).toMatch(/최대 30일/)
    // 지우면 모두 사라진다고 말하는 곳마다 그 문장이 함께 있다.
    for (const [file, times] of [
      ['src/app/faq/words.ts', 4],
      ['src/app/profile/components/AccountDangerZone.tsx', 1],
      ['src/app/profile/components/DeleteAccountWindow.tsx', 2],
    ] as const)
      expect(readUtf8(file).match(/AI_PROVIDER_COPY[.[]/g), file).toHaveLength(times)
  })

  it('pricing entry copy remains conversion-ready', () => {
    // premium-reports 페이지는 제거됨 → pricing 카피만 검증.
    const pricingClient = readUtf8('src/app/pricing/PricingPageClient.tsx')

    expect(pricingClient).toContain('startFree')
    expect(pricingClient.toLowerCase()).not.toContain('unlimited readings')
  })
})
