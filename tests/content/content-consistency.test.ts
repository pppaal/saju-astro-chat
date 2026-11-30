import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import {
  FREE_CREDIT_VALIDITY_DAYS,
  PURCHASED_CREDIT_VALIDITY_MONTHS,
  PURCHASED_CREDIT_VALIDITY_SINCE,
} from '@/lib/config/creditValidity'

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
    expect(enMisc.pricing.validityDesc.toLowerCase()).toContain(
      `${PURCHASED_CREDIT_VALIDITY_MONTHS} months`
    )
    expect(enMisc.pricing.faqs.a2.toLowerCase()).toContain(
      `${PURCHASED_CREDIT_VALIDITY_MONTHS} months`
    )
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

    expect(koMisc.pricing.validityDesc).toContain(`${PURCHASED_CREDIT_VALIDITY_MONTHS}개월`)
    expect(koMisc.pricing.faqs.a2).toContain(`${PURCHASED_CREDIT_VALIDITY_MONTHS}개월`)
    expect(koMisc.pricing.faqs.a5).toContain('7일')
    expect(koMisc.pricing.guaranteeDesc).toContain('미사용 크레딧 팩')
    expect(koMisc.pricing.guaranteeDesc).not.toContain('구독')
  })

  // O4 (owner decision 23): 구매 크레딧 12개월 · 무료(가입 보너스) 크레딧 90일. TS 카피는 숫자를
  // creditValidity.ts 에서 파생하지만 JSON 로케일과 문서는 리터럴이라, 상수가 바뀌면 여기서 깨지게
  // 문구를 상수에 고정한다(두 언어 짝 + 옛 3개월 문구 재유입 차단).
  it('pins credit-validity copy (JSON locales + credits doc) to creditValidity.ts', () => {
    type Misc = {
      pricing: { validity: string; validityDesc: string; faqs: { a2: string } }
    }
    const en = JSON.parse(readUtf8('src/i18n/locales/en/misc.json')) as Misc
    const ko = JSON.parse(readUtf8('src/i18n/locales/ko/misc.json')) as Misc
    const M = PURCHASED_CREDIT_VALIDITY_MONTHS
    const D = FREE_CREDIT_VALIDITY_DAYS

    expect(en.pricing.validity).toBe(`${M}-Month Validity`)
    // O4 이전에 산 팩은 3개월 만료를 그대로 갖는다(소급 연장 없음) — 그래서 "새로 산 팩" 으로 한정하고
    // 이전 팩은 구매 내역의 만료일을 따른다고 적는다.
    expect(en.pricing.validityDesc).toBe(
      `New packs stay valid for ${M} months from the purchase date; packs bought earlier keep the expiry date shown in your purchase history. Free sign-up credits stay valid for ${D} days.`
    )
    expect(en.pricing.faqs.a2).toBe(
      `New packs are valid for ${M} months from the purchase date; packs bought earlier keep the expiry date shown in your purchase history. Free sign-up credits are valid for ${D} days.`
    )
    expect(ko.pricing.validity).toBe(`${M}개월 유효`)
    expect(ko.pricing.validityDesc).toBe(
      `새로 구매한 팩은 구매일로부터 ${M}개월간 유효하며, 이전에 구매한 팩은 구매 내역에 표시된 만료일을 따릅니다. 가입 시 받은 무료 크레딧은 ${D}일간 유효합니다.`
    )
    expect(ko.pricing.faqs.a2).toBe(
      `새로 구매한 팩은 구매일로부터 ${M}개월간 유효하며, 이전에 구매한 팩은 구매 내역에 표시된 만료일을 따릅니다. 가입 시 받은 무료 크레딧은 ${D}일간 유효합니다.`
    )

    // 가격 카드 아이콘도 상수에서 — 하드코딩 "3M" 이 돌아오면 아래 금지 정규식이 못 잡는다.
    expect(readUtf8('src/app/pricing/PricingPageClient.tsx')).toContain(
      '{PURCHASED_CREDIT_VALIDITY_MONTHS}M</div>'
    )

    const doc = readUtf8('docs/architecture/credits.md')
    expect(doc).toContain(`| ${M}개월`)
    expect(doc).toContain(`| ${D}일`)

    // 사용자에게 보이는 카피에 옛 "구매 크레딧 3개월" 문구가 다시 들어오지 않게.
    const surfaces = [
      JSON.stringify(en.pricing),
      JSON.stringify(ko.pricing),
      readUtf8('src/app/faq/page.tsx'),
      readUtf8('src/app/pricing/PricingPageClient.tsx'),
      readUtf8('src/app/profile/components/CreditsSection.tsx'),
      readUtf8('src/app/policy/terms/page.tsx'),
      readUtf8('src/app/policy/refund/page.tsx'),
    ]
    for (const text of surfaces) {
      expect(text).not.toMatch(
        /valid(?: for)? 3 months|3-Month Validity|3개월(?:간)? 유효|3개월간 사용|>\s*3M\s*</i
      )
    }
  })

  // 약관·환불 정책은 12개월이 전환일 이후 구매에만 적용된다고 밝혀야 한다(소급 약속 금지). 두 페이지의
  // 시행일은 전환일보다 앞설 수 없다 — 앞서면 "시행일부터 모든 구매가 12개월" 로 읽힌다.
  it('legal pages state the O4 transition and are effective no earlier than it', () => {
    const transitionEn =
      'packs purchased before ${PURCHASED_CREDIT_VALIDITY_SINCE} keep the expiry date'
    const transitionKo =
      '${PURCHASED_CREDIT_VALIDITY_SINCE} 이전에 구매한 팩은 구매 내역에 표시된 만료일'
    expect(PURCHASED_CREDIT_VALIDITY_SINCE).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    for (const path of ['src/app/policy/terms/page.tsx', 'src/app/policy/refund/page.tsx']) {
      const src = readUtf8(path)
      expect(src.toLowerCase(), path).toContain(transitionEn.toLowerCase())
      expect(src, path).toContain(transitionKo)
      const effective = /const EFFECTIVE_DATE = '(\d{4}-\d{2}-\d{2})'/.exec(src)?.[1]
      expect(effective, path).toBeDefined()
      expect(effective! >= PURCHASED_CREDIT_VALIDITY_SINCE, path).toBe(true)
    }
    // 환불 정책 §2C 는 무료 크레딧 기간도 밝힌다(가입 보너스 90일, 추천·프로모션·선물 3개월).
    const refund = readUtf8('src/app/policy/refund/page.tsx')
    expect(refund).toContain('the sign-up bonus is valid for ${FREE_CREDIT_VALIDITY_DAYS} days')
    expect(refund).toContain('가입 보너스는 지급일로부터 ${FREE_CREDIT_VALIDITY_DAYS}일')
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
