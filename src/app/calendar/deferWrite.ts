/* ============================================================
   계산 결과를 남기는 일을 응답 뒤로 — next/server after().
   ───────────────────────────────────────────────────────────
   첫 방문은 본명과 완성된 달(압축)을 DB 에 쓴다. 페이지 · 라우트는 이 함수를 persistence 의
   io.deferWrite 로 넘겨, 압축과 upsert 를 응답이 나간 뒤에 돌린다(Vercel 은 waitUntil) —
   방문자가 기다리지 않게. /destiny 의 본명 행과 /2027 미리보기(Redis)도 같은 길이다.

   결과를 남기는 자리는 끝이 있으므로 한 주소가 하루(UTC)에 남기는 수도 여기서 센다. 넘으면 결과는
   그대로 보이고 저장만 하지 않는다(다음 방문이 다시 계산한다). 세는 일도 응답 뒤, 새로 남길 것이 있을
   때만 한다 — 행을 찾은 방문은 묻지 않고, 아무도 기다리지 않는다.

   요청 밖(테스트 · 스크립트)에서는 headers() · after() 가 던진다 — 그때는 세지 않고 바로 시작만
   하고 기다리지 않는다. task 는 스스로 실패를 삼키고 로그만 남긴다.
   ============================================================ */

import { headers } from 'next/headers'
import { after } from 'next/server'
import { rateLimit } from '@/lib/cache/redis-rate-limit'
import type { DeferWrite } from '@/lib/calendar-engine/persistence'
import { getClientIp } from '@/lib/request-ip'

/**
 * 한 주소가 하루에 남기는 결과 수. 새 생일 하나가 보통 셋(본명 · 이번 달 · 미리 받는 다음 달)이니 하루
 * 스무 명쯤이다 — 한 집이나 모임에는 넉넉하다.
 */
export const KEPT_RESULTS_PER_DAY = 60

export const deferToAfter: DeferWrite = (task) => {
  try {
    // 머리글은 여기서 잡는다 — 페이지는 after() 안에서 headers() 를 부를 수 없다.
    const requestHeaders = headers()
    after(async () => {
      // 날짜가 키에 있어 하루가 지나면 새로 센다(한도의 창은 셀 때마다 다시 시작한다).
      const day = new Date().toISOString().slice(0, 10)
      const { allowed } = await rateLimit(
        `kept-results:${day}:${getClientIp(await requestHeaders)}`,
        { limit: KEPT_RESULTS_PER_DAY, windowSeconds: 86_400 }
      )
      if (allowed) await task()
    })
  } catch {
    void task()
  }
}
