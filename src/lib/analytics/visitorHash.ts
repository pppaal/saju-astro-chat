/**
 * 익명 방문자 식별값 — "일별 회전 해시" sha256(UTC날짜 | ip | userAgent | salt) 앞 32자.
 *
 * 원본 IP/UA 를 저장하지 않고 같은 날 같은 방문자만 묶는다(쿠키 불필요, 개인 식별 불가).
 * 방문 비콘(/api/track/visit → PageView)과 퍼널 이벤트 비콘(/api/track/event,
 * /api/track/funnel → FunnelEvent)이 같은 함수를 써서, 같은 날 안에서는 페이지뷰와
 * 이벤트를 같은 사람으로 이을 수 있다. 서버 전용(crypto).
 */

import { createHash } from 'crypto'

const SALT = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'destinypal-pageview-salt'

export function dailyVisitorHash(ip: string, userAgent: string, now: Date = new Date()): string {
  const dayUtc = now.toISOString().slice(0, 10) // YYYY-MM-DD
  return createHash('sha256')
    .update(`${dayUtc}|${ip}|${userAgent}|${SALT}`)
    .digest('hex')
    .slice(0, 32)
}
