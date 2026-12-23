// SSR 로 미리 번역해 PricingPageClient 로 넘기는 카피 키 목록.
// pricing/page.tsx 가 이 순서대로 번역 배열(ssrCopy)을 만들고,
// PricingPageClient 가 같은 순서로 인덱싱(SSR_PRICING_INDEX)하므로 — 둘이
// 어긋나면 카피가 통째로 밀린다 — 단일 출처로 둔다.
export const SSR_PRICING_KEYS = [
  'paymentError',
  'creditPacks',
  'creditPacksDesc',
  'creditPackNames.mini',
  'creditPackNames.standard',
  'creditPackNames.plus',
  'creditPackNames.mega',
  'creditPackNames.ultimate',
  'bestValue',
  'readings',
  'perReading',
  'buyNow',
  'guarantee',
  'guaranteeDesc',
  'ctaTitle',
  'ctaSub',
  'startFree',
  'learnMore',
] as const
