/**
 * '무료 질문 1개 남음' 안내 — 판정·문구(순수 함수, 클라이언트 공용).
 *
 * 조건: 상담 답이 끝난 뒤 남은 크레딧으로 할 수 있는 질문이 딱 1개이고, 첫구매 스타터팩 자격이
 * 있을 때. 질문 하나에 드는 크레딧은 creditCosts(counselorTurn/compatibilityTurn)가 정한다.
 * 자격(/api/me/starter-eligibility → starterPack.isStarterEligible)은 "스타터 Price 가
 * 설정됨 AND 실제 결제 이력 없음" 이다. 결제 이력이 없으면 지금 가진 크레딧은 전부
 * 가입·추천 보너스 같은 무료 지급이라 '무료 질문'이 맞는 말이 된다.
 *
 * 팩 크레딧 수·가격은 서버가 pricing.ts(CREDIT_PACKS.starter)에서 읽어 준 값만 쓴다 —
 * 여기서 숫자를 정하지 않는다. 카운트다운·마감 같은 압박 문구 없음.
 */

export interface StarterOfferInfo {
  credits: number
  usd: number
  krw: number
}

/** 남은 크레딧으로 할 수 있는 질문이 딱 1개인가 — 질문 하나에 3이면 3·4·5. */
export const isLastQuestion = (remaining: number | null, questionCost: number): boolean =>
  remaining !== null && Math.floor(remaining / questionCost) === 1

/** 마지막 질문 1개 + 스타터 자격일 때만. */
export function shouldShowLastFreeQuestion(
  remaining: number | null,
  starter: StarterOfferInfo | null,
  questionCost: number
): boolean {
  return isLastQuestion(remaining, questionCost) && !!starter && starter.credits > 0
}

/** 결제 화면과 같은 표기 — 영어는 USD, 한국어는 KRW(CreditDepletedModal 과 동일 규칙). */
export function formatStarterPrice(starter: StarterOfferInfo, lang: 'ko' | 'en'): string {
  return lang === 'en' ? `$${starter.usd.toFixed(2)}` : `₩${starter.krw.toLocaleString('ko-KR')}`
}

export function lastFreeQuestionCopy(
  starter: StarterOfferInfo,
  lang: 'ko' | 'en'
): { lead: string; offer: string } {
  const price = formatStarterPrice(starter, lang)
  return lang === 'ko'
    ? { lead: '무료 질문 1개 남았어요', offer: `첫 구매: ${starter.credits}크레딧 ${price}` }
    : {
        lead: '1 free question left',
        offer: `first purchase: ${starter.credits} credits for ${price}`,
      }
}

/** /api/me/credits 응답(봉투 data.credits 또는 직접 credits) → 남은 크레딧. */
export function readRemainingCredits(json: unknown): number | null {
  const obj = (json ?? {}) as Record<string, unknown>
  const inner = (obj.data ?? obj) as Record<string, unknown>
  const credits = inner.credits as Record<string, unknown> | undefined
  return typeof credits?.remaining === 'number' ? credits.remaining : null
}

/** /api/me/starter-eligibility 응답 → 스타터팩(자격 없으면 null). */
export function readStarterOffer(json: unknown): StarterOfferInfo | null {
  const obj = (json ?? {}) as Record<string, unknown>
  const inner = (obj.data ?? obj) as Record<string, unknown>
  const pack = inner.pack as Record<string, unknown> | null | undefined
  if (!pack) return null
  const { credits, usd, krw } = pack
  if (typeof credits !== 'number' || typeof usd !== 'number' || typeof krw !== 'number') return null
  return { credits, usd, krw }
}
