/**
 * Stripe 금액 표기 — 손님 화면과 어드민이 같이 쓴다. import 없음(클라이언트에서도 읽는다).
 *
 * Stripe 는 금액을 통화의 가장 작은 단위로 준다: USD 999 = $9.99, KRW 5900 = ₩5,900.
 * 자릿수는 Stripe 규칙을 따른다(ISK·UGX 는 소수 두 자리로 센다):
 * https://docs.stripe.com/currencies#minor-units
 */

const ZERO_DECIMAL = new Set(
  'bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf'.split(' ')
)
const THREE_DECIMAL = new Set('bhd jod kwd omr tnd'.split(' '))

/** 가장 작은 단위 → 사람이 읽는 단위. */
export function stripeMajorUnits(minor: number, currency: string): number {
  const code = currency.toLowerCase()
  if (ZERO_DECIMAL.has(code)) return minor
  return THREE_DECIMAL.has(code) ? minor / 1000 : minor / 100
}

export function formatStripeMoney(minor: number, currency: string, locale: 'en' | 'ko'): string {
  const major = stripeMajorUnits(minor, currency)
  try {
    return new Intl.NumberFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(major)
  } catch {
    return `${major.toLocaleString('en-US')} ${currency.toUpperCase()}`
  }
}
