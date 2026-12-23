/* ============================================================
   캘린더 캐시 쓰기를 응답 뒤로 — next/server after().
   ───────────────────────────────────────────────────────────
   첫 방문은 본명과 완성된 달(압축)을 DB 에 쓴다. 페이지 · 라우트는 이 함수를 persistence 의
   io.deferWrite 로 넘겨, 압축과 upsert 를 응답이 나간 뒤에 돌린다(Vercel 은 waitUntil) —
   방문자가 기다리지 않게.

   요청 밖(테스트 · 스크립트)에서는 after() 가 던진다 — 그때는 바로 시작만 하고 기다리지 않는다.
   task 는 persistence 안에서 스스로 실패를 삼키고 로그만 남긴다.
   ============================================================ */

import { after } from 'next/server'
import type { DeferWrite } from '@/lib/calendar-engine/persistence'

export const deferToAfter: DeferWrite = (task) => {
  try {
    after(task)
  } catch {
    void task()
  }
}
