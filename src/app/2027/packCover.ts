/* /2027 가격 옆 '실제 돈' 한 줄 — 크레딧 수만으로는 미국 방문자가 얼마인지 알 수 없었다('25 credits, one time').
   값은 pricing.ts(CREDIT_PACKS) 에서만 읽는다: /pricing 그리드에 보이는 팩(첫 구매 전용 starter 는 그리드에
   없으니 뺀다) 가운데 리포트 가격(크레딧) 이상을 담는 가장 작은 팩의 값을 보여 준다. 표시 전용 — 가격 · 팩
   크기 · 결제 흐름은 건드리지 않는다. KO 는 /pricing 이 KO 에서 보여 주는 원화(pricing.krw)로. */

import { CREDIT_PACKS, type CreditPack } from '@/lib/config/pricing'

type Lang = 'ko' | 'en'

/** /pricing 그리드의 팩(첫 구매 전용 제외) 중 `credits` 이상을 담는 가장 작은 팩. 없으면 null. */
export function smallestGridPackCovering(credits: number): CreditPack | null {
  if (!Number.isFinite(credits) || credits <= 0) return null
  const grid = Object.values(CREDIT_PACKS)
    .filter((p) => !p.firstPurchaseOnly)
    .sort((a, b) => a.credits - b.credits)
  return grid.find((p) => p.credits >= credits) ?? null
}

/** 'Covered by the $9.99 pack (30 credits)' / '₩12,900 팩(30크레딧)이면 충분해요'. 맞는 팩이 없으면 null. */
export function packCoverLine(lang: Lang, credits: number): string | null {
  const pack = smallestGridPackCovering(credits)
  if (!pack) return null
  if (lang === 'ko') {
    return `₩${pack.pricing.krw.toLocaleString('ko-KR')} 팩(${pack.credits}크레딧)이면 충분해요`
  }
  return `Covered by the $${pack.pricing.usd.toFixed(2)} pack (${pack.credits} credits)`
}
