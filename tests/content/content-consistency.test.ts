import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SUPPORT_EMAIL } from '@/lib/config/contact'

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

  // 환불은 낸 돈 전부다 — 어느 화면도 수수료를 뺀다고 말하지 않는다. (약관의 서비스 종료
  // 조항은 남은 크레딧만큼의 비례 환불이라 다른 이야기다.)
  it('every sentence about refunds says the whole payment goes back', () => {
    const files = [
      'src/app/policy/refund/page.tsx',
      'src/app/faq/page.tsx',
      'src/app/pricing/PricingPageClient.tsx',
      'src/components/pricing/RefundConsentModal.tsx',
      'src/app/profile/refundWords.ts',
      'src/app/profile/components/PurchasesSection.tsx',
      'src/app/admin/refunds/RefundClient.tsx',
      'src/i18n/locales/en/misc.json',
      'src/i18n/locales/ko/misc.json',
    ]
    for (const f of files) {
      const txt = readUtf8(f)
      expect(txt, f).not.toMatch(/3\.5 ?%|₩ ?300/)
      expect(txt, f).not.toMatch(/fee[^.\n]*(withheld|deducted|minus)|수수료[^.\n]*(차감|빼고)/i)
    }
    const policy = readUtf8('src/app/policy/refund/page.tsx')
    expect(policy).toContain('the full amount you were charged')
    expect(policy).toContain('결제하신 금액 전액')
    for (const lang of ['en', 'ko']) {
      const misc = JSON.parse(readUtf8(`src/i18n/locales/${lang}/misc.json`)) as {
        pricing: { guaranteeDesc: string; faqs: { a5: string } }
      }
      const full = lang === 'ko' ? '전액 환불' : 'fully refundable'
      expect(misc.pricing.guaranteeDesc).toContain(full)
      expect(misc.pricing.faqs.a5).toContain(full)
      expect(readUtf8('src/app/faq/page.tsx')).toContain(full)
    }
  })

  it('avoids unlimited-reading claim on FAQ page', () => {
    const faqPage = readUtf8('src/app/faq/page.tsx').toLowerCase()
    expect(faqPage).not.toContain('unlimited readings')
  })

  // 없는 상품을 약속하지 않는다 — 캘린더엔 과금 코드가 없고(확장 기간 1크레딧 없음),
  // '프리미엄 리포트(유료)'도 없다(리포트는 전부 무료·결정적 엔진). 커플 타로는 비활성
  // (/api/tarot/couple-reading 404), 로그인은 Google OAuth 뿐이라 비밀번호 찾기가 없다.
  it('pricing / FAQ / home FAQ copy does not promise features that do not exist', () => {
    const files = [
      'src/i18n/locales/en/misc.json',
      'src/i18n/locales/ko/misc.json',
      'src/app/faq/page.tsx',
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
    // 커플 리딩 언급은 주석 처리된(숨긴) 항목 밖에서는 없어야 한다.
    const faqLive = readUtf8('src/app/faq/page.tsx').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(faqLive.toLowerCase()).not.toContain('couple reading')
    expect(faqLive).not.toContain('커플 리딩')
  })

  it('policy pages do not contain personal gmail addresses', () => {
    const terms = readUtf8('src/app/policy/terms/page.tsx').toLowerCase()
    const privacy = readUtf8('src/app/policy/privacy/page.tsx').toLowerCase()
    const refund = readUtf8('src/app/policy/refund/page.tsx').toLowerCase()

    expect(terms).not.toContain('gmail.com')
    expect(privacy).not.toContain('gmail.com')
    expect(refund).not.toContain('gmail.com')
  })

  it('pricing entry copy remains conversion-ready', () => {
    // premium-reports 페이지는 제거됨 → pricing 카피만 검증.
    const pricingClient = readUtf8('src/app/pricing/PricingPageClient.tsx')

    expect(pricingClient).toContain('startFree')
    expect(pricingClient.toLowerCase()).not.toContain('unlimited readings')
  })
})
