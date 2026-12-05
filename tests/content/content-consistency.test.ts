import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'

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

  // 운세 달력은 기간과 상관없이 무료다(캘린더 경로에 과금 코드가 없다). 예전 FAQ a1 과 /faq 의
  // '무료로 쓸 수 있는 기능'은 "이번 달만 무료, 확장 기간은 1크레딧"이라고 적혀 있었다.
  it('never claims the fortune calendar costs credits (pricing FAQ, free-features card, /faq)', () => {
    type Misc = { pricing: { freeFeatureDesc: string; faqs: { a1: string } } }
    const en = JSON.parse(readUtf8('src/i18n/locales/en/misc.json')) as Misc
    const ko = JSON.parse(readUtf8('src/i18n/locales/ko/misc.json')) as Misc
    const faqPage = readUtf8('src/app/faq/page.tsx')
    for (const text of [en.pricing.faqs.a1, en.pricing.freeFeatureDesc, faqPage]) {
      expect(text).not.toMatch(
        /beyond this month|extended (ranges|Yearly)|this month's fortune calendar/i
      )
    }
    for (const text of [ko.pricing.faqs.a1, ko.pricing.freeFeatureDesc, faqPage]) {
      expect(text).not.toMatch(/이번 달까지는 무료|확장된 일·월·년|이번 달 운세 캘린더/)
    }
    expect(en.pricing.freeFeatureDesc.toLowerCase()).toContain('fortune calendar')
    expect(ko.pricing.freeFeatureDesc).toContain('운세 달력')
  })

  it('pricing FAQ a1 states the per-use costs from creditCosts.ts', () => {
    type Misc = { pricing: { faqs: { a1: string } } }
    const en = (JSON.parse(readUtf8('src/i18n/locales/en/misc.json')) as Misc).pricing.faqs.a1
    const ko = (JSON.parse(readUtf8('src/i18n/locales/ko/misc.json')) as Misc).pricing.faqs.a1
    const { tarotReading, counselorTurn, compatibilityTurn, tarotFollowup } = CREDIT_COSTS
    // 아래 문구는 creditCosts 값이 모두 1 / 2 / 5 일 때만 맞다 — 값이 바뀌면 카피도 바꾼다.
    expect([counselorTurn, compatibilityTurn, tarotFollowup, tarotReading.small]).toEqual([
      1, 1, 1, 1,
    ])
    expect(en).toContain(
      'Each question to the Destiny Counselor or the Compatibility Counselor uses 1 credit'
    )
    expect(en).toContain(
      `${tarotReading.large} credits for ${tarotReading.largeSpreadMinCards} or more cards`
    )
    expect(ko).toContain(`${tarotReading.largeSpreadMinCards}장 이상 ${tarotReading.large}크레딧`)
  })

  // /success 는 success.packs.<id> 로 팩 이름을 붙인다 — starter 가 빠져 있었다.
  it('success page has a pack label for every credit pack, starter included (en + ko)', () => {
    type Misc = { success: { packs: Record<string, string> } }
    for (const locale of ['en', 'ko'] as const) {
      const packs = (JSON.parse(readUtf8(`src/i18n/locales/${locale}/misc.json`)) as Misc).success
        .packs
      for (const id of Object.keys(CREDIT_PACKS)) {
        expect(packs[id], `${locale} success.packs.${id}`).toEqual(expect.any(String))
        expect(packs[id].trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('avoids unlimited-reading claim on FAQ page', () => {
    const faqPage = readUtf8('src/app/faq/page.tsx').toLowerCase()
    expect(faqPage).not.toContain('unlimited readings')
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
